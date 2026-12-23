// ─────────────────────────────────────────────────────────────────────────────
// Colour maths: a colour drawn for the dark page, redrawn for the light one. It keeps its hue and
// its contrast against the page (so white ink becomes charcoal, light blue becomes ACE blue);
// yellows become amber instead of olive.
// ─────────────────────────────────────────────────────────────────────────────
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const delin = (x) => {
  const v = Math.min(1, Math.max(0, x))
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055
}
const luminance = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function toOklch([r, g, b]) {
  const [R, G, B] = [lin(r), lin(g), lin(b)]
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [L, Math.hypot(A, Bb), Math.atan2(Bb, A)]
}

function fromOklchLinear(L, C, H) {
  const A = C * Math.cos(H)
  const B = C * Math.sin(H)
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

// The closest colour inside sRGB: the same lightness and hue with less chroma.
function fromOklch(L, C, H) {
  let c = C
  let lin3 = fromOklchLinear(L, c, H)
  while (c > 0 && lin3.some((v) => v < -0.0005 || v > 1.0005)) {
    c -= 0.002
    lin3 = fromOklchLinear(L, c, H)
  }
  return lin3.map(delin)
}

const DARK_BG = [0x16 / 255, 0x15 / 255, 0x11 / 255] // --diagram-bg, dark
const LIGHT_BG = [1, 1, 1] // --diagram-bg, light

// The ACE colours have fixed partners, so graphs match the rest of the light theme exactly.
const FIXED = { "8d9ac4": "#304b9c", feca36: "#d99a06", ffffff: "#1f1d19", "000000": "#1f1d19" }

function parse(value) {
  const v = value.trim().toLowerCase()
  if (v === "white") return [1, 1, 1]
  if (v === "black") return [0, 0, 0]
  let m = v.match(/^#([0-9a-f]{3})$/)
  if (m) return [...m[1]].map((h) => parseInt(h + h, 16) / 255)
  m = v.match(/^#([0-9a-f]{6})$/)
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255)
  m = v.match(/^rgb\(\s*([\d.]+)(%?)\s*,\s*([\d.]+)(%?)\s*,\s*([\d.]+)(%?)\s*\)$/)
  if (m) return [1, 3, 5].map((i) => Math.min(1, Number(m[i]) / (m[i + 1] ? 100 : 255)))
  return null
}

const hex = (rgb) => `#${rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("")}`

/** One colour from a dark-page drawing, for the light page. Unknown formats come back unchanged. */
export function lightColour(value) {
  const rgb = parse(value)
  if (!rgb) return value
  const key = hex(rgb).slice(1)
  if (FIXED[key]) return FIXED[key]
  const [L, C, H] = toOklch(rgb)
  const deg = ((H * 180) / Math.PI + 360) % 360
  if (C > 0.08 && deg >= 70 && deg <= 112) {
    // Yellow on white disappears and darkened yellow turns olive: amber keeps it a highlight.
    return hex(fromOklch(Math.min(0.8, Math.max(0.6, L - 0.12)), Math.max(C, 0.12), H - (12 * Math.PI) / 180))
  }
  let target = contrast(rgb, DARK_BG)
  const chromatic = C > 0.03
  if (chromatic && target > 4.5) target = 4.5 + (target - 4.5) * 0.45
  if (!chromatic) target = Math.min(target, 16.5)
  const blue = deg >= 240 && deg <= 300
  const chroma = chromatic ? Math.min(C * (blue ? 2 : 1.6), blue ? 0.135 : 0.12) : C
  let lo = 0
  let hi = 1
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2
    if (contrast(fromOklch(mid, chroma, H), LIGHT_BG) > target) lo = mid
    else hi = mid
  }
  return hex(fromOklch(lo, chroma, H))
}

const PAINT = /((?:stop-color|flood-color|lighting-color|fill|stroke|color)\s*[:=]\s*["']?\s*)(#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgb\([^)]*\)|white\b|black\b)/g

/**
 * An SVG drawn for the dark page, redrawn for the light one. Compiled TikZ (white ink, ACE blue and
 * yellow) has every paint converted. SVGs that already follow the theme (var(--diagram-…)) only have
 * their chosen colours converted: their white and black are shading and highlights, and stay.
 */
export function lightSvg(svg) {
  const source = String(svg || "")
  const themed = source.includes("var(--diagram-")
  return source.replace(PAINT, (all, before, colour) => {
    if (themed) {
      const rgb = parse(colour)
      if (!rgb || toOklch(rgb)[1] <= 0.03) return all
    }
    return before + lightColour(colour)
  })
}

const cache = new Map()

/** The SVG for the theme showing: unchanged in dark mode, converted (and remembered) in light. */
/**
 * An SVG with only a viewBox has no size of its own, so in a small flex box (an essay card) it can shrink to
 * nothing. Its viewBox gives it one, as the scene renderer's own drawings have. SVGs imported before
 * services/svg_import.py kept a size need this.
 */
export function sizedSvg(svg) {
  const open = String(svg || "").match(/^\s*<svg\b[^>]*>/)
  if (!open || /\swidth\s*=/.test(open[0])) return svg
  const box = open[0].match(/viewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)\s*["']/i)
  if (!box) return svg
  return svg.replace(open[0], open[0].replace(/^(\s*<svg\b)/, `$1 width="${box[1]}" height="${box[2]}"`))
}

export function themedSvg(svg, dark) {
  svg = sizedSvg(svg)
  if (dark || !svg) return svg
  let out = cache.get(svg)
  if (out === undefined) {
    out = lightSvg(svg)
    if (cache.size > 200) cache.clear()
    cache.set(svg, out)
  }
  return out
}
