// Listening for the "stream" voice pipeline: microphone -> DeepInfra streaming speech-to-text.
//
//   mic -> AudioWorklet (16 kHz, 20 ms frames, off the main thread)
//       -> loudness: is the student making a sound, and since when are they quiet
//       -> WebSocket -> live words
//
// The trick that makes it quick: the recogniser only commits its last words once it has heard
// some silence after them. So 100 ms into every pause, 0.8 s of silence is pushed ahead of real
// time: the last word is then known about 0.35 s later instead of 1.3 s (measured 2026-12-14,
// with no loss of accuracy, also when the student carries on talking). That silence is a loan:
// DeepInfra ends a session whose audio runs about 10 s ahead of real time, so it is paid back by
// leaving out real silence later (feed), and never grows past MAX_AHEAD_MS.
//
// No word may be lost: what is said while still connecting is kept and sent (connectAll), a word
// that arrives after the tutor has begun is added to what the student said (onLateWords), and
// someone speaking too softly to be measured is recognised by their words (tooQuiet).
//
// While the tutor speaks ("guard"), only silence is sent unless the student makes a sound: the tutor
// is turned down at once, and the words decide whether it was an interruption, a "mm-hm", or the
// tutor's own voice coming back through the microphone.
//
// Audio is never stored. Callbacks:
//   onWords()               the live text changed (text())
//   onTick({ quietMs })     every 20 ms while listening
//   onPause() / onSpeech()  a pause began (100 ms quiet) / they carried on
//   onMaybeInterrupt(bool)  during the tutor's voice: a sound that may be the student / it was nothing
//   onLateWords(text)       the last words of the turn just finished arrived after all: its whole text
//   onInterrupt()           during the tutor's voice: the student said something (listening has begun)
//   onLost()                speech-to-text is gone for good

import { isBackchannel, isEcho, joinText } from "./streamText.js"

const RATE = 16000
const FRAME = 320
const FRAME_MS = 20
const PAUSE_MS = 100
const FLUSH_MS = 800
const ENOUGH_SILENCE_MS = 1200 // after this much, the last word is always out
const MAX_AHEAD_MS = 6500
const HELD_FRAMES = 12 // quiet frames kept back while paying: the start of the next word is among them
const LATE_WORDS_MS = 2500
const LATE_AFTER_SOUND_MS = 300 // they have just made a sound: these words cannot be from it yet
const EARLY_WORDS_MS = 700 // words still coming this long after the sound stopped: it has not stopped
const SETTLE_MS = 80 // after the recogniser finishes a phrase, this long without another = that was all
const SETTLE_WORDS_MS = 280 // the same, when it has not said the phrase is finished (it does not always)
const SETTLE_EMPTY_MS = 480 // nothing new at all after the pause: the words were already in
const ONSET_MS = 60 // shorter sounds are clicks
const STALE_MS = 2200 // noisy room: no new words for this long counts as quiet
const CALIBRATION_FRAMES = 15
const MAX_NOISE_FLOOR = 0.008
const PREROLL_FRAMES = 20
const RESEND_FRAMES = 250 // 5 s, for a dropped connection
const CONNECTING_FRAMES = 250 // 5 s said while still connecting
const SOUND_FRAMES = 400 // 8 s, for the end-of-turn model
const INTERRUPT_ONSET_MS = 140
const INTERRUPT_GIVE_UP_MS = 1800
const ECHO_LEARN_MS = 350
const HUSH_MS = 160 // the tutor's last word still ringing in the room
const RECONNECT_MS = [150, 500, 1200, 2500]

