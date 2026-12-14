import assert from "node:assert/strict"
import test from "node:test"

import { StreamConversation } from "../../services/voice/streamConversation.js"
import { StreamEar } from "../../services/voice/streamEar.js"
import { isBackchannel, isEcho, quietNeeded, sameWords, soundsUnfinished, spokenPart, stillStands, tailAfter, worthPreparing } from "../../services/voice/streamText.js"
import { decode, encode } from "../../services/voice/msgpack.js"
import { PcmReader, StreamVoice } from "../../services/voice/streamVoice.js"

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
globalThis.performance ??= { now: () => Date.now() }

// ── word rules ──────────────────────────────────────────────────────────────

test("what was said after a prepared reply", () => {
  assert.deepEqual(tailAfter("The yield of", "The yield of ammonia falls."), ["ammonia", "falls"])
  assert.deepEqual(tailAfter("buy Austral", "Buy Australian dollars"), ["dollars"]) // half-heard word
  assert.equal(tailAfter("the yield rises", "the yield falls then"), null)
  assert.ok(sameWords("It falls.", "it falls, um, yeah that's it"))
  assert.ok(!sameWords("It falls", "it falls not"))
})

test("an early judgement stands only if the last words cannot change it", () => {
  assert.ok(stillStands("so you get less", "so you get less ammonia out"))
  assert.ok(!stillStands("so the yield", "so the yield falls"))
  assert.ok(!stillStands("so x is", "so x is minus two"))
  assert.ok(!stillStands("it shifts", "it shifts and then the pressure in the vessel"))
})

test("how long to wait", () => {
  const done = "So the yield falls."
  assert.equal(quietNeeded(done, { sound: 0.9, more: false }), 500)
  assert.ok(quietNeeded(done, { sound: 0.5, more: true }) >= 2000) // the words say more is coming
  assert.equal(quietNeeded(done, { sound: 0.9, more: true }), 1700) // words and voice disagree
  assert.ok(quietNeeded("so it increases because", { sound: 0.9 }) >= 1500)
  assert.ok(quietNeeded(done, { sound: 0.1 }) > quietNeeded(done))
  assert.ok(!soundsUnfinished("and that's it"))
})

test("replies are prepared often at first, then less in a long answer", () => {
  const said = (count) => Array(count).fill("word").join(" ")
  assert.ok(!worthPreparing(said(4), 0))
  assert.ok(worthPreparing(said(20), 17) && !worthPreparing(said(20), 18))
  assert.ok(worthPreparing(`${said(19)} the`, 17)) // short answers: as often as ever
  assert.ok(!worthPreparing(said(50), 47) && worthPreparing(said(50), 45))
  assert.ok(!worthPreparing(said(90), 85) && worthPreparing(said(90), 83))
  assert.ok(!worthPreparing(`${said(49)} the`, 43)) // nobody stops there
  assert.ok(worthPreparing(`${said(90)}.`, 87)) // a sentence ended
})

test("interruptions, listening noises and echoes", () => {
  for (const noise of ["mm", "Yeah, okay.", "right"]) assert.ok(isBackchannel(noise))
  for (const real of ["no wait", "yeah but the pressure", "I don't get it"]) assert.ok(!isBackchannel(real))
  const tutor = "What does buying the dollar do to demand?"
  assert.ok(isEcho("buying the dollar", tutor))
  assert.ok(!isEcho("hang on I meant supply", tutor))
  assert.equal(spokenPart("one two three four", 0.5), "one two")
})

test("voice audio: odd bytes joined, leading silence removed", () => {
  const reader = new PcmReader(1000)
  const samples = new Int16Array([...Array(500).fill(0), 8000, -8000, 4000])
  const bytes = new Uint8Array(samples.buffer)
  const out = []
  for (let i = 0; i < bytes.length; i += 7) out.push(...reader.push(bytes.slice(i, i + 7)))
  assert.equal(out.length, 33) // 30 ms kept + 3
  assert.ok(Math.abs(out[30] - 8000 / 32768) < 1e-6)
})

