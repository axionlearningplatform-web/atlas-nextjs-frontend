// The little of MessagePack that Fish Audio's live voice needs: small maps of text, numbers and
// true/false out; maps with sound in them back. (msgpack.org; tested in voiceStream.test.mjs)

const utf8 = new TextEncoder()
const fromUtf8 = new TextDecoder()

export function encode(value) {
  const out = []
  const write = (item) => {
    if (item === null || item === undefined) out.push(0xc0)
    else if (typeof item === "boolean") out.push(item ? 0xc3 : 0xc2)
    else if (Number.isInteger(item) && item >= 0 && item <= 0xffffffff) {
      if (item < 0x80) out.push(item)
      else out.push(0xce, item >>> 24, (item >>> 16) & 255, (item >>> 8) & 255, item & 255)
    } else if (typeof item === "number") {
      const bytes = new Uint8Array(8)
      new DataView(bytes.buffer).setFloat64(0, item)
      out.push(0xcb, ...bytes)
    } else if (typeof item === "string") {
      const bytes = utf8.encode(item)
      if (bytes.length < 32) out.push(0xa0 | bytes.length)
      else out.push(0xda, bytes.length >> 8, bytes.length & 255) // (up to 64 KB)
      for (const byte of bytes) out.push(byte)
    } else {
      const entries = Object.entries(item).filter(([, inner]) => inner !== undefined)
      out.push(0xde, entries.length >> 8, entries.length & 255)
      for (const [key, inner] of entries) {
        write(key)
        write(inner)
      }
    }
  }
  write(value)
  return new Uint8Array(out)
}

export function decode(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  let at = 0
  const uint = (size) => {
    const value = size === 1 ? view.getUint8(at) : size === 2 ? view.getUint16(at) : view.getUint32(at)
    at += size
    return value
  }
  const raw = (length) => {
    if (at + length > bytes.length) throw new Error("msgpack: cut off")
    at += length
    return bytes.subarray(at - length, at)
  }
  const text = (length) => fromUtf8.decode(raw(length))
  const list = (length) => Array.from({ length }, read)
  const map = (length) => {
    const out = {}
    for (let i = 0; i < length; i += 1) {
      const key = read()
      out[key] = read()
    }
    return out
  }
  function read() {
    const type = uint(1)
    if (type < 0x80) return type
    if (type < 0x90) return map(type & 15)
    if (type < 0xa0) return list(type & 15)
    if (type < 0xc0) return text(type & 31)
    if (type >= 0xe0) return type - 256
    switch (type) {
      case 0xc0: return null
      case 0xc2: return false
      case 0xc3: return true
      case 0xc4: case 0xc5: case 0xc6: return raw(uint(1 << (type - 0xc4)))
      case 0xca: at += 4; return view.getFloat32(at - 4)
      case 0xcb: at += 8; return view.getFloat64(at - 8)
      case 0xcc: case 0xcd: case 0xce: return uint(1 << (type - 0xcc))
      case 0xcf: return uint(4) * 4294967296 + uint(4)
      case 0xd0: at += 1; return view.getInt8(at - 1)
      case 0xd1: at += 2; return view.getInt16(at - 2)
      case 0xd2: at += 4; return view.getInt32(at - 4)
      case 0xd3: at += 8; return Number(view.getBigInt64(at - 8))
      case 0xd9: case 0xda: case 0xdb: return text(uint(1 << (type - 0xd9)))
      case 0xdc: case 0xdd: return list(uint(type === 0xdc ? 2 : 4))
      case 0xde: case 0xdf: return map(uint(type === 0xde ? 2 : 4))
      default: throw new Error(`msgpack: type ${type}`)
    }
  }
  return read()
}
