// render_submission.js — v3
//
// Commit-only renderer. All active stroke rendering has moved to
// HandwritingCanvas (inkCanvas append model). This module handles:
//   • Drawing finished strokes (perfect-freehand quality)
//   • Eraser highlights
//
// perfect-freehand is called at most once per stroke (outline and Path2D are
// cached in WeakMaps keyed by the stroke). Undo/redo never recomputes old strokes.

import { getStroke } from "perfect-freehand"

// ─────────────────────────────────────────────────────────────────────────────
// Paper and ink follow the theme (globals.css): dark ruled paper with warm ink,
// or light ruled paper with navy pen ink. Strokes keep their saved colour; the
// pen is simply drawn in the theme's ink.
// ─────────────────────────────────────────────────────────────────────────────
const DARK_PAPER = { paper: "#1A1712", rule: "rgba(236,232,223,0.075)", margin: "rgba(141,154,196,0.13)", ink: "#e8d6c4", hint: "#f6c8aa" }

export function paperColours() {
  if (typeof window === "undefined") return DARK_PAPER
  const css = getComputedStyle(document.documentElement)
  const read = (name, fallback) => css.getPropertyValue(name).trim() || fallback
  return {
    paper: read("--paper", DARK_PAPER.paper),
    rule: read("--paper-rule", DARK_PAPER.rule),
    margin: read("--paper-margin", DARK_PAPER.margin),
    ink: read("--ink", DARK_PAPER.ink),
    hint: read("--ink-hint", DARK_PAPER.hint),
  }
}

/** Ruled paper: a faint line every 34 units and a margin line, as in an exercise book. */
export function drawPaper(ctx, width, height, colours = paperColours()) {
  ctx.save()
  ctx.fillStyle = colours.paper
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = colours.rule
  ctx.lineWidth = 1
  for (let y = 86; y < height - 46; y += 34) {
    ctx.beginPath()
    ctx.moveTo(58, y)
    ctx.lineTo(width - 58, y)
    ctx.stroke()
  }
  ctx.strokeStyle = colours.margin
  ctx.beginPath()
  ctx.moveTo(58, 52)
  ctx.lineTo(58, height - 52)
  ctx.stroke()
  ctx.restore()
}

// ─────────────────────────────────────────────────────────────────────────────
// SVG path builder
// ─────────────────────────────────────────────────────────────────────────────
function getSvgPathFromStroke(points) {
  if (!points.length) return ""
  const d = points.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length]
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2)
      return acc
    },
    ["M", ...points[0], "Q"]
  )
  d.push("Z")
  return d.join(" ")
}

// ─────────────────────────────────────────────────────────────────────────────
// Stroke options — high quality, used only at commit time
// ─────────────────────────────────────────────────────────────────────────────
// cutStart / cutEnd mark ends made by the pixel eraser: those ends are drawn
// blunt instead of tapered, so a cut line looks cut rather than re-written.
const THINNING = 0.618

