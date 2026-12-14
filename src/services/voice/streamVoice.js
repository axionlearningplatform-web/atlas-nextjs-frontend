// The tutor's voice for the "stream" pipeline: Fish Audio S3 Pro, streamed straight to the browser
// and played as it arrives.
//
// Connections to Fish Audio stay open for the whole conversation, so a reply never waits for one
// (an idle one costs nothing and does not count towards their limit on simultaneous requests).
// Each speaks one line at a time and a line cannot be called off, so there are two: while one
// finishes a reply nobody needs any more, the other is free. Their tokens work once.
//
//   const line = voice.say("Why does it float?")   starts making the sound now
//   player.play(line, { onStart, onEnd })          plays it (from the start, even if half made)
//   player.duck(true) / player.stop()              quieter / silent within a few hundredths of a second

import { decode, encode } from "./msgpack.js"

const MIN_BUFFER_S = 0.08 // sound in hand before starting, so a slow network does not stutter
const LEAD_S = 0.02
const TRIM_LEVEL = 0.012 // quieter than this before the first word is not speech
const TRIM_KEEP_S = 0.03
const DUCKED = 0.12

// One line of speech being made.
class Line {
  constructor(text) {
    this.text = text
    this.length = text.replace(/\[[^\]]*\]|<\|[^|]*\|>/g, "").length // of what is heard
    this.chunks = [] // Float32Array
    this.seconds = 0
    this.done = false
    this.failed = false
    this.cancelled = false
    this.listeners = new Set()
  }

  get ready() {
    return this.seconds >= MIN_BUFFER_S || (this.done && this.seconds > 0)
  }

  changed() {
    this.listeners.forEach((listener) => listener(this))
  }

  cancel() {
    if (this.done || this.cancelled) return
    this.cancelled = true // (not started: never sent, so never paid for)
  }
}

// 16-bit little-endian PCM arriving in arbitrary pieces -> Float32, without the silence the
// voice model often puts before its first word (about half a second).
export class PcmReader {
  constructor(rate) {
    this.rate = rate
    this.odd = null
    this.started = false
    this.held = [] // the last quiet samples before the first word
  }

  push(bytes) {
    let data = bytes
    if (this.odd !== null) {
      data = new Uint8Array(bytes.length + 1)
      data[0] = this.odd
      data.set(bytes, 1)
      this.odd = null
    }
    if (data.length % 2) {
      this.odd = data[data.length - 1]
      data = data.subarray(0, data.length - 1)
    }
    const view = new DataView(data.buffer, data.byteOffset, data.length)
    const samples = new Float32Array(data.length / 2)
    for (let i = 0; i < samples.length; i += 1) samples[i] = view.getInt16(2 * i, true) / 32768
    if (this.started) return samples
    const first = samples.findIndex((value) => Math.abs(value) > TRIM_LEVEL)
    const keep = Math.round(this.rate * TRIM_KEEP_S)
    if (first < 0) {
      this.held = [...this.held, ...samples].slice(-keep)
      return new Float32Array(0)
    }
    this.started = true
    const before = [...this.held, ...samples.subarray(0, first)].slice(-keep)
    const out = new Float32Array(before.length + samples.length - first)
    out.set(before)
    out.set(samples.subarray(first), before.length)
    return out
  }
}

const SOCKETS = 2
const TOKEN_FRESH_MS = 100_000 // the session's tokens must be used within 2 minutes
const OPEN_TIMEOUT_MS = 6000

export const bytesOf = (text) => new TextEncoder().encode(text).length

export class StreamVoice {
  // getSession() -> { tts: { url, tokens, voice, latency, rate } | null }
  // getVoice()   -> the same with one new token (a connection was lost)
  constructor({ getSession, getVoice, Socket = globalThis.WebSocket }) {
    Object.assign(this, { getSession, getVoice, Socket })
    this.bytes = 0 // of text sent to be spoken (the cost record)
    this.lanes = [] // { socket, open, line, pcm }
    this.waiting = []
    this.tokens = null
    this.available = true
    this.generation = 0
  }

