// Voice tab, pipeline "stream" (VOICE_CHAT_PIPELINE=stream): a conversation that answers about as
// fast as a person does. The reply is worked out while the student is still talking:
//
//   while they talk     their words arrive live (streamEar.js). Every few words the tutor quietly
//                       prepares the reply it would give if they finished now ("ahead")
//   a pause             at once, and again if the last words change anything, two questions go to the tutor with everything said so far: is the prepared
//                       reply still right / are they done (check), and the reply written afresh
//                       (exact), whose verdict arrives with its first letter. The prepared reply
//                       gets its voice meanwhile
//   long enough quiet   (quietNeeded: 0.5 s when they clearly finished, up to 2.6 s mid-thought)
//                       the prepared reply plays if the check passed AND the fresh reply reached
//                       the same verdict; otherwise the fresh reply plays, ~0.5 s later
//   they carry on       before the voice starts: nothing happened, the turn simply continues
//   messing around      the tutor answers "off_topic": a ready-made line is shown, nothing is voiced,
//                       and the conversation ends
//   they talk over it   the voice drops at once and stops when real words are heard; the tutor
//                       remembers only what it actually said
//
// Nothing is ever said to fill time. No speech model runs on the device except the small
// end-of-turn one, and only where it is quick (soundSaysDone). If anything fails, the next best
// thing happens: fresh reply -> backup model -> the reply as text -> typing.
//
// Same interface as ChatConversation; nothing here touches React.

import { getLocalSpeech } from "./localSpeech.js"
import { StreamEar } from "./streamEar.js"
import { isBackchannel, joinText, quietNeeded, sameWords, soundsUnfinished, spokenPart, stillStands, tailAfter, words, worthPreparing } from "./streamText.js"
import { bytesOf, StreamPlayer, StreamVoice } from "./streamVoice.js"

// Preparing ahead
const AHEAD_EVERY_MS = 500
const AHEAD_MAX_PER_TURN = 36 // (a full minute of talking needs about 30: see worthPreparing)
const AHEAD_MAX_TAIL = 12 // words said since it was written: more than this and it is not worth checking
// In a pause the last words are still arriving: ask about them again once they stop changing
// (each question is also load on the model, and several at once slow each other down)
const THINK_AFTER_PAUSE_MS = 110
const THINK_AFTER_WORDS_MS = 60
// A prepared reply's voice costs real money and is wasted if they carry on: made only when the
// pause looks like the end, and only so many times.
const SOUNDS_DONE = 0.6
const VOICE_ANYWAY_QUIET_MS = 350 // quiet this long is usually the end, however it sounded
const VOICE_BEFORE_MS = 450 // it takes about this long to make
const VOICES_PER_TURN = 4
const EARLY_VOICES_PER_TURN = 2
// Waiting for the two judgements once they have been quiet long enough
const CHECK_PATIENCE_MS = 700
const SLOW_REPLY_MS = 900 // no fresh reply yet (about 1 in 20): ask a second time, whichever is first wins
const REPLY_GIVE_UP_MS = 9000
const VOICE_GIVE_UP_MS = 3500 // no sound yet: show the reply as text
// End-of-turn model: ignored on devices where it is slow
const SOUND_SLOW_MS = 260
// Talked over within this long of starting = they had not finished: the reply is taken back
const TAKE_BACK_MS = 900
// Nobody speaks
const NUDGE_MS = 14000
const IDLE_MS = 30000
const NUDGES = ["Take your time. Want to have a go, or should I ask it another way?", "Still with me? Just say whatever you've got so far."]
// The whole conversation
const WRAP_UP_S = 30 // before the end, the next reply is the last one
const OVERTIME_S = 25
const LAST_REPLIES_MS = 2500 // how long the cost record waits for replies still being written

let idCounter = 0
const nextId = () => `s${Date.now().toString(36)}${(idCounter += 1)}`

function timelineOn() {
  try {
    return window.localStorage?.getItem("axionVoiceTimeline") === "1"
  } catch {
    return false
  }
}