function getStrokeOptions(width, { cutStart = false, cutEnd = false } = {}) {
  return {
    size: width,
    thinning: THINNING,
    smoothing: 0.72,
    streamline: 0.62,
    taperStart: cutStart ? 0 : 12,
    taperEnd: cutEnd ? 0 : 18,
    capStart: true,
    capEnd: true,
    simulatePressure: false,
    // The stroke ends exactly where the pen lifted. The live ink uses the same
    // options, so a stroke looks the same while writing and after lifting.
    last: true,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Outline / Path2D caches — built once per stroke object, keyed by identity.
// A WeakMap (instead of a field on the stroke) means copies made with
// {...stroke} never inherit a stale outline, and saved data stays clean.
// ─────────────────────────────────────────────────────────────────────────────
const outlineCache = new WeakMap()
const pathCache = new WeakMap()
const highlightCache = new WeakMap()

function buildOutline(stroke) {
  const pts = stroke.points.map((p) => [p.x, p.y, p.pressure ?? 0.5])
  return getStroke(pts, getStrokeOptions(stroke.width, stroke))
}

function getOrBuildOutline(stroke) {
  let outline = outlineCache.get(stroke)
  if (!outline) {
    outline = buildOutline(stroke)
    outlineCache.set(stroke, outline)
  }
  return outline
}

/** Uncached path, for a stroke that is still being written. */
export function buildStrokePath(stroke) {
  if (!stroke?.points?.length) return null
  const outline = buildOutline(stroke)
  return outline?.length ? new Path2D(getSvgPathFromStroke(outline)) : null
}

/** Width of the drawn line at a pressure (matches perfect-freehand's radius). */
export function inkWidthAt(width, pressure = 0.5) {
  return width * (1 - 2 * THINNING * (0.5 - (pressure ?? 0.5)))
}

export function getStrokePath(stroke) {
  let path = pathCache.get(stroke)
  if (!path) {
    const outline = getOrBuildOutline(stroke)
    if (!outline?.length) return null
    path = new Path2D(getSvgPathFromStroke(outline))
    pathCache.set(stroke, path)
  }
  return path
}

// ─────────────────────────────────────────────────────────────────────────────
// Draw a single committed stroke
// ─────────────────────────────────────────────────────────────────────────────
export function drawStroke(ctx, stroke, { clean = false, ink = null } = {}) {
  if (!stroke?.points?.length) return
  const path = getStrokePath(stroke)
  if (!path) return

  ctx.save()
  ctx.globalCompositeOperation =
    stroke.tool === "pixel-eraser" ? "destination-out" : "source-over"
  ctx.fillStyle = clean ? "#050505" : ink || stroke.color || "#e8d8c7"
  ctx.fill(path)
  ctx.restore()
}

// ─────────────────────────────────────────────────────────────────────────────
// Stroke eraser highlight — amber ring, no fill blob
// ─────────────────────────────────────────────────────────────────────────────
function getHighlightPaths(stroke) {
  let paths = highlightCache.get(stroke)
  if (paths) return paths
  const pts = stroke.points.map((p) => [p.x, p.y, p.pressure ?? 0.5])
  const makePath = (extra) => {
    const outline = getStroke(pts, {
      ...getStrokeOptions(stroke.width + extra),
      thinning: 0,
      taperStart: 0,
      taperEnd: 0,
    })
    return outline?.length ? new Path2D(getSvgPathFromStroke(outline)) : null
  }
  paths = { outer: makePath(7), inner: makePath(1), border: makePath(3) }
  highlightCache.set(stroke, paths)
  return paths
}

export function drawEraserHighlight(ctx, stroke, hint = "#f6c8aa") {
  if (!stroke?.points?.length) return
  const { outer, inner, border } = getHighlightPaths(stroke)
  if (!outer) return

  ctx.save()
  ctx.globalAlpha = 0.15
  ctx.fillStyle = hint
  ctx.fill(outer)
  ctx.globalCompositeOperation = "destination-out"
  ctx.globalAlpha = 1
  if (inner) ctx.fill(inner)
  ctx.globalCompositeOperation = "source-over"
  ctx.globalAlpha = 0.75
  ctx.fillStyle = hint
  if (border) {
    ctx.fill(border)
    ctx.globalCompositeOperation = "destination-out"
    ctx.globalAlpha = 1
    if (inner) ctx.fill(inner)
  }
  ctx.restore()
}

// ─────────────────────────────────────────────────────────────────────────────
// Draw all strokes for a page
// ─────────────────────────────────────────────────────────────────────────────
export function drawPageStrokes(ctx, strokes, { clean = false, ink = null } = {}) {
  ;(strokes || []).forEach((stroke) => drawStroke(ctx, stroke, { clean, ink }))
}

// ─────────────────────────────────────────────────────────────────────────────
// Kept for API compatibility — active stroke now uses inkCanvas append model
// ─────────────────────────────────────────────────────────────────────────────
export function drawActiveStroke() {
  // Intentionally empty.
  // Active strokes are rendered in HandwritingCanvas via append-only inkCanvas.
}

// Alias for internal callers
export { drawStroke as blitStrokeToContext }