// ── the conversation, with a scripted student and tutor ─────────────────────

class FakeEar {
  constructor(events) {
    Object.assign(this, { events, ready: false, mode: "off", sentSeconds: 12, said: "" })
    this.clear()
  }
  clear() {
    Object.assign(this, { said: "", spoke: false, paused: false, settled: true, turnMs: 0, quiet: 0, lastSoundAt: 0 })
  }
  get talking() {
    return this.spoke && !this.paused
  }
  text() {
    return this.said
  }
  takeSeconds() {
    const seconds = this.sentSeconds
    this.sentSeconds = 0
    return seconds
  }
  async connectAll() {
    await this.events.getSession()
    this.ready = true
    this.timer = setInterval(() => this.tick(), 20)
  }
  tick() {
    if (this.mode !== "listen") return
    if (this.spoke) this.turnMs += 20
    if (!this.talking) this.quiet += 20
    else this.lastSoundAt = performance.now()
    this.events.onTick({ quietMs: this.quiet, level: 0, sounding: this.talking })
  }
  listen() {
    this.clear()
    this.mode = "listen"
  }
  guard() {
    this.clear()
    this.mode = "guard"
  }
  stop() {
    this.mode = "off"
  }
  finish() {
    if (!this.paused) this.pause()
  }
  recentSound() {
    return new Float32Array(1)
  }
  close() {
    clearInterval(this.timer)
  }
  // the script
  say(text) {
    const resumed = this.paused
    Object.assign(this, { spoke: true, paused: false, quiet: 0 })
    if (resumed) this.events.onSpeech()
    this.said = `${this.said} ${text}`.trim()
    this.events.onWords()
  }
  pause() {
    Object.assign(this, { paused: true, quiet: 120, settled: false })
    this.events.onPause()
    setTimeout(() => {
      this.settled = true
      this.events.onWords()
    }, 60)
  }
  interrupt(text) {
    Object.assign(this, { mode: "listen", spoke: true, paused: false, quiet: 0, said: text })
    this.events.onInterrupt()
  }
}

function setUp({ ahead = {}, check = {}, reply = {}, voiceFails = false, sound = 0.9, speechMs = 400, ...options } = {}) {
  const seen = { calls: [], played: [], voiced: [], outcome: null, usage: null, phases: [], errors: [], notices: [] }
  let ear
  const usage = [{ input: 100, cached: 90, output: 10, backup: false }]
  const player = {
    unlock() {}, duck() {}, close() {},
    stop() {
      clearTimeout(this.timer)
    },
    progress: () => player.at,
    at: { ms: 2000, fraction: 0.5 },
    play(line, { onStart, onEnd }) {
      seen.played.push(line.text)
      onStart()
      this.timer = setTimeout(onEnd, speechMs)
    },
  }
  const conversation = new StreamConversation({
    questionId: 1,
    speech: { predictTurn: async () => sound },
    player,
    createVoice: () => ({
      bytes: 0,
      warm() {},
      close() {},
      say(text) {
        this.bytes += text.length
        seen.voiced.push(text)
        const line = { text, ready: false, done: false, failed: false, cancel() {}, listeners: new Set() }
        setTimeout(() => Object.assign(line, voiceFails ? { done: true, failed: true } : { ready: true, done: true }), 40)
        return line
      },
    }),
    createEar: (events) => (ear = new FakeEar(events)),
    api: {
      session: async () => ({ token: "t", expires_in: 600, max_seconds: 240 }),
      ahead: async (_, body) => {
        seen.calls.push(["ahead", body])
        await sleep(30)
        return { status: "continue", reply: "Prepared?", turn: 1, usage, ...ahead }
      },
      check: async (_, body) => {
        seen.calls.push(["check", body])
        await sleep(60)
        return { ok: body.reply ? true : null, more: false, usage, ...check }
      },
      reply: async (_, body, { onVerdict }) => {
        seen.calls.push(["reply", body])
        const result = { status: "continue", reply: "Fresh?", turn: body.history.filter((m) => m.role === "student").length, usage, ms: 300, ...(typeof reply === "function" ? reply(body) : reply) }
        if (result.error) throw new Error(result.error)
        await sleep(50)
        onVerdict(result.status)
        await sleep(result.ms)
        return result
      },
      usage: async (_, body) => {
        seen.usage = body
        return { cost: { total: 0.01 } }
      },
    },
    onCost: (cost) => (seen.cost = cost),
    onState: (state) => seen.phases.at(-1) !== state.phase && seen.phases.push(state.phase),
    onMessages: (messages) => (seen.messages = messages),
    onDone: (outcome) => (seen.outcome = outcome),
    onError: (message) => message && seen.errors.push(message),
    onNotice: (message) => seen.notices.push(message),
    ...options,
  })
  return { conversation, seen, player, ear: () => ear }
}