async function post(questionId, action, body, { keepalive } = {}) {
  const response = await fetch(`/api/questions/${questionId}/voice/stream/${action}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive,
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    const error = new Error(data.detail || `The voice tutor had a problem (HTTP ${response.status}).`)
    error.status = response.status
    throw error
  }
  return response
}

// Server access, replaceable in tests. Requests that are no longer needed are left to finish (their
// answers are ignored): cutting one off closes the server's open connection to the model, and the
// next reply would wait for a new one.
export const streamApi = {
  session: (questionId) => post(questionId, "session", {}).then((r) => r.json()),
  ahead: (questionId, body) => post(questionId, "reply", { ...body, still_talking: true }).then((r) => r.json()),
  check: (questionId, body) => post(questionId, "check", body).then((r) => r.json()),
  voice: (questionId) => post(questionId, "voice", {}).then((r) => r.json()), // a new voice connection
  usage: (questionId, body) => post(questionId, "usage", body, { keepalive: true }).then((r) => r.json()),
  // onVerdict(status) as soon as it is known; resolves with the whole reply
  async reply(questionId, body, { onVerdict }) {
    const response = await post(questionId, "reply", body)
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ""
    for (;;) {
      const { value, done } = await reader.read()
      buffer += value ? decoder.decode(value, { stream: true }) : ""
      let newline
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim()
        buffer = buffer.slice(newline + 1)
        if (!line) continue
        const event = JSON.parse(line)
        if (event.type === "status") onVerdict(event.status)
        else if (event.type === "final") return event
        else if (event.type === "error") throw new Error(event.detail)
      }
      if (done) throw new Error("The tutor's reply was cut off. Try again.")
    }
  },
}

export class StreamConversation {
  constructor({
    questionId,
    maxTurnSeconds = 60,
    maxTurns = 4,
    speak = true,
    earlyVoice = true, // false: a reply gets its voice only once it is certain to be said
    onState,
    onMessages,
    onTurn,
    onDone,
    onError,
    onNotice,
    onCost,
    // replaceable in tests
    api = streamApi,
    speech = getLocalSpeech(),
    player = new StreamPlayer(),
    createEar = (options) => new StreamEar(options),
    createVoice = (options) => new StreamVoice(options),
  }) {
    const nothing = () => {}
    Object.assign(this, { questionId, maxTurnSeconds, maxTurns, api, speech, player, createEar })
    this.speakWanted = speak
    this.earlyVoice = earlyVoice
    this.onState = onState || nothing
    this.onMessages = onMessages || nothing
    this.onTurn = onTurn || nothing
    this.onDone = onDone || nothing
    this.onError = onError || nothing
    this.onNotice = onNotice || nothing
    this.onCost = onCost || nothing
    this.voice = createVoice({ getSession: () => this.getSession(), getVoice: () => this.api.voice(this.questionId) })
    this.messages = [] // { id, role, text, heard? } — heard: what was said of a reply that was cut off
    this.phase = "idle" // idle | connecting | listening | thinking | speaking | ready | done
    this.live = { text: "", level: 0, speaking: false, heard: false, remainingMs: null }
    this.ear = null
    this.turn = null // the student's turn being taken
    this.playing = null // the reply being spoken
    this.closed = false
    this.typingMode = false
    this.retryText = null
    this.startedAt = null
    this.maxSeconds = 240
    this.nudges = 0
    this.slowSound = 0
    this.listened = 0 // seconds of audio sent by microphones already closed
    this.unanswered = new Set() // requests whose cost is not known yet
    this.resetTotals()
    this.leave = () => this.reportUsage()
    if (typeof window !== "undefined") window.addEventListener?.("pagehide", this.leave)
  }

  // ── session, history, screen ───────────────────────────────────────────────

  async getSession() {
    const fresh = this.session && performance.now() < this.session.until
    if (fresh) return this.session
    if (!this.sessionRequest) {
      this.sessionRequest = this.api
        .session(this.questionId)
        .then((session) => {
          this.session = { ...session, until: performance.now() + (session.expires_in - 45) * 1000 }
          this.maxSeconds = session.max_seconds || this.maxSeconds
          this.voiceProblem = session.voice_problem || "" // (staff only: why there is no voice)
          return this.session
        })
        .finally(() => {
          this.sessionRequest = null
        })
    }
    return this.sessionRequest
  }

  history(extra) {
    const items = this.messages
      .filter((message) => !message.aside)
      .map(({ role, text, heard }) => ({ role, text: heard === undefined ? text : joinText(heard, "[interrupted]") }))
    if (extra) items.push({ role: "student", text: extra })
    return items
  }

  get seconds() {
    return this.startedAt === null ? 0 : (performance.now() - this.startedAt) / 1000
  }

  get request() {
    return { wrap_up: this.seconds > this.maxSeconds - WRAP_UP_S }
  }

  setPhase(phase) {
    this.phase = phase
    this.emit()
  }

  emit() {
    const pending = this.phase === "thinking" ? this.turn?.text || "" : ""
    this.onState({ phase: this.phase, ...this.live, pending, retry: Boolean(this.retryText) })
  }

  setMessages(messages) {
    this.messages = messages
    this.onMessages(messages)
  }

  // Timing readout for real devices: localStorage.axionVoiceTimeline = "1", then reload.
  // Every step in ms after the student's last sound.
  log(event, since = this.ear?.lastSoundAt) {
    if (since && timelineOn()) console.info(`[voice stream] +${Math.round(performance.now() - since)} ms ${event}`)
  }

  // ── controls (the same as ChatConversation) ────────────────────────────────

  async start() {
    if (this.closed || this.phase === "connecting") return
    this.player.unlock()
    this.retryText = null
    if (!this.ear?.ready) {
      this.setPhase("connecting")
      this.closeEar()
      if (this.speakWanted) this.voice.warm()
      const ear = this.createEar({ getSession: () => this.getSession(), ...this.earEvents() })
      this.ear = ear
      try {
        await ear.connectAll()
      } catch (error) {
        ear.close()
        if (this.closed || this.ear !== ear) return
        this.ear = null
        this.setPhase(this.messages.length ? "ready" : "idle")
        const name = error?.name || ""
        this.onError(
          name === "NotAllowedError"
            ? "Microphone access was blocked. Allow the microphone for this site, or type instead."
            : name === "NotFoundError"
              ? "No microphone was found. Connect one, or type instead."
              : error?.message || "The microphone could not start.",
          { typeInstead: true }
        )
        return
      }
      if (this.closed || this.ear !== ear) return
      this.speech.loadTurnModel?.()
    }
    this.startedAt ??= performance.now()
    this.listen()
  }

  earEvents() {
    return {
      onWords: () => this.onWords(),
      onTick: (tick) => this.onTick(tick),
      onPause: () => this.onPause(),
      onSpeech: () => this.onSpeech(),
      onMaybeInterrupt: (maybe) => this.player.duck(maybe),
      onInterrupt: () => this.onInterrupt(),
      onLateWords: (text) => this.onLateWords(text),
      onLost: () => this.onLost(),
    }
  }

  finishTurn() {
    if (this.phase !== "listening" || !this.turn) return
    this.turn.forced = true
    if (!this.ear.spoke && !this.turn.before) {
      this.nothingHeard()
      return
    }
    this.ear.finish()
    this.advance()
  }

  // Tap while the tutor speaks: straight to answering.
  skipSpeech() {
    const playing = this.playing
    if (!playing) return
    this.player.stop()
    this.afterSpeech(playing)
  }

  setSpeak(value) {
    this.speakWanted = value
    if (value) this.player.unlock()
    else this.skipSpeech()
  }

  setTyping(value) {
    this.typingMode = Boolean(value)
    if (this.typingMode && ["listening", "thinking"].includes(this.phase) && !this.turn?.typed) {
      this.dropTurn()
      this.ear?.stop()
      this.setPhase(this.messages.length ? "ready" : "idle")
    }
  }

  sendTyped(text) {
    const said = String(text || "").trim()
    if (!said || this.closed || this.phase === "done") return
    this.player.unlock()
    this.player.stop()
    this.playing = null
    this.dropTurn()
    this.ear?.stop()
    this.startedAt ??= performance.now()
    this.turn = this.newTurn({ typed: true, text: said })
    this.setMessages([...this.messages, { id: nextId(), role: "student", text: said }])
    this.turn.committed = true
    this.setPhase("thinking")
    this.askExact()
    this.turn.timer = setInterval(() => this.advance(), 60)
  }

  retry() {
    const said = this.retryText
    if (!said || this.closed) return
    this.retryText = null
    this.onError("")
    this.setMessages(this.messages.slice(0, -1)) // sendTyped adds it back
    this.sendTyped(said)
  }

  end() {
    this.finish("user")
  }

  // The tab was hidden: release the microphone, stop talking and spending. A tap carries on later.
  suspend() {
    if (this.closed || this.phase === "done") return
    this.player.stop()
    const playing = this.playing
    this.playing = null
    this.dropTurn()
    this.closeEar()
    this.voice.close()
    if (playing && playing.status !== "continue") this.finish(playing.status)
    else if (this.phase !== "idle") this.setPhase(this.messages.length ? "ready" : "idle")
  }

  close() {
    if (this.closed) return
    this.closed = true
    this.shutDown()
    this.reportUsage()
    this.player.close()
    if (typeof window !== "undefined") window.removeEventListener?.("pagehide", this.leave)
  }

  shutDown() {
    this.dropTurn()
    this.player.stop()
    this.playing = null
    this.closeEar()
    this.voice.close()
  }

  closeEar() {
    if (!this.ear) return
    this.listened += this.ear.takeSeconds()
    this.ear.close()
    this.ear = null
  }

  finish(outcome) {
    if (this.phase === "done") return
    this.shutDown()
    this.setPhase("done")
    this.onDone(outcome)
    // Replies still being written are paid for too: give them a moment to arrive, then report.
    const late = new Promise((resolve) => setTimeout(resolve, LAST_REPLIES_MS))
    Promise.race([Promise.allSettled(this.unanswered), late]).then(() => this.reportUsage())
  }

  // ── the student's turn ─────────────────────────────────────────────────────

  newTurn({ typed = false, text = "", before = "" } = {}) {
    return {
      typed,
      text, // everything they have said this turn
      before, // said before a reply that was taken back
      forced: typed, // they tapped "finished" (or typed): no waiting
      resumed: Boolean(before),
      aheads: [], // replies prepared while they talk
      exact: null, // the reply to everything they said
      checks: new Map(), // the words -> { text, done, ok, more, ahead }
      sound: null,
      soundPending: false,
      quietMs: 0,
      askedWords: 0,
      askedAt: -Infinity,
      verdicts: [], // { basis, status }: what the fresh replies concluded, newest last
      voiced: 0,
      bets: 0,
      dueAt: null, // since when a reply is due
      thinkAt: 0,
      over: false,
    }
  }

  dropTurn() {
    const turn = this.turn
    this.turn = null
    if (!turn) return
    turn.over = true
    clearInterval(turn.timer)
    for (const reply of [...turn.aheads, turn.exact, turn.backup]) reply?.line?.cancel()
  }

  listen({ before = "" } = {}) {
    if (this.closed || !this.ear?.ready) return
    this.dropTurn()
    this.turn = this.newTurn({ before })
    this.live = { text: before, level: 0, speaking: false, heard: Boolean(before), remainingMs: this.maxTurnSeconds * 1000 }
    this.ear.listen()
    if (this.speakWanted) this.voice.warm() // (a connection lost meanwhile is opened again)
    this.setPhase("listening")
  }

  onWords() {
    const turn = this.turn
    if (!turn || turn.typed) return
    turn.text = joinText(turn.before, this.ear.text())
    this.live = { ...this.live, text: turn.text }
    if (!this.ear.talking) this.log(`words: "…${turn.text.slice(-25)}"${this.ear.settled ? " (all of them)" : ""}`)
    if (this.ear.talking) this.prepareAhead()
    else turn.thinkAt = performance.now() + (this.ear.settled ? 0 : THINK_AFTER_WORDS_MS)
    this.emit()
    this.advance()
  }

  // While they talk: the reply it would give if they finished about now.
  prepareAhead() {
    const turn = this.turn
    const count = words(turn.text).length
    const now = performance.now()
    if (!worthPreparing(turn.text, turn.askedWords) || now - turn.askedAt < AHEAD_EVERY_MS) return
    if (turn.aheads.length >= AHEAD_MAX_PER_TURN || turn.aheads.some((reply) => !reply.done && now - reply.askedAt < SLOW_REPLY_MS)) return
    turn.askedWords = count
    turn.askedAt = now
    const ahead = { basis: turn.text, askedAt: now, done: false, line: null }
    turn.aheads.push(ahead)
    this.counted("replies", this.api.ahead(this.questionId, { history: this.history(turn.text), ...this.request }))
      .then((reply) => {
        if (turn.over) return
        Object.assign(ahead, { status: reply.status, text: reply.reply, voiced: reply.voiced, turnNumber: reply.turn, done: true })
        if (!this.ear?.talking) this.think()
        this.advance()
      })
      .catch(() => {
        turn.aheads = turn.aheads.filter((item) => item !== ahead)
      })
  }

  // The prepared reply worth considering for what they have now said: one that already has its
  // voice, or else the newest.
  bestAhead() {
    const turn = this.turn
    const fits = turn.aheads.filter((ahead) => {
      if (!ahead.done || ahead.rejected) return false
      const tail = tailAfter(ahead.basis, turn.text)
      return tail === null || tail.length <= AHEAD_MAX_TAIL
    })
    return fits.findLast((ahead) => ahead.line && !ahead.line.failed) || fits.at(-1) || null
  }

  onPause() {
    const turn = this.turn
    if (!turn) return
    this.log(`pause: "…${turn.text.slice(-25)}"`)
    this.askSound()
    turn.thinkAt = performance.now() + THINK_AFTER_PAUSE_MS
  }

  onSpeech() {
    const turn = this.turn
    if (!turn) return
    turn.sound = null
    turn.resumed = true
    turn.dueAt = null
    if (this.phase === "thinking") this.setPhase("listening")
  }

  // The end-of-turn model listens to how their voice sounded (intonation, rhythm). Optional:
  // where the device is slow it is left out and the words alone decide.
  askSound() {
    const turn = this.turn
    if (this.slowSound >= 2 || !this.speech.predictTurn) return
    const asked = performance.now()
    const token = (turn.soundToken = {})
    turn.soundPending = true
    const give = (probability) => {
      if (turn.over || turn.soundToken !== token || !turn.soundPending) return
      turn.soundPending = false
      if (!this.ear?.talking) turn.sound = typeof probability === "number" ? probability : null
      this.log(`sounds finished: ${turn.sound?.toFixed(2) ?? "unknown"}`)
      this.advance()
    }
    setTimeout(() => give(null), SOUND_SLOW_MS)
    Promise.resolve(this.speech.predictTurn(this.ear.recentSound())).then((probability) => {
      if (typeof probability === "number") this.slowSound = performance.now() - asked > SOUND_SLOW_MS ? this.slowSound + 1 : 0
      give(probability)
    }, () => give(null))
  }

  // In a pause: ask the two questions about exactly what has been said.
  think() {
    const turn = this.turn
    if (!turn || turn.over || turn.typed || !turn.text || this.justNoise(turn)) return
    if (performance.now() < turn.thinkAt && !turn.forced) return
    const unfinished = soundsUnfinished(turn.text) && !turn.forced
    if (unfinished && turn.quietMs < 900) return // "...and then": they are still going
    this.askCheck()
    this.askExact()
  }

  // A cough, a chair, "um": not an answer. ("Yeah" is one once the tutor has asked something.)
  justNoise(turn) {
    return !turn.text || (isBackchannel(turn.text) && !this.history().length)
  }

  askCheck() {
    const turn = this.turn
    const text = turn.text
    const ahead = this.bestAhead()
    const key = words(text).join(" ") // (the recogniser still shuffles commas and capitals)
    const before = turn.checks.get(key)
    if (before && (!ahead || before.ahead === ahead || before.tries >= 2)) return
    if (before?.ahead && (!before.done || before.ok !== false)) return // that one is still in the running
    const check = { text, done: false, ok: null, more: before?.more ?? null, ahead, tries: (before?.tries || 0) + 1 }
    turn.checks.set(key, check)
    this.counted("checks", this.api.check(this.questionId, { history: this.history(text), reply: ahead?.text || "" }))
      .then((result) => {
        Object.assign(check, { done: true, ok: result.ok, more: result.more })
        if (ahead && result.ok === false) ahead.rejected = true
        if (!turn.over) this.log(`check: still right ${result.ok}, more coming ${result.more} (for "…${text.slice(-25)}")`)
      })
      .catch(() => {
        check.done = true
      })
      .finally(() => !turn.over && this.advance())
  }

  // second: alongside one that is slow (the same model again) or that failed (the backup model).
  askExact({ second = false } = {}) {
    const turn = this.turn
    const text = turn.text
    if (!second && turn.exact && sameWords(turn.exact.basis, text)) return // (a failed one: watchSlow)
    const exact = { basis: text, done: false, verdict: null, line: null, error: null, askedAt: performance.now() }
    const backup = second && Boolean(turn.exact.error)
    if (second) turn.backup = exact
    else {
      turn.exact?.line?.cancel()
      turn.backup = null
      turn.exact = exact
    }
    const history = turn.typed ? this.history() : this.history(text)
    const onVerdict = (status) => {
      exact.verdict = status
      turn.verdicts.push({ basis: text, status })
      if (!turn.over) this.log(`fresh reply's verdict: ${status}`)
      if (!turn.over) this.advance()
    }
    this.counted("replies", this.api.reply(this.questionId, { history, ...this.request, backup }, { onVerdict }))
      .then((reply) => {
        Object.assign(exact, { done: true, verdict: reply.status, status: reply.status, text: reply.reply, voiced: reply.voiced, turnNumber: reply.turn })
        if (!turn.over) this.log(`fresh reply written (server ${reply.ms} ms)`)
      })
      .catch((error) => {
        exact.error = error
      })
      .finally(() => !turn.over && this.advance())
  }

  // ── deciding ───────────────────────────────────────────────────────────────

  onTick({ quietMs, level, sounding }) {
    const turn = this.turn
    if (!turn || turn.typed) return
    turn.quietMs = quietMs
    const ear = this.ear
    const remainingMs = Math.max(0, this.maxTurnSeconds * 1000 - ear.turnMs)
    this.tickCount = (this.tickCount || 0) + 1
    if (this.tickCount % 3 === 0 && this.phase === "listening") {
      this.live = { ...this.live, level: Math.min(1, level * 10), speaking: sounding, heard: ear.spoke || Boolean(turn.before), remainingMs }
      this.emit()
    }
    if (!ear.spoke && !turn.before) {
      this.whileSilent(quietMs)
      return
    }
    if (!turn.forced && (remainingMs === 0 || this.seconds > this.maxSeconds)) {
      if (remainingMs === 0) this.onNotice(`That's the ${this.maxTurnSeconds}-second limit for one answer.`)
      turn.forced = true
      ear.finish()
    }
    if (ear.paused || turn.forced) {
      if (quietMs === 900) this.think()
      this.advance()
    }
  }

  // Nobody is speaking.
  whileSilent(quietMs) {
    if (this.seconds > this.maxSeconds + OVERTIME_S) {
      this.finish("limit")
      return
    }
    const answered = this.messages.some((message) => message.role === "tutor")
    if (answered && this.nudges < NUDGES.length && !this.nudged && quietMs >= NUDGE_MS && this.speakWanted) {
      const text = NUDGES[this.nudges]
      this.nudges += 1
      this.nudged = true
      this.speak({ text, status: "continue", aside: true, line: this.voice.say(text) })
    } else if (quietMs >= IDLE_MS) {
      this.dropTurn()
      this.closeEar() // stops the microphone and its cost
      this.onNotice("I stopped listening because it went quiet. Tap the mic when you're ready.")
      this.setPhase(answered ? "ready" : "idle")
    }
  }

  // Called whenever anything changes: is it time to reply, and with what?
  advance() {
    const turn = this.turn
    if (!turn || turn.over || this.closed || this.playing) return
    const now = performance.now()
    if (!turn.typed) {
      if (this.ear.talking && !turn.forced) return
      const check = this.judgement()
      const need = turn.forced ? 0 : quietNeeded(turn.text, { sound: turn.sound, more: check?.more ?? null, resumed: turn.resumed })
      this.think()
      if (turn.text) this.voiceAhead(check, need)
      const slow = turn.exact && !turn.exact.done && !turn.backup && now - turn.exact.askedAt > SLOW_REPLY_MS
      if (slow && turn.quietMs > 0) this.askExact({ second: true })
      if (!this.ear.settled) return
      if (this.justNoise(turn)) {
        if (turn.forced || turn.quietMs > 1500) this.nothingHeard()
        return
      }
      if (turn.quietMs < need || (turn.soundPending && !turn.forced)) return
      // Are they done? Worth a short wait for the answer.
      // (A finished sentence sounds finished even when the next step is obviously coming.)
      if (!turn.forced && !check?.done && turn.quietMs < need + CHECK_PATIENCE_MS) return
    }
    if (turn.dueAt === null) turn.dueAt = now
    const choice = this.choose()
    if (choice?.wait) {
      if (this.phase === "listening" && now - turn.dueAt > 250) this.setPhase("thinking")
      this.watchSlow(now)
      return
    }
    if (!choice) return
    if (!this.speakWanted || choice.status === "off_topic") {
      this.speak(choice, { silent: true })
      return
    }
    choice.line ||= this.voice.say(choice.voiced || choice.text)
    choice.voiceAt ||= now
    if (choice.line.ready) this.speak(choice)
    else if ((choice.line.done && choice.line.failed) || now - Math.max(choice.voiceAt, turn.dueAt) > VOICE_GIVE_UP_MS) {
      choice.line.cancel()
      choice.line = null
      this.onNotice(this.voiceProblem || "The tutor's voice is unavailable right now; the reply is shown as text.")
      this.speak(choice, { silent: true })
    } else {
      if (this.phase === "listening" && now - turn.dueAt > 250) this.setPhase("thinking")
      if (turn.typed) return
    }
  }

  // Have they finished? The answer for exactly these words, or a "done" given just before the last
  // harmless word or two. (A "more coming" from back then only means a sentence was unfinished.)
  judgement() {
    const turn = this.turn
    const now = turn.checks.get(words(turn.text).join(" "))
    if (now?.done) return now
    const earlier = [...turn.checks.values()].reverse().find((item) => item.done && item.more === false && stillStands(item.text, turn.text))
    return earlier || now || null
  }

  // Everything known about the prepared replies, for the words as they are now.
  approved() {
    const turn = this.turn
    const verdict = turn.verdicts.findLast((item) => stillStands(item.basis, turn.text))?.status
    if (!verdict) return null
    for (const check of [...turn.checks.values()].reverse()) {
      const { ahead, text } = check
      if (check.ok === true && ahead && !ahead.rejected && ahead.status === verdict && stillStands(text, turn.text)) return ahead
    }
    return null
  }

  // The prepared reply is only used when nothing speaks against it: the check passed, and the
  // fresh reply (which has seen everything) reached the same verdict.
  choose() {
    const turn = this.turn
    const written = [turn.exact, turn.backup].filter((reply) => reply?.done)
    const exact = written.find((reply) => reply.line) || written[0] || null
    const ahead = turn.typed ? null : this.approved()
    if (ahead?.line && !ahead.line.failed && !exact?.line?.ready) return ahead
    if (exact) return exact
    if (ahead && (!this.speakWanted || !this.earlyVoice)) return ahead
    return { wait: true }
  }

  // Make the reply's voice during the pause. Twice a turn at most on the sound of their voice alone (that
  // is what makes the quick replies quick); after that only when the tutor agrees they are done.
  voiceAhead(check, need) {
    const turn = this.turn
    if (!this.speakWanted || !this.earlyVoice || turn.soundPending || check?.more === true || turn.voiced >= VOICES_PER_TURN) return
    const start = (reply, why) => {
      if (reply.status === "off_topic") return // never voiced: the conversation is about to be ended
      turn.voiced += 1
      reply.line = this.voice.say(reply.voiced || reply.text)
      this.log(`voice started (${why})`)
    }
    const approved = this.approved()
    if (approved) {
      const sure = check?.more === false || turn.forced || (turn.sound ?? 0) >= SOUNDS_DONE
      if (!approved.line && sure && turn.quietMs >= need - VOICE_BEFORE_MS) start(approved, "prepared reply")
      return
    }
    const exact = [turn.exact, turn.backup].find((reply) => reply?.done && sameWords(reply.basis, turn.text))
    if (exact) {
      const sure = check?.done || turn.forced || (turn.sound ?? 0) >= SOUNDS_DONE
      if (!exact.line && sure && turn.quietMs >= need - VOICE_BEFORE_MS) start(exact, "fresh reply")
      return
    }
    // Nothing is settled yet, but it sounds like the end: bet on the prepared reply.
    if (turn.bets >= EARLY_VOICES_PER_TURN || soundsUnfinished(turn.text)) return
    const ahead = this.bestAhead()
    if (!ahead || ahead.line || (turn.verdicts.length && turn.verdicts.at(-1).status !== ahead.status)) return
    if ((turn.sound ?? 0) < SOUNDS_DONE && turn.quietMs < VOICE_ANYWAY_QUIET_MS) return
    turn.bets += 1
    start(ahead, "prepared reply, before the check")
    if (!ahead.line) return
    ahead.line.guess = true
    this.totals.guesses += 1
  }

  watchSlow(now) {
    const turn = this.turn
    const exact = turn.exact
    if (!exact) {
      this.askExact()
      return
    }
    const waited = now - Math.max(exact.askedAt, turn.typed ? 0 : turn.dueAt)
    const failed = exact.error && (!turn.backup || turn.backup.error)
    if ((exact.error || waited > SLOW_REPLY_MS) && !turn.backup && exact.error?.status !== 400 && exact.error?.status !== 403) {
      this.askExact({ second: true })
      return
    }
    if (failed || waited > REPLY_GIVE_UP_MS) this.failTurn(exact.error)
  }

  nothingHeard() {
    if (this.turn.forced) {
      this.dropTurn()
      this.ear.stop()
      this.onNotice("I didn't catch anything. Tap the mic and try again.")
      this.setPhase(this.messages.length ? "ready" : "idle")
    } else this.listen()
  }

  failTurn(error) {
    const turn = this.turn
    const said = turn.text
    if (!turn.committed) this.setMessages([...this.messages, { id: nextId(), role: "student", text: said }])
    this.dropTurn()
    this.ear?.stop()
    this.retryText = said
    this.onError(error?.message || "The tutor could not reply.")
    this.setPhase("ready")
  }

  // ── the tutor speaks ───────────────────────────────────────────────────────

  speak(reply, { silent = false } = {}) {
    const turn = this.turn
    const lastSoundAt = this.ear?.lastSoundAt || 0
    const playing = {
      text: reply.text,
      status: reply.status,
      aside: Boolean(reply.aside),
      turnNumber: reply.turnNumber,
      tutorId: nextId(),
      said: "",
      committed: false,
    }
    if (!playing.aside) {
      playing.said = turn.text
      playing.before = turn.before
      if (!turn.committed) {
        playing.studentId = nextId()
        this.setMessages([...this.messages, { id: playing.studentId, role: "student", text: turn.text }])
      }
      this.nudged = false
    }
    const line = reply.line
    reply.line = null // (not cancelled with the turn)
    const typed = turn?.typed
    this.dropTurn()
    this.playing = playing
    this.setMessages([...this.messages, { id: playing.tutorId, role: "tutor", text: playing.text, status: playing.status, aside: playing.aside }])
    if (!this.speakWanted || silent || !line) {
      this.afterSpeech(playing)
      return
    }
    this.live = { ...this.live, text: "", level: 0, speaking: false }
    this.setPhase("speaking")
    this.ear?.guard(playing.text)
    this.player.play(line, {
      onStart: () => {
        this.totals.heard_bytes += bytesOf(line.text) // (the rest of spoken_bytes was made for nothing)
        if (line.guess) this.totals.guesses_played += 1
        if (playing.aside || typed || !lastSoundAt) return
        const ms = performance.now() - lastSoundAt
        this.totals.latencies.push(Math.round(ms))
        this.log(`FIRST SOUND (${"verdict" in reply ? "written after they stopped" : "prepared while they talked"})`, lastSoundAt)
      },
      onEnd: () => this.afterSpeech(playing),
    })
    if (line.failed) this.afterSpeech(playing)
  }

  afterSpeech(playing) {
    if (this.playing !== playing) return
    this.playing = null
    if (!playing.aside) this.onTurn(playing.turnNumber || 0)
    if (!playing.aside && playing.status !== "continue") {
      this.finish(playing.status)
      return
    }
    if (this.ear?.ready && !this.typingMode) this.listen()
    else this.setPhase("ready")
  }

  // The student talked over the tutor (real words: streamEar has ruled out "mm-hm" and echoes).
  onInterrupt() {
    const playing = this.playing
    if (!playing) return
    const { ms, fraction } = this.player.progress()
    this.player.stop()
    this.playing = null
    const taken = playing.studentId && ms < TAKE_BACK_MS
    if (taken) {
      // It had only just started: they were still explaining. As if it had never spoken.
      this.setMessages(this.messages.filter((m) => m.id !== playing.tutorId && m.id !== playing.studentId))
    } else if (!playing.aside) {
      const heard = spokenPart(playing.text, fraction)
      this.setMessages(this.messages.map((m) => (m.id === playing.tutorId ? { ...m, heard, text: `${heard}…` } : m)))
      this.onTurn(playing.turnNumber || 0)
      if ((playing.turnNumber || 0) >= this.maxTurns) {
        this.finish(playing.status) // that was the last word
        return
      }
    }
    this.turn = this.newTurn({ before: taken ? playing.said : "" })
    this.live = { ...this.live, heard: true, remainingMs: this.maxTurnSeconds * 1000 }
    this.setPhase("listening")
    this.onWords()
    if (this.ear.paused) this.onPause()
  }

  // The end of what they said arrived after the tutor had started: it belongs to that message.
  onLateWords(text) {
    const { playing } = this
    if (!playing?.studentId) return
    const whole = joinText(playing.before, text)
    if (words(whole).length < words(playing.said).length) return
    playing.said = whole
    this.setMessages(this.messages.map((m) => (m.id === playing.studentId ? { ...m, text: whole } : m)))
  }

  onLost() {
    if (this.closed || this.phase === "done") return
    this.dropTurn()
    this.player.stop()
    this.playing = null
    this.closeEar()
    this.setPhase(this.messages.length ? "ready" : "idle")
    this.onError("The connection to speech recognition was lost. Tap the mic to try again, or type instead.")
  }

  // ── cost ───────────────────────────────────────────────────────────────────

  resetTotals() {
    this.totals = { replies: 0, checks: 0, input: 0, cached: 0, output: 0, heard_bytes: 0, guesses: 0, guesses_played: 0, backup_input: 0, backup_cached: 0, backup_output: 0, latencies: [] }
  }

  count(kind, usages) {
    this.totals[kind] += 1
    for (const usage of usages || []) {
      const prefix = usage.backup ? "backup_" : ""
      for (const name of ["input", "cached", "output"]) this.totals[prefix + name] += usage[name] || 0
    }
  }

  // A model request, its cost added to the totals whenever the answer comes.
  counted(kind, request) {
    const answered = request.then((answer) => {
      this.count(kind, answer.usage)
      return answer
    })
    this.unanswered.add(answered)
    const forget = () => this.unanswered.delete(answered)
    answered.then(forget, forget)
    return answered
  }

  // Once per conversation (and again only if it is picked up later).
  reportUsage() {
    const listened = this.listened + (this.ear?.takeSeconds() || 0)
    this.listened = 0
    const { totals } = this
    if (!totals.replies && !listened && !this.voice.bytes) return
    const body = {
      ...totals,
      early_voice: this.earlyVoice,
      seconds: this.seconds,
      listened_seconds: listened,
      spoken_bytes: this.voice.bytes,
      turns: this.messages.filter((message) => message.role === "student").length,
    }
    this.resetTotals()
    this.voice.bytes = 0
    Promise.resolve(this.api.usage(this.questionId, body))
      .then((answer) => answer?.cost && this.onCost({ ...answer.cost, run: body })) // (the server sends it to staff only)
      .catch(() => {})
  }
}