  // Opens the connections before they are needed. Call again at any time: only missing ones are opened.
  warm() {
    while (this.available && this.lanes.length < SOCKETS) this.openLane()
  }

  say(text) {
    const line = new Line(text)
    line.tries = 0
    if (!text) this.fail(line)
    else {
      this.waiting.push(line)
      this.next()
    }
    return line
  }

  close() {
    this.generation += 1
    const { lanes } = this
    this.lanes = []
    this.waiting.splice(0).forEach((line) => this.fail(line))
    lanes.forEach((lane) => {
      if (lane.line) this.fail(lane.line)
      lane.line = null
      lane.socket?.close(1000)
    })
  }

  // ── connections ────────────────────────────────────────────────────────────

  async token() {
    const session = await this.getSession()
    if (!session.tts) {
      this.available = false
      throw new Error("no voice")
    }
    if (this.tokens?.of !== session) this.tokens = { of: session, left: [...(session.tts.tokens || [])], until: performance.now() + TOKEN_FRESH_MS }
    const { left, until } = this.tokens
    if (left.length && performance.now() < until) return { ...session.tts, token: left.shift() }
    const voice = await this.getVoice()
    return { ...voice, token: voice.tokens[0] }
  }

  openLane() {
    const lane = { socket: null, open: false, line: null, pcm: null }
    const { generation } = this
    this.lanes.push(lane)
    const lost = () => {
      clearTimeout(lane.timer)
      if (generation !== this.generation || !this.lanes.includes(lane)) return
      this.lanes = this.lanes.filter((item) => item !== lane)
      const { line } = lane
      lane.line = null
      if (line) this.again(line)
      else if (!lane.open) this.giveUp()
      this.next()
    }
    this.token()
      .then((voice) => {
        if (generation !== this.generation) return
        lane.voice = voice
        // Browsers cannot set headers on a WebSocket: the token travels as a subprotocol.
        const socket = new this.Socket(voice.url, ["bearer", voice.token])
        socket.binaryType = "arraybuffer"
        lane.socket = socket
        lane.timer = setTimeout(() => socket.close(), OPEN_TIMEOUT_MS)
        socket.onopen = () => {
          clearTimeout(lane.timer)
          lane.open = true
          this.next()
        }
        socket.onmessage = ({ data }) => this.onEvent(lane, data)
        socket.onclose = lost
      })
      .catch(lost)
    return lane
  }

  // A connection could not be opened: lines must not wait for ever.
  giveUp() {
    this.refused = (this.refused || 0) + 1
    if (this.refused < 3 && this.available) return
    if (!this.lanes.some((lane) => lane.open)) this.waiting.splice(0).forEach((line) => this.fail(line))
  }

  next() {
    this.waiting = this.waiting.filter((line) => !line.cancelled || (this.fail(line), false))
    while (this.waiting.length) {
      const lane = this.lanes.find((item) => item.open && !item.line && item.socket.readyState === 1)
      if (!lane) {
        if (!this.available) this.waiting.splice(0).forEach((line) => this.fail(line))
        else if (this.lanes.length < SOCKETS) this.openLane()
        return
      }
      this.refused = 0
      this.speak(lane, this.waiting.shift())
    }
  }

  // ── one line ───────────────────────────────────────────────────────────────

  speak(lane, line) {
    const { voice, socket } = lane
    lane.line = line
    lane.pcm = new PcmReader(voice.rate)
    line.rate = voice.rate
    line.tries += 1
    this.bytes += bytesOf(line.text)
    const request = { text: "", reference_id: voice.voice, format: "pcm", sample_rate: voice.rate, latency: voice.latency, language: "en" }
    socket.send(encode({ event: "start", request }))
    socket.send(encode({ event: "text", text: line.text }))
    socket.send(encode({ event: "stop" })) // = that is all: say it now
  }