const EXPLANATION = "So the forward reaction is exothermic and heating it shifts it left"

async function explain({ conversation, ear }, text = EXPLANATION) {
  await conversation.start()
  ear().say(text)
  await sleep(60)
  ear().say("so less ammonia")
  ear().pause()
}

test("a prepared reply plays when the check and the fresh verdict agree", async () => {
  const t = setUp({ reply: { ms: 700 } })
  await explain(t)
  await sleep(800)
  assert.deepEqual(t.seen.played, ["Prepared?"])
  assert.deepEqual(t.seen.messages.map((m) => m.role), ["student", "tutor"])
  assert.equal(t.seen.messages[0].text, `${EXPLANATION} so less ammonia`)
  await sleep(300)
  assert.equal(t.conversation.phase, "listening")
  t.conversation.close()
  assert.equal(t.seen.usage.turns, 1)
  assert.equal(t.seen.usage.listened_seconds, 12)
  assert.ok(t.seen.usage.replies >= 2 && t.seen.usage.input > 0)
})

test("a prepared 'you've got it' never plays against the fresh verdict", async () => {
  const t = setUp({ ahead: { status: "resolved", reply: "That's it." } })
  await explain(t)
  await sleep(1100)
  assert.deepEqual(t.seen.played, ["Fresh?"])
  t.conversation.close()
})

test("a prepared reply the check rejects is not played", async () => {
  const t = setUp({ check: { ok: false } })
  await explain(t)
  await sleep(1100)
  assert.deepEqual(t.seen.played, ["Fresh?"])
  t.conversation.close()
})

test("mid-explanation: it waits, and they can carry on", async () => {
  const t = setUp({ check: { more: true } })
  await explain(t)
  await sleep(1000)
  assert.deepEqual(t.seen.played, [])
  t.ear().say("because the reverse reaction takes in heat")
  await sleep(50)
  assert.equal(t.conversation.phase, "listening")
  assert.match(t.conversation.turn.text, /less ammonia because the reverse/)
  t.conversation.close()
})

test("a voice that sounds finished is not enough: it waits for the reading of the words", async () => {
  const t = setUp({ sound: 0.99, check: { more: true } })
  await explain(t)
  await sleep(1400)
  assert.deepEqual(t.seen.played, [])
  t.conversation.close()
})

test("talking over the tutor keeps only what it said", async () => {
  const t = setUp({ reply: { reply: "What does heat do to the equilibrium here?" }, check: { ok: false }, speechMs: 3000 })
  await explain(t)
  await sleep(1100)
  assert.equal(t.conversation.phase, "speaking")
  t.ear().interrupt("no wait I meant right")
  assert.equal(t.conversation.phase, "listening")
  assert.equal(t.seen.messages[1].text, "What does heat do…")
  assert.equal(t.conversation.history()[1].text, "What does heat do [interrupted]")
  assert.equal(t.conversation.turn.text, "no wait I meant right")
  t.conversation.close()
})

