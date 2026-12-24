/**
 * Paper (PDF) import: the same rules as the server (services/paper_import/pipeline.py, mapping.py),
 * which checks them again before anything is created.
 */

import { renderScene } from "../services/ai/svgScene/renderer.js"

import { EMPTY_DECISIONS, isSettled } from "./bookletImport.js"
import { placedDiagramIds } from "./questionText.js"

const OFFICIAL = new Set(["hsc", "nesa"])

/** Within one typing mistake (a swap, a wrong, missing or extra letter). */
function close(a, b) {
  if (a === b || !a) return false
  if (a.length === b.length) {
    const diff = [...a].map((c, i) => (c === b[i] ? -1 : i)).filter((i) => i >= 0)
    return diff.length === 1 || (diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]])
  }
  if (Math.abs(a.length - b.length) === 1) {
    const [short, long] = a.length < b.length ? [a, b] : [b, a]
    return [...long].some((_, i) => long.slice(0, i) + long.slice(i + 1) === short)
  }
  return false
}

/** "HSC 2025" -> {name: "HSC", year: 2025, official: true, hint: ""}. */
export function readSource(text) {
  const label = String(text || "").replace(/\s+/g, " ").trim()
  const match = label.match(/^(.*?)[\s,]*((?:19|20)\d{2})(?:\s+(?:trial|trials|hsc|exam|examination|paper))*$/i)
  const name = match ? match[1].replace(/^[\s\-–,]+|[\s\-–,]+$/g, "") : label
  const year = match ? Number(match[2]) : null
  const official = OFFICIAL.has(name.toLowerCase())
  let hint = ""
  if (!label) hint = ""
  else if (!official && close(name.toLowerCase(), "hsc")) hint = `Did you mean HSC? "${name}" will be treated as a school, not the official HSC paper.`
  else if (year === null) hint = "Add the year after the name, like \"HSC 2025\" or \"Abbotsleigh 2024\"."
  return { name: official ? "HSC" : name, year, official, label, hint }
}

export const PAPER_DECISIONS = { ...EMPTY_DECISIONS, svgs: {} }

export const isEssayRoute = (question) => question.route === "essay"

/** essay_bank | imported | blocked | needs_decision | ready: the question itself, without its answer. */
export function paperState(question, decisions = PAPER_DECISIONS, sent) {
  if (sent) return "imported"
  if (isEssayRoute(question)) return question.stem.text.trim() ? "ready" : "blocked"
  const open = (question.needs || []).filter((need) => need.kind !== "correct_option" && !isSettled(need, decisions))
  if (open.some((need) => need.kind === "blocked")) return "blocked"
  return open.length ? "needs_decision" : "ready"
}

/** Every visual of a question: [{where, visual}]. */
export function visualsOf(question) {
  return [
    ...question.stem.visuals.map((visual) => ({ where: "", visual })),
    ...question.parts.flatMap((part) => part.visuals.map((visual) => ({ where: part.label, visual }))),
    ...question.options.flatMap((option) => (option.visuals || []).map((visual) => ({ where: `option ${option.letter}`, visual }))),
  ]
}

/** Drawn from a scene (a diagram of the PDF, or a picture redrawn as a diagram) rather than shown as a picture. */
export const isDrawn = (visual) => Boolean(visual.scene)

export function drawScene(scene) {
  try {
    return renderScene(scene).svg
  } catch {
    return ""
  }
}

/** The decisions to send with a question: its diagrams drawn now, so they always match their scenes. */
export function withDrawings(question, decisions = PAPER_DECISIONS) {
  const svgs = Object.fromEntries(visualsOf(question).filter(({ visual }) => isDrawn(visual)).map(({ visual }) => [visual.id, drawScene(visual.scene)]))
  return { ...PAPER_DECISIONS, ...decisions, svgs }
}

export const pictureUrl = (batchId, visualId) => `/api/questions/papers/${batchId}/page?visual=${encodeURIComponent(visualId)}&zoom=2`
export const pageUrl = (batchId, page, role = "paper") => `/api/questions/papers/${batchId}/page?page=${page}&role=${role}&zoom=1.5`

/** "17–20" or "4" -> the highest mark in a guideline. */
export function topMark(guide) {
  return Math.max(0, ...(guide?.criteria || []).flatMap((band) => String(band.marks).match(/\d+/g) || []).map(Number))
}

export function hasGuide(guide) {
  return Boolean(guide && (guide.criteria?.length || guide.sample || guide.include?.length || guide.notes))
}

/** HSC essays first, by year (newest first); then every other source, grouped by year. */
export function groupEssays(essays) {
  const byYear = (items) => {
    const groups = new Map()
    for (const essay of items) {
      const key = essay.year || "No year"
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(essay)
    }
    return [...groups.entries()]
      .sort(([a], [b]) => (typeof b === "number" ? b : 0) - (typeof a === "number" ? a : 0))
      .map(([year, items]) => ({ year, essays: items.sort((x, y) => (x.number || 99) - (y.number || 99) || x.source_name.localeCompare(y.source_name)) }))
  }
  return { hsc: byYear(essays.filter((essay) => essay.official)), other: byYear(essays.filter((essay) => !essay.official)) }
}

/** A picture the teacher can compare against: cut from the PDF, or a screenshot they added. */
export const hasPicture = (visual) => Boolean(visual.upload || visual.page)

