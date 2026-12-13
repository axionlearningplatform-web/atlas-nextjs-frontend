// The marking result (schema 2; older saved ones have no schema) turned into what the results screen shows. Plain functions, no React.

export const isMarkedAnswer = (result) => result?.schema === 2 && Boolean(result.marks)
export const isRefusal = (result) => result?.schema === 2 && !result.marks

export const KINDS = {
  gap: { label: "Knowledge gap", tone: "gap" },
  slip: { label: "Slip", tone: "slip" },
  style: { label: "Tip", tone: "tip" },
  strength: { label: "Well done", tone: "good" },
}

/** 2 -> "2", 1.5 -> "1.5". */
export const formatMarks = (value) => String(Math.round(Number(value || 0) * 100) / 100)

/** "$x$ is 2" -> [{t:"math"},{t:"text"}]. An odd dollar sign means half-typed maths: shown as plain words. */
export function splitMaths(raw) {
  const text = String(raw || "")
  const pieces = text.split(/(?<!\\)\$/)
  if (pieces.length % 2 === 0) return [{ t: "text", v: text }]
  return pieces.map((v, i) => ({ t: i % 2 ? "math" : "text", v: i % 2 ? v.trim() : v.replace(/\\\$/g, "$") })).filter((piece) => piece.v)
}

/** Titles are cut to a length, sometimes in the middle of maths: then the dollar signs go. */
export function noteTitle(label) {
  const pieces = splitMaths(label)
  return pieces.length === 1 && pieces[0].t === "text" ? [{ t: "text", v: pieces[0].v.replace(/\$/g, "") }] : pieces
}

/** Mistakes and tips are numbered 1, 2, 3 in order of importance; the same number stands on the page. */
export function numberedNotes(result) {
  let count = 0
  return (result?.annotations || []).map((note) => ({ ...note, number: note.kind === "strength" ? null : ++count }))
}

const HIDDEN_KINDS = new Set(["scribble", "printed"])

/** Gives every line its colour and the number of the note about it. */
function looks(result) {
  const notes = numberedNotes(result)
  const credited = new Set((result?.criteria || []).filter((c) => c.awarded > 0).flatMap((c) => c.evidence))
  return (id) => {
    const state = result.lines?.[id] || "idle"
    const note = notes.find((n) => n.number && n.lines.includes(id))
    const mistake = note && note.kind !== "style"
    // A line with a mistake on it always stands out, even when the marking only named it in the note.
    const tone = state === "wrong" ? "wrong" : state === "carried" || mistake ? "carried" : credited.has(id) ? "earned" : "plain"
    return { tone, number: note?.number || null, kind: note?.kind || "" }
  }
}

/** Every line of the student's handwriting with its place on the page. */
export function regions(result) {
  const look = looks(result)
  return (result?.blocks || [])
    .filter((block) => Array.isArray(block.box) && !HIDDEN_KINDS.has(block.kind))
    .map((block) => ({ id: block.id, page: block.page, box: block.box, ...look(block.id) }))
}

/** A typed answer as the student laid it out: rows of sentences. gap: they left an empty line before this row. */
export function typedRows(result) {
  const look = looks(result)
  const source = String(result?.response_text || "")
  const rows = []
  let end = 0
  for (const block of result?.blocks || []) {
    const breaks = (source.slice(end, block.start).match(/\n/g) || []).length
    if (!rows.length || breaks) rows.push({ gap: rows.length > 0 && breaks > 1, lines: [] })
    rows.at(-1).lines.push({ id: block.id, text: block.text, ...look(block.id) })
    end = block.end
  }
  return rows
}