test("talked over at once: the reply is taken back and the turn goes on", async () => {
  const t = setUp({ speechMs: 3000 })
  t.player.at = { ms: 300, fraction: 0.1 }
  await explain(t)
  await sleep(800)
  t.ear().interrupt("because heat is a product")
  assert.deepEqual(t.seen.messages, [])
  assert.match(t.conversation.turn.text, /^So the forward .* because heat is a product$/)
  t.conversation.close()
})

test("resolved ends the conversation after it has been said", async () => {
  const t = setUp({ ahead: { status: "resolved", reply: "That's it." }, reply: { status: "resolved", reply: "Yes.", ms: 700 }, speechMs: 700 })
  await explain(t)
  await sleep(800)
  assert.equal(t.seen.outcome, null)
  await sleep(700)
  assert.equal(t.seen.outcome, "resolved")
  assert.deepEqual(t.seen.played, ["That's it."])
  assert.ok(t.seen.usage)
})

test("the cost includes replies still being written when the conversation ends", async () => {
  const t = setUp({ reply: { ms: 700 } })
  await explain(t)
  await sleep(250) // the fresh reply has been asked for, but is not written yet
  const asked = t.seen.calls.length
  t.conversation.end()
  assert.equal(t.conversation.phase, "done")
  assert.equal(t.seen.usage, null)
  await sleep(1000)
  assert.equal(t.seen.usage.replies + t.seen.usage.checks, asked)
  assert.equal(t.seen.cost.total, 0.01)
})

test("no voice: the reply is shown as text and the conversation goes on", async () => {
  const t = setUp({ voiceFails: true, check: { ok: false } })
  await explain(t)
  await sleep(1300)
  assert.equal(t.seen.messages.at(-1).text, "Fresh?")
  assert.equal(t.conversation.phase, "listening")
  t.conversation.close()
})

test("the main model fails: the backup answers; both fail: an error and a retry", async () => {
  const t = setUp({ check: { ok: false }, reply: (body) => (body.backup ? { reply: "Backup?", ms: 10 } : { error: "down" }) })
  await explain(t)
  await sleep(1200)
  assert.deepEqual(t.seen.played, ["Backup?"])
  t.conversation.close()

  const u = setUp({ reply: { error: "down" } })
  await explain(u)
  await sleep(1200)
  assert.deepEqual(u.seen.errors, ["down"])
  assert.equal(u.conversation.phase, "ready")
  assert.ok(u.seen.calls.filter(([kind]) => kind === "reply").length <= 4) // no request storm
  u.conversation.close()
})

test("typing uses the same tutor", async () => {
  const t = setUp()
  t.conversation.sendTyped("ice is less dense")
  await sleep(700)
  assert.deepEqual(t.seen.played, ["Fresh?"])
  assert.deepEqual(t.seen.calls.map(([kind]) => kind), ["reply"])
  assert.deepEqual(t.seen.calls[0][1].history, [{ role: "student", text: "ice is less dense" }])
  t.conversation.close()
})

// ── the ear, with made-up sound and a scripted recogniser ───────────────────

function makeEar() {
  const events = []
  const ear = new StreamEar({
    getSession: async () => ({}),
    onWords: () => events.push("words"),
    onPause: () => events.push("pause"),
    onSpeech: () => events.push("speech"),
    onTick: () => {},
    onMaybeInterrupt: (maybe) => events.push(`maybe ${maybe}`),
    onInterrupt: () => events.push("interrupt"),
  })
  const sent = []
  ear.online = true
  ear.socket = { send: (data) => sent.push(JSON.parse(data)), close() {} }
  ear.ready = true
  const frames = (ms, level) => {
    for (let i = 0; i < ms / 20; i += 1) ear.onFrame(new Float32Array(320).map((_, j) => (j % 2 ? level : -level)))
  }
  const hear = (kind, id, transcript) =>
    ear.onEvent({ type: `conversation.item.input_audio_transcription.${kind}`, item_id: id, transcript })
  frames(400, 0.001)
  return { ear, events, sent, frames, hear }
}