const CAPTURE_WORKLET = `
class StreamEar extends AudioWorkletProcessor {
  constructor() {
    super()
    this.ratio = sampleRate / ${RATE}
    this.frame = new Float32Array(${FRAME})
    this.fill = 0
    this.sum = 0
    this.count = 0
    this.position = 0
    this.last = 0
  }
  push(value) {
    this.frame[this.fill++] = value
    if (this.fill === ${FRAME}) {
      this.port.postMessage(this.frame, [this.frame.buffer])
      this.frame = new Float32Array(${FRAME})
      this.fill = 0
    }
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0]
    if (!channel) return true
    for (let i = 0; i < channel.length; i += 1) {
      if (this.ratio >= 1) { // shrink: average each group of samples
        this.sum += channel[i]
        this.count += 1
        this.position += 1
        if (this.position >= this.ratio) {
          this.position -= this.ratio
          this.push(this.sum / this.count)
          this.sum = 0
          this.count = 0
        }
      } else { // grow: straight line between samples
        while (this.position < 1) {
          this.push(this.last + (channel[i] - this.last) * this.position)
          this.position += this.ratio
        }
        this.position -= 1
        this.last = channel[i]
      }
    }
    return true
  }
}
registerProcessor("atlas-stream-ear", StreamEar)
`

function toBase64(frames) {
  const bytes = new Uint8Array(frames.length * FRAME * 2)
  const view = new DataView(bytes.buffer)
  frames.forEach((frame, f) => {
    for (let i = 0; i < FRAME; i += 1) {
      const value = Math.max(-1, Math.min(1, frame[i]))
      view.setInt16(2 * (f * FRAME + i), value * 32767, true)
    }
  })
  let binary = ""
  for (let i = 0; i < bytes.length; i += 4096) binary += String.fromCharCode(...bytes.subarray(i, i + 4096))
  return btoa(binary)
}

const SILENT_FRAME = new Float32Array(FRAME)
const SILENCE = toBase64(Array.from({ length: 10 }, () => new Float32Array(FRAME))) // 200 ms

const countWords = (text) => text.split(/\s+/).filter(Boolean).length

export class StreamEar {
  constructor({ getSession, ...callbacks }) {
    this.getSession = getSession
    this.on = callbacks
    this.mode = "off" // off | listen | guard
    this.ready = false
    this.closed = false
    this.noiseFloor = null
    this.calibration = []
    this.preroll = []
    this.sound = []
    this.unsent = []
    this.resend = []
    this.clockMs = 0 // sound sent on this connection, silence included: the recogniser's own clock
    this.seconds = 0 // connected to the recogniser by earlier connections (it bills by connection time)
    this.aheadMs = 0 // silence sent before its time and not paid back yet
    this.held = []
    this.owed = false // sound was sent that has not had its silence yet
    this.silenceMs = 0 // silence sent since the last sound
    this.quietRun = 0
    this.loudRun = 0
    this.sensitivity = 1 // lower: a soft voice or a quiet microphone
    this.done = new Set() // finished phrases
    this.skip = new Map() // phrase still open when a turn ended -> how many of its words belong to that turn
    this.past = null // the turn just finished, while its last words may still arrive
    this.falseAlarms = 0
    this.resetTurn()
  }

  resetTurn() {
    this.phrases = [] // finished
    this.open = null // { id, text }: still being recognised
    this.settled = true
    this.quietMs = 0
    this.voicedMs = 0
    this.spoke = false
    this.paused = false
    this.turnMs = 0
    this.lastSoundAt = 0
    this.wordsAt = 0
    clearTimeout(this.settleTimer)
  }

  emit(name, ...args) {
    if (!this.closed) this.on[name]?.(...args)
  }

  // Everything recognised this turn, including the phrase still being worked out.
  text() {
    return joinText(...this.phrases, this.open?.text)
  }

  get talking() {
    return this.spoke && !this.paused
  }

  // Seconds of connection since last asked (for the cost record).
  takeSeconds() {
    const now = performance.now()
    const seconds = this.seconds + (this.onlineSince ? (now - this.onlineSince) / 1000 : 0)
    this.seconds = 0
    if (this.onlineSince) this.onlineSince = now
    return seconds
  }

  // ── set-up ─────────────────────────────────────────────────────────────────