/** Where a diagram added by hand starts: two labelled axes to drag and build on. */
export const STARTER_SCENE = {
  width: 640,
  height: 440,
  description: "A graph to complete",
  points: { O: [80, 380], X: [580, 380], Y: [80, 50] },
  elements: [
    { type: "line", id: "x_axis", from: "O", to: "X", arrow: "end" },
    { type: "line", id: "y_axis", from: "O", to: "Y", arrow: "end" },
    { type: "text", at: "Y", text: "Price", anchor: "start", dx: 8 },
    { type: "text", at: "X", text: "Quantity", anchor: "end", dy: 24 },
  ],
}

const MAX_SIDE = 1800

/** A screenshot (file or pasted image) as a JPEG data URL no larger than it needs to be. */
export async function pictureData(file) {
  if (!file || !file.type?.startsWith("image/")) throw new Error("Choose a picture (PNG or JPEG).")
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) throw new Error("This picture could not be read.")
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext("2d")
  context.fillStyle = "#ffffff" // transparent screenshots stay readable as JPEG
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  return canvas.toDataURL("image/jpeg", 0.88)
}

const letterOf = (label) => String(label).split("(")[0]

/** "b(ii)" -> "(b)(ii)", "a" -> "(a)". */
export const partName = (label) => (label.includes("(") ? `(${letterOf(label)})${label.slice(label.indexOf("("))}` : `(${label})`)

/** As the server names a split question: "(b)" for b(i) and b(ii) together, "(b)(ii)" alone, "(b)–(c)" across letters. */
export function splitName(labels) {
  const letters = [...new Set(labels.map(letterOf))]
  if (labels.length === 1) return partName(labels[0])
  return letters.length === 1 ? `(${letters[0]})` : `(${letters[0]})–(${letters.at(-1)})`
}

/** Where a split starts a new question unless the teacher says otherwise: at each new letter, so (b)(i) and (b)(ii) stay together. */
export const defaultStarts = (parts) => parts.map((part, index) => index === 0 || letterOf(part.label) !== letterOf(parts[index - 1].label))

/**
 * The labels of a split question's parts, as the server gives them (questions/paper_split.py): the subparts of
 * one letter keep (i), (ii); several letters are lettered again from (a) and keep their subparts.
 */
export function splitLabels(labels) {
  if (labels.length === 1) return [""]
  const letters = [...new Set(labels.map(letterOf))]
  if (letters.length === 1) return labels.map((label) => label.slice(label.indexOf("(") + 1, -1))
  return labels.map((label) => "abcdefgh"[letters.indexOf(letterOf(label))] + label.slice(letterOf(label).length))
}

/** The questions a split makes: [{labels, marks, name, parts}], parts as the new question names them. */
export function splitGroups(parts, starts) {
  const groups = []
  parts.forEach((part, index) => {
    if (index === 0 || starts[index]) groups.push({ labels: [], marks: 0 })
    groups.at(-1).labels.push(part.label)
    groups.at(-1).marks += Number(part.marks) || 0
  })
  return groups.map((group) => ({ ...group, name: splitName(group.labels), parts: splitLabels(group.labels).filter(Boolean).map(partName) }))
}

/**
 * How a part sits under its letter: "a(ii)" -> {letter: "a", sub: "(ii)", first} with `first` when it is the
 * first of its letter (where the words of (a) are shown). A part without subparts has no sub.
 */
export function partPlace(parts, index) {
  const label = parts[index].label
  if (!label.includes("(")) return { letter: label, sub: "", first: true }
  const letter = letterOf(label)
  return { letter, sub: label.slice(label.indexOf("(")), first: index === 0 || letterOf(parts[index - 1].label) !== letter }
}

/**
 * The diagrams of a part that go with its lead (the words of (a) above (i)): those the lead places, and those
 * neither text places, as the server reads them (services/paper_import/mapping.py lead_visual_ids).
 */
export function leadVisualIds(part) {
  if (!String(part?.lead || "").trim()) return new Set()
  const inText = new Set(placedDiagramIds(part.text))
  return new Set((part.visuals || []).map((visual) => String(visual.id)).filter((id) => !inText.has(id)))
}

/**
 * An essay as the page shows it, in order, for editing: its question, extracts, source lines, tables and
 * diagrams. An essay typed in by hand has its question only in the text; every diagram has a place.
 */
export function essayPieces(question) {
  const blocks = question.blocks || []
  const typed = !blocks.some((block) => block.type === "text")
  const pieces = [...(typed && question.stem.text.trim() ? [{ type: "text", text: question.stem.text }] : []), ...blocks]
  const placed = new Set(pieces.filter((piece) => piece.type === "visual").map((piece) => piece.id))
  pieces.push(...question.stem.visuals.filter((visual) => !placed.has(visual.id)).map((visual) => ({ type: "visual", id: visual.id })))
  return pieces.length ? pieces.map(({ type, text, id }) => (type === "visual" ? { type, id } : { type, text })) : [{ type: "text", text: "" }]
}

/** Move the piece at `index` by `step` (-1 up, 1 down). */
export function movePiece(pieces, index, step) {
  const to = index + step
  if (to < 0 || to >= pieces.length) return pieces
  const next = [...pieces]
  ;[next[index], next[to]] = [next[to], next[index]]
  return next
}