test("a pause pushes silence ahead, and the last words settle the turn", async () => {
  const { ear, events, sent, frames, hear } = makeEar()
  ear.listen()
  frames(1000, 0.1)
  hear("delta", "a", "It falls")
  const before = sent.length
  frames(160, 0.001)
  assert.ok(events.includes("pause"))
  assert.ok(sent.length - before >= 4) // the silence
  assert.equal(ear.settled, false)
  hear("completed", "a", "It falls down")
  await sleep(120)
  assert.equal(ear.settled, true)
  assert.equal(ear.text(), "It falls down")
  frames(200, 0.1)
  assert.equal(events.at(-1), "speech")
  ear.close()
})

test("while the tutor speaks: only silence is sent until they make a sound, echo and mm-hm are ignored, words interrupt", async () => {
  const { ear, events, sent, frames, hear } = makeEar()
  const tutor = "What does buying the dollar do to demand?"
  ear.guard(tutor)
  const before = sent.length
  frames(600, 0.0035)
  assert.ok(sent.length > before && sent.slice(before).every(({ audio }) => /^A+=*$/.test(audio))) // all zeros
  frames(300, 0.1)
  assert.equal(events.at(-1), "maybe true")
  hear("delta", "e", "buying the dollar")
  frames(200, 0.001)
  hear("completed", "e", "buying the dollar")
  await sleep(120)
  assert.equal(events.at(-1), "maybe false")
  frames(400, 0.1)
  hear("delta", "f", "no hang on")
  assert.equal(events.at(-1), "interrupt")
  assert.equal(ear.mode, "listen")
  assert.equal(ear.text(), "no hang on")
  ear.close()
})

test("a phrase that runs on from an earlier turn: only its new words count", () => {
  const { ear, hear } = makeEar()
  ear.listen()
  hear("delta", "a", "old Christ")
  ear.listen()
  hear("completed", "a", "old Christmas")
  assert.equal(ear.text(), "")
  hear("delta", "b", "well the")
  ear.guard("Why?")
  ear.listen()
  hear("delta", "b", "well the first word")
  assert.equal(ear.text(), "first word")
  ear.close()
})

test("a last word that arrives after the tutor began is added to what they said", () => {
  const late = []
  const { ear, events, hear } = makeEar()
  ear.on.onLateWords = (text) => late.push(text)
  ear.listen()
  hear("completed", "a", "so the yield")
  hear("delta", "b", "goes do")
  ear.guard("Why?")
  hear("completed", "b", "goes down")
  hear("completed", "c", "a lot")
  assert.deepEqual(late, ["so the yield goes down", "so the yield goes down a lot"])
  assert.ok(!events.includes("interrupt"))
  ear.listen()
  assert.equal(ear.text(), "")
  ear.close()
})

test("what is said while still connecting is kept", () => {
  const { ear, sent, frames } = makeEar()
  Object.assign(ear, { ready: false, preroll: [] })
  frames(2000, 0.1)
  ear.ready = true
  const before = sent.length
  ear.listen()
  const bytes = sent.slice(before).reduce((sum, { audio }) => sum + (audio.length * 3) / 4, 0)
  assert.ok(Math.abs(bytes / 32000 - 2) < 0.1) // all two seconds
  assert.ok(ear.spoke)
  ear.close()
})

test("silence sent ahead is paid back, however choppy the speech", () => {
  const { ear, sent, frames } = makeEar()
  ear.listen()
  let real = 0
  for (let i = 0; i < 120; i += 1) {
    frames(200, 0.1)
    frames(180, 0.0009)
    real += 380
    const audio = sent.reduce((sum, item) => sum + ((item.audio.length * 3) / 4 / 32000) * 1000, 0)
    assert.ok(audio - real < 7500, `${Math.round(audio - real)} ms ahead`) // DeepInfra hangs up at about 10 s
  }
  frames(6000, 0.0009)
  assert.ok(ear.aheadMs < 3000)
  ear.close()
})