/** Criteria in their parts, each with the notes that belong to it, and the notes that belong to none. */
export function criteriaGroups(result, question) {
  const notes = numberedNotes(result)
  const groups = (result?.parts || []).map((part, index) => {
    const source = question?.parts?.length ? question.parts[index] : question
    const written = (source?.marking_criteria || []).filter((row) => String(row?.text || "").trim())
    return {
      ...part,
      criteria: (result.criteria || []).filter((c) => c.part === part.key).map((c, i) => ({
        ...c,
        visual: c.given ? written[i]?.visual || null : null,
        notes: notes.filter((n) => n.criterion === c.id),
      })),
    }
  })
  const known = new Set((result?.criteria || []).map((c) => c.id))
  return { groups, loose: notes.filter((n) => !known.has(n.criterion)) }
}

/** What a tap on a line should open: the note about it first, otherwise the criterion it earned. */
export function targetOfLine(result, lineId) {
  const note = numberedNotes(result).filter((n) => n.lines.includes(lineId)).sort((a, b) => (a.number || 99) - (b.number || 99))[0]
  if (note) return { type: "note", id: note.id, criterion: note.criterion, lines: note.lines }
  const criterion = (result?.criteria || []).find((c) => c.evidence.includes(lineId))
  if (criterion) return { type: "criterion", id: criterion.id, criterion: criterion.id, lines: criterion.evidence }
  return { type: "line", id: lineId, criterion: "", lines: [lineId] }
}

const list = (numbers) => (numbers.length < 2 ? String(numbers[0] ?? "") : `${numbers.slice(0, -1).join(", ")} and ${numbers.at(-1)}`)
const pagesWord = (numbers, one, many) => `Page${numbers.length > 1 ? "s" : ""} ${list(numbers)} ${numbers.length > 1 ? many : one}`

/** Pages that were not marked, said plainly. Empty pages only matter for uploads. */
export function pageNotices(result) {
  const { empty = [], repeated = [], unread = [] } = result?.pages || {}
  const found = []
  if (unread.length) found.push(`${pagesWord(unread, "was", "were")} not marked: one answer can have 8 pages of working.`)
  if (repeated.length) found.push(`${pagesWord(repeated, "is a copy", "are copies")} of an earlier page, so ${repeated.length > 1 ? "they were" : "it was"} skipped.`)
  if (empty.length && result.mode === "photo") found.push(`${pagesWord(empty, "was", "were")} empty and skipped.`)
  return found
}

/** How far down a canvas page the writing goes (0 to 1), so a mostly empty page is not shown in full. */
export function usedHeight(strokes, pageHeight) {
  let lowest = 0
  for (const stroke of strokes || []) {
    if (stroke.tool && stroke.tool !== "pen") continue
    for (const point of stroke.points || []) if (point.y > lowest) lowest = point.y
  }
  return Math.min(1, Math.max(0.3, (lowest + 48) / pageHeight))
}

/** The line closest to a tap, if it is within a finger's width. box: [x, y, w, h] as shares of the page. */
export function nearestLine(lines, point, size, reach = 24) {
  let best = null
  for (const { id, box: [x, y, w, h] } of lines) {
    const dx = Math.max(x * size.width - point.x, 0, point.x - (x + w) * size.width)
    const dy = Math.max(y * size.height - point.y, 0, point.y - (y + h) * size.height)
    const distance = Math.hypot(dx, dy)
    if (distance <= reach && (!best || distance < best.distance)) best = { id, distance }
  }
  return best?.id || null
}

/** Zoom that keeps the point under the fingers still. Returns the new scroll offsets. */
export function zoomAround(scroll, focus, from, to) {
  const ratio = to / from
  return { left: (scroll.left + focus.x) * ratio - focus.x, top: (scroll.top + focus.y) * ratio - focus.y }
}

/** What is saved with a favourite: everything except the photos. Whole marks, as the old columns expect. */
export function forStorage(result) {
  if (result?.schema !== 2) return { result, awarded: result?.marks_awarded ?? null, possible: result?.marks_possible ?? null }
  const kept = { ...result }
  delete kept.images
  delete kept.cost
  return { result: kept, awarded: Math.floor(result.marks_awarded), possible: Math.ceil(result.marks_possible) }
}