  onEvent(lane, data) {
    let event
    try {
      event = decode(data)
    } catch {
      return
    }
    const { line } = lane
    if (event.event === "audio") {
      if (!line || line.cancelled || !event.audio?.length) return
      const samples = lane.pcm.push(event.audio)
      if (!samples.length) return
      line.chunks.push(samples)
      line.seconds += samples.length / line.rate
      line.changed()
    } else if (event.event === "finish" || event.event === "error") {
      if (event.event === "error") console.warn("Voice:", event.error)
      lane.line = null
      if (line) {
        if (event.event === "finish" && event.reason !== "error" && line.seconds) this.complete(line)
        else this.again(line)
      }
      this.next()
    }
  }

  complete(line) {
    line.done = true
    line.changed()
  }

  fail(line) {
    line.failed = !line.seconds
    this.complete(line)
  }

  // One more try, unless part of it has been heard already.
  again(line) {
    if (line.cancelled || line.seconds || line.tries >= 2) this.fail(line)
    else this.waiting.unshift(line)
  }
}

export class StreamPlayer {
  constructor() {
    this.current = null
  }

  // Call from a tap: browsers (iPad especially) only allow sound after a gesture.
  unlock() {
    if (!this.context) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      this.context = new AudioContextClass()
    }
    if (this.context.state !== "running") this.context.resume?.().catch(() => {})
  }

  play(line, { onStart, onEnd } = {}) {
    this.stop()
    this.unlock()
    const context = this.context
    const gain = context.createGain()
    gain.connect(context.destination)
    const play = { line, gain, sources: new Set(), fed: 0, head: 0, startAt: null, over: false }
    this.current = play

    const finish = () => {
      if (play.over) return
      play.over = true
      clearTimeout(play.watchdog)
      line.listeners.delete(feed)
      if (this.current === play) this.current = null
      onEnd?.()
    }
    const feed = () => {
      if (play.over) return
      while (play.fed < line.chunks.length) {
        const samples = line.chunks[play.fed]
        play.fed += 1
        const buffer = context.createBuffer(1, samples.length, line.rate)
        buffer.copyToChannel(samples, 0)
        const source = context.createBufferSource()
        source.buffer = buffer
        source.connect(gain)
        const at = Math.max(context.currentTime + LEAD_S, play.head)
        source.start(at)
        play.head = at + buffer.duration
        play.sources.add(source)
        source.onended = () => {
          play.sources.delete(source)
          if (line.done && play.fed >= line.chunks.length && !play.sources.size) finish()
        }
        if (play.startAt === null) {
          play.startAt = at
          onStart?.()
        }
      }
      if (!line.done || play.over) return
      if (!play.sources.size) finish()
      else if (!play.watchdog) {
        // Never hang the conversation if the browser does not report the end (audio suspended).
        play.watchdog = setTimeout(finish, Math.max(0, play.head - context.currentTime) * 1000 + 1500)
      }
    }
    line.listeners.add(feed)
    feed()
  }

  // How much of the line has been heard: { ms, fraction }.
  progress() {
    const play = this.current
    if (!play || play.startAt === null) return { ms: 0, fraction: 0 }
    const heard = Math.max(0, this.context.currentTime - play.startAt)
    // Still being made: estimate its full length from the words (about 15 characters a second).
    const total = play.line.done ? play.line.seconds : Math.max(play.line.seconds, play.line.length / 15)
    return { ms: heard * 1000, fraction: total ? Math.min(1, heard / total) : 0 }
  }

  duck(on) {
    const play = this.current
    if (play) play.gain.gain.setTargetAtTime(on ? DUCKED : 1, this.context.currentTime, 0.015)
  }

  stop() {
    const play = this.current
    if (!play) return
    this.current = null
    play.over = true // (its onEnd is not called: whoever stops it decides what happens next)
    clearTimeout(play.watchdog)
    play.line.listeners.clear()
    const now = this.context.currentTime
    play.gain.gain.setTargetAtTime(0, now, 0.01) // a short fade, so it does not click
    play.sources.forEach((source) => {
      try {
        source.stop(now + 0.06)
      } catch {
        // already ended
      }
    })
  }

  close() {
    this.stop()
    this.context?.close?.().catch(() => {})
    this.context = null
  }
}