test("a voice too soft to measure is recognised by its words", () => {
  const { ear, events, frames, hear } = makeEar()
  ear.listen()
  frames(800, 0.0025)
  assert.equal(ear.spoke, false)
  hear("delta", "a", "um the")
  assert.equal(ear.spoke, true)
  hear("delta", "a", "um the rate")
  frames(1000, 0.0009)
  assert.ok(ear.paused)
  hear("delta", "b", "goes up")
  assert.equal(events.filter((e) => e === "speech").length, 1)
  ear.close()
})

// ── the voice, with a scripted Fish Audio ───────────────────────────────────

test("MessagePack out and back", () => {
  const value = { event: "start", request: { text: "", n: 24000, b: true, long: "é".repeat(40), half: 0.5 } }
  assert.deepEqual(decode(encode(value)), value)
  // written out from the format at msgpack.org: {"event": "audio", "audio": b"\x01\x02", "time": 12.5}
  const bytes = Uint8Array.from("83a56576656e74a5617564696fa5617564696fc4020102a474696d65cb4029000000000000".match(/../g), (x) => parseInt(x, 16))
  assert.deepEqual({ ...decode(bytes), audio: [...decode(bytes).audio] }, { event: "audio", audio: [1, 2], time: 12.5 })
})

function makeVoice({ tts = {}, refuse = 0 } = {}) {
  const sockets = []
  class Socket {
    constructor(url, protocols) {
      Object.assign(this, { url, protocols, sent: [], readyState: 0 })
      sockets.push(this)
      setTimeout(() => {
        if (sockets.length <= refuse) return this.close()
        this.readyState = 1
        this.onopen()
      }, 5)
    }
    send(data) {
      this.sent.push(decode(data))
    }
    hear(event) {
      this.onmessage({ data: encode(event) })
    }
    audio(samples = 4800) {
      const pcm = new Uint8Array(new Int16Array(samples).fill(9000).buffer)
      const head = [0x82, 0xa5, ...new TextEncoder().encode("event"), 0xa5, ...new TextEncoder().encode("audio"), 0xa5, ...new TextEncoder().encode("audio"), 0xc5, pcm.length >> 8, pcm.length & 255]
      this.onmessage({ data: new Uint8Array([...head, ...pcm]).buffer })
    }
    close() {
      this.readyState = 3
      setTimeout(() => this.onclose())
    }
  }
  let extra = 0
  const session = { tts: tts && { url: "wss://fish", tokens: ["one", "two"], voice: "sarah", latency: "low", rate: 24000, ...tts } }
  const voice = new StreamVoice({ getSession: async () => session, getVoice: async () => ({ ...session.tts, tokens: [`extra${(extra += 1)}`] }), Socket })
  return { voice, sockets }
}

test("voice: open connections are reused, each token once", async () => {
  const { voice, sockets } = makeVoice()
  voice.warm()
  await sleep(20)
  assert.deepEqual(sockets.map((s) => s.protocols[1]).sort(), ["one", "two"])
  const line = voice.say("[curious] Why?")
  assert.deepEqual(sockets[0].sent.map((m) => m.event), ["start", "text", "stop"])
  assert.equal(sockets[0].sent[0].request.reference_id, "sarah")
  sockets[0].audio()
  assert.ok(line.ready)
  const other = voice.say("No.") // while the first is still being made
  assert.equal(sockets[1].sent[1].text, "No.")
  const third = voice.say("Wait") // both busy
  const never = voice.say("Never mind")
  never.cancel()
  sockets[0].hear({ event: "finish", reason: "stop" })
  assert.ok(line.done && !line.failed)
  assert.equal(sockets[0].sent.at(-2).text, "Wait")
  assert.ok(!other.done && !third.done)
  assert.equal(voice.bytes, "[curious] Why?No.Wait".length) // what was called off in time is not paid for
  voice.close()
  assert.ok(third.done && third.failed)
})