  // First call from a tap. The microphone and the recogniser connect side by side.
  async connectAll() {
    if (this.ready) return
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    this.context = new AudioContextClass()
    this.context.resume?.().catch(() => {})
    const microphone = navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    })
    const connected = this.connect()
    connected.catch(() => {}) // (awaited below; the microphone's own error comes first)
    this.microphone = await microphone
    if (this.closed) {
      this.release()
      throw new Error("closed")
    }
    const url = URL.createObjectURL(new Blob([CAPTURE_WORKLET], { type: "application/javascript" }))
    try {
      await this.context.audioWorklet.addModule(url)
    } finally {
      URL.revokeObjectURL(url)
    }
    const source = this.context.createMediaStreamSource(this.microphone)
    this.capture = new AudioWorkletNode(this.context, "atlas-stream-ear")
    this.capture.port.onmessage = ({ data }) => this.onFrame(data)
    source.connect(this.capture) // never to the speakers
    await connected
    if (this.closed) {
      this.release()
      throw new Error("closed")
    }
    this.ready = true
  }

  async connect() {
    const { stt } = await this.getSession()
    if (this.closed) return
    await new Promise((resolve, reject) => {
      // Browsers cannot set headers on a WebSocket: the token travels as a subprotocol.
      const protocolToken = String(stt.token).replace(/^jwt:/, "jwt.")
      const socket = new WebSocket(stt.url, ["realtime", `openai-insecure-api-key.${protocolToken}`])
      this.socket = socket
      let opened = false
      const timer = setTimeout(() => socket.close(), 6000)
      socket.onmessage = ({ data }) => {
        if (socket !== this.socket) return
        let event
        try {
          event = JSON.parse(data)
        } catch {
          return
        }
        if (event.type === "session.updated" && !opened) {
          opened = true
          clearTimeout(timer)
          this.online = true
          this.onlineSince = performance.now()
          this.attempt = 0
          this.aheadMs = this.unsent.length * FRAME_MS // (sent at once now)
          this.flushUnsent()
          resolve()
        } else this.onEvent(event)
      }
      socket.onopen = () =>
        socket.send(
          JSON.stringify({
            type: "session.update",
            session: { type: "transcription", audio: { input: { format: { type: "audio/pcm", rate: RATE } } } },
          })
        )
      socket.onclose = () => {
        clearTimeout(timer)
        if (socket !== this.socket) return
        this.online = false
        this.disconnected()
        if (opened) this.reconnect()
        else reject(new Error("Speech recognition could not connect."))
      }
    })
  }

  disconnected() {
    if (this.onlineSince) this.seconds += (performance.now() - this.onlineSince) / 1000
    this.onlineSince = null
  }

  // The connection dropped: open a new one and send again what had not been written down yet.
  reconnect() {
    if (this.closed || this.reconnecting) return
    const wait = RECONNECT_MS[this.attempt || 0]
    if (wait === undefined) {
      this.emit("onLost")
      return
    }
    this.attempt = (this.attempt || 0) + 1
    this.reconnecting = setTimeout(() => {
      this.reconnecting = null
      if (this.closed) return
      this.unsent = this.resend.map(({ frame }) => frame)
      this.resend = this.resend.map(({ frame }, i) => ({ frame, at: i * FRAME_MS }))
      this.clockMs = this.resend.length * FRAME_MS
      this.connect().then(
        () => {
          this.open = null // (its words come again, from the sound sent again)
          if (this.paused || this.mode === "guard") this.flushWords()
        },
        () => this.reconnect()
      )
    }, wait)
  }

  release() {
    this.microphone?.getTracks().forEach((track) => track.stop())
    this.microphone = null
    if (this.capture) this.capture.port.onmessage = null
    this.capture = null
    this.context?.close?.().catch(() => {})
    this.context = null
  }

  close() {
    if (this.closed) return
    this.closed = true
    this.mode = "off"
    clearTimeout(this.settleTimer)
    clearTimeout(this.reconnecting)
    clearTimeout(this.maybeTimer)
    const socket = this.socket
    this.socket = null
    this.disconnected()
    try {
      if (this.online) socket?.send(JSON.stringify({ type: "session.close" }))
      socket?.close()
    } catch {
      // already closed
    }
    this.release()
  }

  // ── sending ────────────────────────────────────────────────────────────────

  // The student's sound, in order. Whatever was sounded last must be followed by enough
  // silence, or the recogniser keeps its last words to itself until someone speaks again. After
  // that, real silence is left out until the silence sent ahead is paid back; the newest quiet
  // frames are kept, because a soft first consonant is in them.
  feed(frame, quiet) {
    this.quietRun = quiet ? this.quietRun + FRAME_MS : 0
    this.loudRun = quiet ? 0 : this.loudRun + FRAME_MS
    if (this.loudRun >= ONSET_MS) {
      this.owed = true
      this.silenceMs = 0
    }
    const idle = this.mode === "guard" ? !this.maybe : this.paused || !this.spoke
    if (idle && quiet && !this.owed && this.silenceMs >= this.enoughSilence && this.aheadMs > 0) {
      this.held.push(frame)
      if (this.held.length > HELD_FRAMES) {
        this.held.shift()
        this.aheadMs -= FRAME_MS
      }
      return
    }
    this.sendHeld()
    this.send(frame)
    if (quiet) this.silenceMs += FRAME_MS
    if (!this.owed || !quiet) return
    if (this.quietRun >= FLUSH_MS) this.owed = false // it has had real silence instead
    else if (idle && this.quietRun >= PAUSE_MS && this.aheadMs + FLUSH_MS <= MAX_AHEAD_MS) this.flushWords()
  }

  // A phrase it has not finished may have a word still to come: then it gets more.
  get enoughSilence() {
    const unfinished = this.mode === "guard" ? this.past?.open : this.open
    return unfinished ? 3 * ENOUGH_SILENCE_MS : ENOUGH_SILENCE_MS
  }

  sendHeld() {
    if (!this.held.length) return
    this.held.forEach((frame) => this.send(frame))
    this.held = []
  }

  send(frame) {
    this.resend.push({ frame, at: this.clockMs })
    this.clockMs += FRAME_MS
    if (this.resend.length > RESEND_FRAMES) this.resend.shift()
    this.unsent.push(frame)
    if (this.unsent.length > RESEND_FRAMES) this.unsent.shift()
    if (this.unsent.length >= 2) this.flushUnsent()
  }

  flushUnsent() {
    if (!this.online) return
    while (this.unsent.length) this.append(toBase64(this.unsent.splice(0, 25)))
  }

  append(audio) {
    try {
      this.socket?.send(JSON.stringify({ type: "input_audio_buffer.append", audio }))
    } catch {
      // closing: onclose reconnects
    }
  }

  // Silence ahead of time: the recogniser commits the last words now.
  flushWords() {
    this.settled = false
    this.flushUnsent()
    if (this.online && this.aheadMs + FLUSH_MS <= MAX_AHEAD_MS) {
      for (let i = 0; i < FLUSH_MS / 200; i += 1) this.append(SILENCE)
      this.aheadMs += FLUSH_MS
      this.clockMs += FLUSH_MS
      this.owed = false
      this.silenceMs += FLUSH_MS
    }
    this.waitToSettle(this.text() ? SETTLE_EMPTY_MS : 2 * SETTLE_EMPTY_MS)
  }

  waitToSettle(ms) {
    clearTimeout(this.settleTimer)
    this.settleTimer = setTimeout(() => {
      if (!this.online && this.reconnecting) {
        this.waitToSettle(300)
        return
      }
      // (A phrase still open stays open: should more of it come after all, the text is corrected.)
      this.settled = true
      this.resend = []
      if (this.mode === "guard") this.judgeInterrupt(true)
      else this.emit("onWords")
    }, ms)
  }

  // ── words ──────────────────────────────────────────────────────────────────

  onEvent(event) {
    const type = String(event.type || "")
    if (type === "error") {
      console.warn("Speech recognition:", event.error?.message || "error")
      return
    }
    if (!type.startsWith("conversation.item.input_audio_transcription.")) return
    const id = event.item_id
    if (this.mode === "off" || this.done.has(id)) return
    const finished = type.endsWith(".completed")
    let heard = String(event.transcript ?? (this.open?.id === id ? this.open.text : "") + (event.delta || "")).trim()
    if (finished) {
      this.done.add(id)
      if (this.done.size > 400) this.done = new Set([...this.done].slice(-50))
      this.trimResend(event.words)
    }
    if (this.isPast(id)) {
      this.addLateWords(id, heard, finished)
      return
    }
    // A phrase that began in an earlier turn and runs on into this one: only its new words count.
    if (this.skip.has(id)) heard = heard.split(/\s+/).slice(this.skip.get(id)).join(" ")
    const before = this.text()
    if (this.open && this.open.id !== id) {
      this.phrases.push(this.open.text)
      this.done.add(this.open.id)
      this.open = null
    }
    if (finished) {
      this.open = null
      if (heard) this.phrases.push(heard)
      if (!this.settled) this.waitToSettle(SETTLE_MS)
    } else {
      this.open = { id, text: heard }
      if (!this.settled) this.waitToSettle(SETTLE_WORDS_MS)
    }
    if (this.text() === before) return
    this.wordsAt = performance.now()
    if (this.mode === "listen") this.tooQuiet()
    if (this.mode === "guard") this.judgeInterrupt(false)
    else this.emit("onWords")
  }

  // Sound sent before the last finished word need not be sent again after a dropped connection.
  trimResend(timed) {
    const end = timed?.length ? Number(timed[timed.length - 1].end) * 1000 : NaN
    // (no times given: keep a second, its last words may still be on their way)
    this.resend = Number.isFinite(end) ? this.resend.filter(({ at }) => at >= end - 60) : this.resend.slice(-50)
  }

  // Words are coming, but the sound says nobody is speaking: a soft voice or a quiet microphone.
  // Listen more closely from now on, and do not take it for the end of their turn.
  tooQuiet() {
    if (!this.spoke) {
      this.sensitivity = Math.max(0.5, this.sensitivity * 0.7)
      this.spoke = true
      this.paused = false
      this.quietMs = 0
      this.lastSoundAt = this.wordsAt
    } else if (this.paused && this.quietMs > EARLY_WORDS_MS) {
      this.sensitivity = Math.max(0.5, this.sensitivity * 0.7)
      this.paused = false
      this.quietMs = 0
      this.lastSoundAt = this.wordsAt
      this.emit("onSpeech")
    }
  }

  // ── the turn just finished ─────────────────────────────────────────────────

  // While the tutor speaks and the student is silent, only silence is sent: any words that still
  // arrive were said before.
  isPast(id) {
    if (!this.past) return false
    if (performance.now() > this.past.until) {
      this.past = null
      return false
    }
    if (this.mode !== "guard") return false
    return !this.maybe || (this.past.open?.id === id && performance.now() - this.maybeAt < LATE_AFTER_SOUND_MS)
  }

  addLateWords(id, heard, finished) {
    const { past } = this
    const before = joinText(...past.phrases, past.open?.text)
    if (past.open && past.open.id !== id) {
      past.phrases.push(past.open.text)
      past.skipped = 0
    }
    if (!finished) this.skip.set(id, countWords(heard))
    if (past.skipped) heard = heard.split(/\s+/).slice(past.skipped).join(" ")
    past.open = { id, text: heard }
    if (finished) {
      past.phrases.push(heard)
      past.open = null
    }
    const text = joinText(...past.phrases, past.open?.text)
    if (text !== before) this.emit("onLateWords", text)
  }

  // ── turns ──────────────────────────────────────────────────────────────────

  // Phrases still on their way belong to the past.
  dropPending() {
    const { open } = this
    if (this.skip.size > 50) this.skip = new Map([...this.skip].slice(-10))
    const earlier = open ? this.skip.get(open.id) || 0 : 0
    if (open) this.skip.set(open.id, earlier + countWords(open.text))
  }

  listen() {
    if (this.closed) return
    if (this.mode === "guard" && this.maybe && !isEcho(this.text(), this.tutorText)) {
      // They began talking just as the tutor finished: what has been heard so far counts.
      clearTimeout(this.maybeTimer)
      this.maybe = false
      this.mode = "listen"
      this.spoke = true
      this.paused = this.maybeQuietMs >= PAUSE_MS
      return
    }
    const afterTutor = this.mode === "guard"
    clearTimeout(this.maybeTimer)
    this.maybe = false
    this.dropPending()
    this.resetTurn()
    this.resend = []
    this.hushMs = afterTutor ? HUSH_MS : 0
    if (afterTutor) this.preroll = [] // (it holds the end of the tutor's own voice)
    this.mode = "listen"
    if (!afterTutor) this.past = null
    const early = this.preroll // a first word said straight away, or while still connecting, is kept
    this.preroll = []
    early.forEach((frame) => this.listenFrame(frame))
  }

  // The tutor is about to speak `text`.
  guard(text) {
    if (this.closed) return
    this.sendHeld()
    this.past = { phrases: [...this.phrases], open: this.open, skipped: this.open ? this.skip.get(this.open.id) || 0 : 0, until: performance.now() + LATE_WORDS_MS }
    this.dropPending()
    this.resetTurn()
    this.mode = "guard"
    this.tutorText = text
    this.guardMs = 0
    this.maybeQuietMs = 0
    this.echoLevel = 0
    this.maybe = false
  }

  stop() {
    this.dropPending()
    this.resetTurn()
    clearTimeout(this.maybeTimer)
    this.mode = "off"
    this.past = null
    this.held = []
    this.unsent = []
  }

  // The student tapped "finished": get the last words now.
  finish() {
    if (this.mode !== "listen") return
    if (!this.paused) {
      this.paused = true
      this.flushWords()
    }
  }

  // The last few seconds as the end-of-turn model wants them (16 kHz mono).
  recentSound() {
    const out = new Float32Array(this.sound.length * FRAME)
    this.sound.forEach((frame, i) => out.set(frame, i * FRAME))
    return out
  }

  // ── audio ──────────────────────────────────────────────────────────────────

  onFrame(frame) {
    if (this.closed) return
    const { level } = this.measure(frame)

    // Learn the room's background level, then follow it down (and up only slowly).
    if (this.noiseFloor === null) {
      this.calibration.push(level)
      if (this.calibration.length >= CALIBRATION_FRAMES) {
        const sorted = [...this.calibration].sort((a, b) => a - b)
        this.noiseFloor = Math.min(sorted[Math.floor(sorted.length * 0.2)] || 0.002, MAX_NOISE_FLOOR)
      }
    } else if (level < this.noiseFloor) this.noiseFloor = level
    else this.noiseFloor = Math.min(MAX_NOISE_FLOOR, this.noiseFloor + (level - this.noiseFloor) * 0.0005)
    this.sound.push(frame)
    if (this.sound.length > SOUND_FRAMES) this.sound.shift()

    if (this.mode === "listen") this.listenFrame(frame)
    else if (this.mode === "guard") this.guardFrame(frame)
    else this.keepPreroll(frame, this.ready ? PREROLL_FRAMES : CONNECTING_FRAMES)
  }

  // How loud this is, and what counts as a voice in this room on this microphone.
  measure(frame) {
    let sum = 0
    for (let i = 0; i < FRAME; i += 1) sum += frame[i] * frame[i]
    const floor = this.noiseFloor ?? 0.002
    const ease = this.sensitivity
    return {
      level: Math.sqrt(sum / FRAME),
      on: Math.max(0.004 * ease, floor * (1 + 2 * ease)),
      off: Math.max(0.002 * ease, floor * (1 + 0.6 * ease)),
      still: Math.max(0.0005, floor * 1.6), // the room alone: only this may ever be left out
    }
  }

  keepPreroll(frame, most = PREROLL_FRAMES) {
    this.preroll.push(frame)
    if (this.preroll.length > most) this.preroll.shift()
  }

  listenFrame(frame) {
    const { level, on, off, still } = this.measure(frame)
    const now = performance.now()
    this.voicedMs = level > on ? this.voicedMs + FRAME_MS : level > off && this.voicedMs ? this.voicedMs + FRAME_MS : 0
    let sounding = this.voicedMs >= ONSET_MS || (!this.paused && this.spoke && level > off)
    if (this.hushMs > 0) {
      this.hushMs -= FRAME_MS
      if (level < on * 3) sounding = false
    }
    // A noisy room never goes quiet: when no new words have come for a while, they have stopped.
    if (sounding && this.spoke && this.wordsAt && this.text() && now - this.wordsAt > STALE_MS) sounding = false

    if (sounding) {
      this.lastSoundAt = now
      this.quietMs = 0
      if (!this.spoke || this.paused) {
        const resumed = this.spoke
        this.spoke = true
        this.paused = false
        clearTimeout(this.settleTimer)
        this.settled = true
        if (resumed) this.emit("onSpeech")
      }
    } else {
      this.quietMs += FRAME_MS
      if (this.spoke && !this.paused && this.quietMs >= PAUSE_MS) {
        this.paused = true
        this.flushWords()
        this.emit("onPause")
      }
    }
    this.feed(frame, level < still)
    if (this.spoke) this.turnMs += FRAME_MS
    this.emit("onTick", { quietMs: this.quietMs, level, sounding })
  }

  // ── the tutor is speaking ──────────────────────────────────────────────────

  guardFrame(frame) {
    const { level, on, off } = this.measure(frame)
    this.guardMs += FRAME_MS
    // What leaks from the speakers into the microphone, learned from the first moments.
    if (this.guardMs <= ECHO_LEARN_MS) this.echoLevel = Math.max(this.echoLevel, level)
    const threshold = Math.max(on * 1.3, Math.min(this.echoLevel, 0.05) * 1.8) * (1 + Math.min(3, this.falseAlarms) * 0.5)
    this.voicedMs = level > threshold ? this.voicedMs + FRAME_MS : Math.max(0, this.voicedMs - FRAME_MS / 2)

    if (!this.maybe) {
      this.keepPreroll(frame)
      if (this.voicedMs < INTERRUPT_ONSET_MS) {
        this.feed(SILENT_FRAME, true) // the recogniser gets silence meanwhile and finishes the phrase it was on
        return
      }
      this.maybe = true
      this.held = []
      this.owed = true
      this.maybeAt = performance.now()
      this.maybeQuietMs = 0
      this.phrases = []
      this.lastSoundAt = performance.now()
      this.emit("onMaybeInterrupt", true)
      this.preroll.forEach((held) => this.send(held))
      this.preroll = []
      clearTimeout(this.maybeTimer)
      this.maybeTimer = setTimeout(() => this.judgeInterrupt(true), INTERRUPT_GIVE_UP_MS)
      return
    }
    this.send(frame)
    if (level > off) {
      this.maybeQuietMs = 0
      this.lastSoundAt = performance.now()
    } else this.maybeQuietMs += FRAME_MS
    if (this.maybeQuietMs === PAUSE_MS) this.flushWords()
  }

  // Were those words the student's?
  judgeInterrupt(last) {
    if (this.mode !== "guard" || !this.maybe) return
    const heard = this.text()
    const real = heard && !isBackchannel(heard) && !isEcho(heard, this.tutorText)
    // One short word may still be the start of "yeah but...": wait for more unless it is all there is.
    if (real && (last || heard.split(/\s+/).length >= 2)) {
      clearTimeout(this.maybeTimer)
      this.maybe = false
      this.falseAlarms = 0
      this.mode = "listen"
      this.spoke = true
      this.paused = this.maybeQuietMs >= PAUSE_MS
      this.quietMs = this.maybeQuietMs
      this.voicedMs = 0
      this.emit("onInterrupt")
      return
    }
    if (!last) return
    clearTimeout(this.maybeTimer)
    this.maybe = false
    this.falseAlarms += 1
    this.dropPending()
    this.phrases = []
    this.open = null
    this.voicedMs = 0
    this.emit("onMaybeInterrupt", false)
  }
}