test("voice: a lost connection is replaced and the line said again; no voice at all fails quickly", async () => {
  const { voice, sockets } = makeVoice()
  voice.warm()
  await sleep(20)
  const line = voice.say("Why?")
  sockets[0].close()
  await sleep(10)
  assert.equal(sockets[1].sent[1].text, "Why?")
  sockets[1].audio()
  sockets[1].hear({ event: "finish", reason: "stop" })
  assert.ok(line.done && !line.failed)
  voice.warm()
  await sleep(20)
  assert.equal(sockets.at(-1).protocols[1], "extra1")
  voice.close()

  const none = makeVoice({ tts: null })
  none.voice.getSession = async () => ({ tts: null })
  const silent = none.voice.say("Why?")
  await sleep(20)
  assert.ok(silent.failed)
  const down = makeVoice({ refuse: 99 })
  const unheard = down.voice.say("Why?")
  await sleep(80)
  assert.ok(unheard.failed)
})

test("messing around: the conversation ends with a ready-made line and nothing is voiced", async () => {
  const gone = { status: "off_topic", reply: "This is only for the question.", voiced: "" }
  const t = setUp({ ahead: gone, reply: gone })
  await explain(t, "blah blah potato rizz skibidi toilet")
  await sleep(1300)
  assert.equal(t.seen.outcome, "off_topic")
  assert.deepEqual(t.seen.voiced, [])
  assert.equal(t.seen.messages.at(-1).text, "This is only for the question.")
})

test("the voice gets the directions, the screen does not", async () => {
  const t = setUp({ check: { ok: false }, reply: { voiced: "[curious] Fresh?" } })
  await explain(t)
  await sleep(1100)
  assert.ok(t.seen.voiced.includes("[curious] Fresh?"))
  assert.equal(t.seen.messages.at(-1).text, "Fresh?")
  t.conversation.close()
})

test("the cost record separates speech that was played from speech made for nothing", async () => {
  const used = setUp({ ahead: { status: "resolved" }, reply: { status: "resolved", ms: 20 } })
  await explain(used)
  await sleep(2000)
  assert.ok(used.seen.usage.heard_bytes > 0)
  assert.equal(used.seen.usage.heard_bytes, used.seen.played.join("").length)
  assert.equal(used.seen.usage.spoken_bytes, used.seen.voiced.join("").length)
  const wasted = setUp({ check: { ok: false } }) // the prepared reply gets its voice, then is rejected
  await explain(wasted)
  await sleep(1100)
  wasted.conversation.close()
  assert.ok(wasted.seen.usage.spoken_bytes > wasted.seen.usage.heard_bytes)
  assert.equal(wasted.seen.usage.heard_bytes, wasted.seen.played.join("").length)
})

test("voice only once certain: nothing is made while they may carry on, and every line made is played", async () => {
  const early = setUp({ check: { ok: false } })
  await explain(early)
  await sleep(1100)
  early.conversation.close()
  assert.equal(early.seen.usage.early_voice, true)
  assert.ok(early.seen.usage.guesses > early.seen.usage.guesses_played)

  const certain = setUp({ check: { ok: false }, earlyVoice: false })
  await explain(certain)
  await sleep(300)
  assert.deepEqual(certain.seen.voiced, [])
  certain.ear().say("and more of the reactants") // they carry on: nothing was wasted
  certain.ear().pause()
  await sleep(1600)
  certain.conversation.close()
  assert.ok(certain.seen.played.length)
  assert.deepEqual(certain.seen.voiced, certain.seen.played)
  assert.equal(certain.seen.usage.spoken_bytes, certain.seen.usage.heard_bytes)
  assert.equal(certain.seen.usage.guesses, 0)

  const prepared = setUp({ earlyVoice: false, reply: { ms: 700 } }) // an approved one need not wait for the fresh one
  await explain(prepared)
  await sleep(900)
  assert.deepEqual(prepared.seen.played, ["Prepared?"])
  prepared.conversation.close()
})
