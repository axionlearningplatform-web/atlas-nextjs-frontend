"use client"

import { memo, useContext, useRef, useState } from "react"
import Link from "next/link"
import { ArrowDown, ArrowUp, BookOpen, Check, ChevronDown, Code2, Combine, ImagePlus, Pencil, Plus, Scissors, Send, Shapes, X } from "lucide-react"

import { MarkdownMath } from "@/components/MarkdownMath"
import { McqTable, PlacedText } from "@/components/QuestionContent"
import { ScrapeSubject, SolutionPanel } from "@/components/bookletImport/SolutionPanel"
import { Guidelines } from "@/components/paperImport/Guidelines"
import { PaperVisual } from "@/components/paperImport/PaperVisual"
import { answerLabel, isSettled, plural } from "@/lib/bookletImport"
import { defaultStarts, drawScene, essayPieces, hasGuide, isDrawn, isEssayRoute, leadVisualIds, movePiece, PAPER_DECISIONS, partName, partPlace, pictureData, pictureUrl, splitGroups, STARTER_SCENE } from "@/lib/paperImport"
import { themedSvg, useDarkTheme } from "@/lib/theme"
import { optionTextFromCells, placeDiagramInText, placedDiagramIds, unplaceDiagram, unplacedVisuals, withoutDiagramLines } from "@/lib/questionText"
import { cn } from "@/lib/utils"

const STATE = {
  needs_decision: ["Needs a decision", "text-ax-cream"],
  blocked: ["Fix before sending", "text-ax-bad-soft"],
  imported: ["Sent", "text-ax-muted"],
}
const ANSWER_TONE = { missing: "text-ax-text-2", running: "text-ax-peri-soft", ready: "text-ax-good-soft/80", needs_review: "text-ax-cream", mismatch: "text-ax-cream", outdated: "text-ax-cream", failed: "text-ax-bad-soft" }
const LINK = "min-h-8 text-[12.5px] text-ax-peri-soft underline-offset-4 hover:underline disabled:opacity-40"
const FIELD = "w-full rounded-[6px] border border-ax-line/70 bg-ax-tint/[0.035] px-3 py-2 text-[14px] leading-relaxed text-ax-text outline-none focus:border-ax-peri-2/40"

function Text({ value, className = "text-[15px]" }) {
  return value ? <MarkdownMath className={cn("leading-[1.7] text-ax-text-a", className)}>{value}</MarkdownMath> : null
}

function OfficialGuide({ guide, title = "Marking guidelines from the paper" }) {
  if (!hasGuide(guide)) return null
  return (
    <details className="group/guide mt-2 rounded-[8px] border border-ax-line/55 bg-ax-page px-3 py-2">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-[12.5px] text-ax-text-2 hover:text-ax-text [&::-webkit-details-marker]:hidden">
        <BookOpen className="size-3.5" />{title}
        <ChevronDown className="ml-auto size-3.5 transition-transform group-open/guide:rotate-180" />
      </summary>
      <div className="pt-3"><Guidelines compact guide={guide} /></div>
    </details>
  )
}

/** Everything typed in one go: question text, parts and options. Marks and the answer change in place. */
const PART_LABELS = "abcdefgh"

const ROMANS = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"]

/** The label after the last part: a, b, c ..., or i, ii, iii ... in a question split off as (a). */
function nextLabel(parts) {
  if (parts.length && parts.every((part) => ROMANS.includes(part.label))) return ROMANS.find((roman) => !parts.some((part) => part.label === roman)) || ""
  const used = new Set(parts.map((part) => part.label.split("(")[0]))
  return [...PART_LABELS].find((letter) => !used.has(letter)) || ""
}

/** "q5-d2" -> "Diagram 2", as the diagram is named when the question is sent. */
const diagramName = (visual) => `Diagram ${String(visual.id).split("-d").pop()}`

/** Buttons that put a diagram's line where the cursor is in the text above, or take it out again. */
function Placement({ text, visuals, cursor, onChange, after = "after the text" }) {
  if (!visuals?.length) return null
  const placed = new Set(placedDiagramIds(text))
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {visuals.map((visual) => (placed.has(visual.id) ? (
        <button className={LINK} key={visual.id} type="button" onClick={() => onChange(unplaceDiagram(text, visual.id))}>Show {diagramName(visual)} {after}</button>
      ) : (
        <button className={LINK} key={visual.id} type="button" onClick={() => onChange(placeDiagramInText(text, visual.id, cursor))}>Put {diagramName(visual)} at the cursor</button>
      )))}
    </div>
  )
}

function Editor({ question, essay, busy, onSave, onCancel }) {
  const [text, setText] = useState(question.stem.text)
  const [parts, setParts] = useState(question.parts.map((part) => ({ label: part.label, lead: part.lead || "", text: part.text, marks: part.marks ?? "", visuals: part.visuals || [] })))
  const [removed, setRemoved] = useState([])
  const [columns, setColumns] = useState(question.columns?.length >= 2 ? question.columns : [])
  const [options, setOptions] = useState(question.options.map((option) => ({ letter: option.letter, text: option.text, cells: option.cells || [] })))
  const [cursors, setCursors] = useState({})
  const track = (key) => (event) => setCursors((current) => ({ ...current, [key]: event.target.selectionStart }))
  const table = columns.length >= 2
  const [stimulus, setStimulus] = useState((question.blocks || []).find((block) => block.added)?.text || "")
  const canHaveParts = question.type !== "mcq" && !essay
  const hasParts = parts.length > 0 || removed.length > 0
  const label = nextLabel(parts)

  function setTable(on) {
    if (on) {
      setColumns(["", ""])
      setOptions(options.map((option) => ({ ...option, cells: [option.text, ""] })))
    } else {
      setOptions(options.map((option) => ({ ...option, text: optionTextFromCells(columns, option.cells) })))
      setColumns([])
    }
  }

  function save() {
    const changes = { text }
    if (hasParts) {
      changes.parts = [
        ...removed.map((partLabel) => ({ label: partLabel, remove: true })),
        ...parts.map(({ isNew, visuals, ...part }) => ({ ...part, ...(isNew ? { add: true } : {}), marks: part.marks === "" ? null : Number(part.marks) })),
      ]
    }
    if (question.type === "mcq") {
      changes.columns = columns
      changes.options = options.map((option) => (table ? { letter: option.letter, cells: columns.map((_, i) => option.cells?.[i] || "") } : { letter: option.letter, text: option.text }))
    }
    if (essay) changes.stimulus = stimulus
    onSave(changes)
  }

  /** A diagram has one place: putting it in the words of (a) takes it out of the part's own text, and back. */
  function setPartText(index, key, value) {
    const other = key === "lead" ? "text" : "lead"
    setParts(parts.map((p, i) => (i === index ? { ...p, [key]: value, [other]: placedDiagramIds(value).reduce((rest, id) => (placedDiagramIds(rest).includes(id) ? unplaceDiagram(rest, id) : rest), p[other]) } : p)))
  }

  function removePart(index) {
    const part = parts[index]
    if (!part.isNew) setRemoved([...removed, part.label])
    setParts(parts.filter((_, i) => i !== index))
  }

  return (
    <div className="grid gap-4">
      <label className="grid gap-1.5">
        <span className="text-[12.5px] text-ax-text-2">{parts.length ? "Stimulus and question text" : "Question"}</span>
        <textarea className={cn(FIELD, "min-h-[140px]")} value={text} onChange={(event) => setText(event.target.value)} onClick={track("stem")} onKeyUp={track("stem")} onSelect={track("stem")} />
        <span className="text-[11.5px] text-ax-muted">
          LaTeX. Money is written \$, tables as \begin{"{tabular}"}. A line [[diagram:…]] shows that diagram there; diagrams without one show after the text.
        </span>
      </label>
      {!essay && <Placement cursor={cursors.stem} text={text} visuals={question.stem.visuals} onChange={setText} />}
      {parts.map((part, index) => {
        const place = partPlace(parts, index)
        // The words of (a) above (i) and (ii), with (a)'s diagram: stored on (i), edited as (a).
        const lead = (place.sub && place.first) || part.lead
        return (
        <div className="grid gap-1.5" key={part.label}>
          {lead && (
            <>
              <span className="text-[12.5px] text-ax-text-2">Part ({place.letter}), above {place.sub || `(${part.label})`}{place.sub ? " and the parts after it" : ""}</span>
              <textarea className={cn(FIELD, "min-h-[70px]")} placeholder="The words of the part before its first question, if any" value={part.lead} onChange={(event) => setPartText(index, "lead", event.target.value)} onClick={track(`${part.label}-lead`)} onKeyUp={track(`${part.label}-lead`)} onSelect={track(`${part.label}-lead`)} />
              <Placement after={`after the words of (${place.letter})`} cursor={cursors[`${part.label}-lead`]} text={part.lead} visuals={part.visuals} onChange={(value) => setPartText(index, "lead", value)} />
            </>
          )}
          <div className="flex items-center gap-3">
            <span className="text-[12.5px] text-ax-text-2">Part {partName(part.label)}</span>
            <label className="ml-auto flex items-center gap-2 text-[12px] text-ax-muted">
              <input className={cn(FIELD, "h-8 w-16 py-0 text-center")} inputMode="numeric" min="1" type="number" value={part.marks} onChange={(event) => setParts(parts.map((p, i) => (i === index ? { ...p, marks: event.target.value } : p)))} />
              marks
            </label>
            <button aria-label={`Remove part (${part.label})`} className="flex size-8 items-center justify-center rounded-[6px] text-ax-muted hover:text-ax-bad-soft" type="button" onClick={() => removePart(index)}><X className="size-4" /></button>
          </div>
          <textarea className={cn(FIELD, "min-h-[70px]")} value={part.text} onChange={(event) => setPartText(index, "text", event.target.value)} onClick={track(part.label)} onKeyUp={track(part.label)} onSelect={track(part.label)} />
          <Placement after={part.lead.trim() ? `under the words of (${place.letter})` : "after the text"} cursor={cursors[part.label]} text={part.text} visuals={part.visuals} onChange={(value) => setPartText(index, "text", value)} />
        </div>
        )
      })}
      {canHaveParts && label && (
        <button className={cn(LINK, "inline-flex w-fit items-center gap-1")} type="button" onClick={() => setParts([...parts, { label, lead: "", text: "", marks: "", isNew: true }])}>
          <Plus className="size-3.5" />Add part ({label})
        </button>
      )}
      {essay && (
        <label className="grid gap-1.5">
          <span className="text-[12.5px] text-ax-text-2">Stimulus text (optional)</span>
          <textarea className={cn(FIELD, "min-h-[100px]")} placeholder="An extract or data the essay refers to. Pictures and graphs: add a screenshot instead." value={stimulus} onChange={(event) => setStimulus(event.target.value)} />
        </label>
      )}
      {options.length > 0 && (
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="text-[12.5px] text-ax-text-2">Options</span>
            <label className="inline-flex items-center gap-2 text-[12.5px] text-ax-muted">
              <input checked={table} className="size-3.5 accent-ax-peri" type="checkbox" onChange={(event) => setTable(event.target.checked)} />
              Rows of a table
            </label>
            {table && columns.length < 6 && <button className={LINK} type="button" onClick={() => setColumns([...columns, ""])}>Add a column</button>}
            {table && columns.length > 2 && <button className={LINK} type="button" onClick={() => setColumns(columns.slice(0, -1))}>Remove the last column</button>}
          </div>
          {table && (
            <div className="grid items-center gap-2" style={{ gridTemplateColumns: `1.25rem repeat(${columns.length}, minmax(0, 1fr))` }}>
              <span />
              {columns.map((heading, i) => (
                <input aria-label={`Heading of column ${i + 1}`} className={cn(FIELD, "h-9 py-0 font-semibold")} key={i} placeholder={`Heading ${i + 1}`} value={heading} onChange={(event) => setColumns(columns.map((h, j) => (j === i ? event.target.value : h)))} />
              ))}
              {options.map((option, index) => (
                <div className="contents" key={option.letter}>
                  <span className="text-[14px] font-semibold text-ax-text-d">{option.letter}</span>
                  {columns.map((_, i) => (
                    <input aria-label={`Option ${option.letter}, column ${i + 1}`} className={cn(FIELD, "h-10 py-0")} key={i} value={option.cells?.[i] || ""} onChange={(event) => setOptions(options.map((o, j) => (j === index ? { ...o, cells: columns.map((__, k) => (k === i ? event.target.value : o.cells?.[k] || "")) } : o)))} />
                  ))}
                </div>
              ))}
            </div>
          )}
          {!table && options.map((option, index) => (
            <label className="flex items-center gap-3" key={option.letter}>
              <span className="w-5 text-[14px] font-semibold text-ax-text-d">{option.letter}</span>
              <input className={cn(FIELD, "h-10 py-0")} value={option.text} onChange={(event) => setOptions(options.map((o, i) => (i === index ? { ...o, text: event.target.value } : o)))} />
            </label>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <button className="h-10 rounded-[6px] bg-ax-text px-4 text-[13px] font-semibold text-ax-on-strong disabled:opacity-50" disabled={busy} type="button" onClick={save}>{busy ? "Saving" : "Save"}</button>
        <button className="h-10 rounded-[6px] border border-ax-line-3/70 px-4 text-[13px] text-ax-text-2" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}

const PIECE_KINDS = [["text", "Question or text"], ["quote", "Extract (boxed)"], ["source", "Source line"], ["table", "Table (LaTeX)"]]

/** A small picture of a diagram, to see which one a piece is. */
function PieceThumbnail({ batchId, visual }) {
  const dark = useDarkTheme()
  const svg = visual.kind === "svg" ? visual.svg : isDrawn(visual) ? drawScene(visual.scene) : ""
  const src = svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(themedSvg(svg, dark))}` : pictureUrl(batchId, visual.id)
  // eslint-disable-next-line @next/next/no-img-element -- our own drawing, or a crop served by our API
  return <img alt={visual.alt || "Diagram"} className={cn("max-h-32 max-w-[280px] rounded-[4px] object-contain", !svg && "bg-white")} src={src} />
}

/**
 * An essay edited as the page shows it: its question and the stimulus around it, piece by piece, in order.
 * Diagrams move like any piece (so a source line can sit under its graph); they are removed with their own button.
 */
let pieceKeys = 0
const keyed = (piece) => ({ ...piece, key: (pieceKeys += 1) })

function EssayEditor({ question, batchId, busy, onSave, onCancel }) {
  const [pieces, setPieces] = useState(() => essayPieces(question).map(keyed))
  const visuals = new Map(question.stem.visuals.map((visual) => [visual.id, visual]))
  const update = (index, change) => setPieces(pieces.map((piece, i) => (i === index ? { ...piece, ...change } : piece)))
  const addBelow = (index, type) => setPieces([...pieces.slice(0, index + 1), keyed({ type, text: "" }), ...pieces.slice(index + 1)])
  const tool = "flex size-8 items-center justify-center rounded-[6px] text-ax-muted hover:text-ax-text disabled:opacity-30"

  return (
    <div className="grid gap-3">
      <p className="text-[12.5px] text-ax-text-2">The essay as it will be shown, piece by piece. Move pieces up or down; a source line goes under what it names.</p>
      {pieces.map((piece, index) => {
        const visual = piece.type === "visual" ? visuals.get(piece.id) : null
        return (
          <div className="grid gap-2 rounded-[8px] border border-ax-line/55 bg-ax-page px-3 py-2.5" key={piece.key}>
            <div className="flex items-center gap-2">
              {visual ? (
                <span className="text-[12.5px] font-semibold text-ax-text-2">{diagramName(visual)}{visual.kind === "svg" ? " (SVG)" : visual.kind === "image" && !isDrawn(visual) ? " (picture)" : ""}</span>
              ) : (
                <select aria-label="Kind of piece" className="h-8 rounded-[6px] border border-ax-line/70 bg-ax-page px-2 text-[12.5px] text-ax-text" value={piece.type} onChange={(event) => update(index, { type: event.target.value })}>
                  {PIECE_KINDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
              <span className="ml-auto flex items-center">
                <button aria-label="Move up" className={tool} disabled={index === 0} type="button" onClick={() => setPieces(movePiece(pieces, index, -1))}><ArrowUp className="size-4" /></button>
                <button aria-label="Move down" className={tool} disabled={index === pieces.length - 1} type="button" onClick={() => setPieces(movePiece(pieces, index, 1))}><ArrowDown className="size-4" /></button>
                {!visual && <button aria-label="Remove this piece" className={cn(tool, "hover:text-ax-bad-soft")} type="button" onClick={() => setPieces(pieces.filter((_, i) => i !== index))}><X className="size-4" /></button>}
              </span>
            </div>
            {visual ? (
              <PieceThumbnail batchId={batchId} visual={visual} />
            ) : (
              <textarea
                aria-label={PIECE_KINDS.find(([value]) => value === piece.type)?.[1]}
                className={cn(FIELD, piece.type === "source" ? "min-h-[44px] italic" : piece.type === "table" ? "min-h-[110px] font-mono text-[12.5px]" : "min-h-[90px]")}
                value={piece.text}
                onChange={(event) => update(index, { text: event.target.value })}
              />
            )}
            <div className="flex flex-wrap items-center gap-x-3 text-[12px] text-ax-muted">
              Add below:
              {PIECE_KINDS.slice(0, 3).map(([value, label]) => <button className={LINK} key={value} type="button" onClick={() => addBelow(index, value)}>{label.replace(" (boxed)", "").toLowerCase()}</button>)}
            </div>
          </div>
        )
      })}
      <p className="text-[11.5px] text-ax-muted">LaTeX. Money is written \$. Add pictures, SVGs and diagrams below the essay, then move them here.</p>
      <div className="flex gap-2">
        <button className="h-10 rounded-[6px] bg-ax-text px-4 text-[13px] font-semibold text-ax-on-strong disabled:opacity-50" disabled={busy} type="button"
          onClick={() => onSave({ blocks: pieces.map(({ type, text, id }) => (type === "visual" ? { type, id } : { type, text })) })}>
          {busy ? "Saving" : "Save"}
        </button>
        <button className="h-10 rounded-[6px] border border-ax-line-3/70 px-4 text-[13px] text-ax-text-2" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}

/**
 * Make separate questions of a question's parts (economics Questions 21–24 are often several questions under one
 * number). Answers already written for the parts move with them, so they can all be written in one go first.
 */
function SplitPanel({ question, busy, onSplit, onCancel }) {
  const parts = question.parts
  const [starts, setStarts] = useState(() => defaultStarts(parts))
  const [stems, setStems] = useState({})
  const groups = splitGroups(parts, starts)
  const hasStem = Boolean(withoutDiagramLines(question.stem.text).trim() || question.stem.visuals.length)
  // The question's own text usually belongs to part (a) only, so by default only the first new question keeps it.
  const withStem = (group, index) => hasStem && (stems[group.labels[0]] ?? index === 0)
  const number = question.paper_number || question.number

  return (
    <div className="grid gap-4 rounded-[8px] border border-ax-peri/30 bg-ax-raised px-4 py-4">
      <div>
        <p className="text-[14px] font-semibold text-ax-text">Split into separate questions</p>
        <p className="mt-1 text-[12.5px] text-ax-text-2">Answers already written for each part move with it. You can join them again until one is sent.</p>
      </div>
      <div className="grid gap-1.5">
        {parts.map((part, index) => {
          const place = partPlace(parts, index)
          const lead = withoutDiagramLines(part.lead || "").replace(/\s+/g, " ").trim()
          return (
            <div className="grid gap-1.5" key={part.label}>
              {place.sub && place.first && (
                <div className="flex items-center gap-3 text-[13px] text-ax-text-d">
                  <span className="size-3.5 shrink-0" />
                  <span className="w-14 shrink-0 font-semibold">({place.letter})</span>
                  <span className="min-w-0 flex-1 truncate text-ax-muted">{lead}</span>
                </div>
              )}
              <label className="flex items-center gap-3 text-[13px] text-ax-text-d">
                <input checked={index === 0 || starts[index]} className="size-3.5 accent-ax-peri" disabled={index === 0} type="checkbox" onChange={(event) => setStarts(starts.map((value, i) => (i === index ? event.target.checked : value)))} />
                <span className={cn("w-14 shrink-0 font-semibold", place.sub && "pl-5")}>{place.sub || partName(part.label)}</span>
                <span className="min-w-0 flex-1 truncate text-ax-muted">{withoutDiagramLines(part.text).replace(/\s+/g, " ").trim()}</span>
                <span className="shrink-0 text-[12px] text-ax-muted">{index === 0 ? "First question" : starts[index] ? "Starts a new question" : "With the part above"}</span>
              </label>
            </div>
          )
        })}
      </div>
      <div className="grid gap-2 border-t border-ax-line/45 pt-3">
        {groups.map((group, index) => (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]" key={group.labels[0]}>
            <span className="font-semibold text-ax-text">Question {number}{group.name}</span>
            <span className="text-ax-muted">{group.parts.length ? `parts ${group.parts.join(", ")}, ` : ""}{plural(group.marks, "mark")}</span>
            {hasStem && (
              <label className="inline-flex items-center gap-2 text-[12.5px] text-ax-text-2">
                <input checked={withStem(group, index)} className="size-3.5 accent-ax-peri" type="checkbox" onChange={(event) => setStems({ ...stems, [group.labels[0]]: event.target.checked })} />
                With the question text above
              </label>
            )}
          </div>
        ))}
        {hasStem && groups.every((group, index) => !withStem(group, index)) && <p className="text-[12.5px] text-ax-cream">No question will have the question text above.</p>}
      </div>
      <div className="flex gap-2">
        <button className="h-10 rounded-[6px] bg-ax-text px-4 text-[13px] font-semibold text-ax-on-strong disabled:opacity-50" disabled={busy || groups.length < 2} type="button"
          onClick={() => onSplit(groups.map((group, index) => ({ labels: group.labels, stem: withStem(group, index) })))}>
          {busy ? "Splitting" : `Split into ${groups.length} questions`}
        </button>
        <button className="h-10 rounded-[6px] border border-ax-line-3/70 px-4 text-[13px] text-ax-text-2" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}

/** Add a screenshot or an SVG (chosen or pasted), or a diagram to draw, to the stem or a part. */
export function AddVisual({ where, disabled, onAdd }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const [svgOpen, setSvgOpen] = useState(false)
  const [svgText, setSvgText] = useState("")

  async function add(work) {
    setBusy(true)
    setProblem("")
    try {
      await work()
      return true
    } catch (failure) {
      setProblem(failure.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const isSvgFile = (file) => file.type === "image/svg+xml" || /\.svg$/i.test(file.name || "")
  const addFile = (file) => add(async () => onAdd(isSvgFile(file) ? { add: where, svg: await file.text() } : { add: where, image: await pictureData(file) }))
  const addSvg = async (text) => {
    if (await add(() => onAdd({ add: where, svg: text }))) {
      setSvgOpen(false)
      setSvgText("")
    }
  }

  function paste(event) {
    const file = [...(event.clipboardData?.files || [])].find((item) => item.type.startsWith("image/"))
    const text = event.clipboardData?.getData("text/plain") || ""
    if (file) {
      event.preventDefault()
      addFile(file)
    } else if (text.includes("<svg")) {
      event.preventDefault()
      addSvg(text)
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <input accept="image/*,.svg" className="hidden" ref={input} type="file" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) addFile(file) }} />
        <button className={cn(LINK, "inline-flex items-center gap-1")} disabled={disabled || busy} type="button" onClick={() => input.current?.click()}>
          <ImagePlus className="size-3.5" />{busy ? "Adding" : "Add a screenshot or SVG file"}
        </button>
        <input aria-label="Paste a screenshot or SVG code here" className="h-8 w-48 rounded-[6px] border border-dashed border-ax-line-3/70 bg-transparent px-2 text-[12px] text-ax-muted outline-none placeholder:text-ax-faint focus:border-ax-peri-soft/50" disabled={disabled || busy} placeholder="or paste one here" readOnly value="" onPaste={paste} />
        <button className={cn(LINK, "inline-flex items-center gap-1")} disabled={disabled || busy} type="button" onClick={() => setSvgOpen(!svgOpen)}>
          <Code2 className="size-3.5" />Paste SVG code
        </button>
        <button className={cn(LINK, "inline-flex items-center gap-1")} disabled={disabled || busy} type="button" onClick={() => add(() => onAdd({ add: where, scene: STARTER_SCENE }))}>
          <Shapes className="size-3.5" />Draw a diagram
        </button>
        {problem && <span className="text-[12px] text-ax-bad-soft" role="alert">{problem}</span>}
      </div>
      {svgOpen && (
        <div className="grid gap-2 rounded-[8px] border border-ax-line/55 bg-ax-raised px-3 py-3">
          <textarea aria-label="SVG code" className={cn(FIELD, "min-h-[120px] font-mono text-[12px]")} placeholder="<svg viewBox=&quot;0 0 600 400&quot; …>…</svg>" value={svgText} onChange={(event) => setSvgText(event.target.value)} />
          <p className="text-[11.5px] text-ax-muted">
            Paste an SVG made anywhere, for example by Claude. Atlas makes it safe and adjusts its colours for the page. Ask for one with a viewBox, drawn at its final size (no scaling).
          </p>
          <div className="flex gap-2">
            <button className="h-9 rounded-[6px] bg-ax-text px-3 text-[13px] font-semibold text-ax-on-strong disabled:opacity-50" disabled={busy || !svgText.includes("<svg")} type="button" onClick={() => addSvg(svgText)}>{busy ? "Adding" : "Add the SVG"}</button>
            <button className="h-9 rounded-[6px] border border-ax-line-3/70 px-3 text-[13px] text-ax-text-2" type="button" onClick={() => { setSvgOpen(false); setProblem("") }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  )
}

function EssayBody({ question, batchId, subjectId, locked, onVisual }) {
  const visuals = new Map(question.stem.visuals.map((visual) => [visual.id, visual]))
  const blocks = question.blocks || []
  // An essay typed in by the teacher has its question only in the text, not in the paper's blocks.
  const typed = !blocks.some((block) => block.type === "text")
  return (
    <div className="grid gap-1">
      {typed && <Text value={question.stem.text} />}
      {blocks.map((block, index) => {
        if (block.type === "visual") {
          const visual = visuals.get(block.id)
          return visual ? <PaperVisual batchId={batchId} key={block.id} locked={locked} subjectId={subjectId} visual={visual} onChange={(change) => onVisual(visual.id, change)} /> : null
        }
        if (block.type === "quote") return <blockquote className="my-2 border-l-2 border-ax-line-strong pl-4" key={index}><Text className="text-[14.5px] text-ax-text-d" value={block.text} /></blockquote>
        if (block.type === "source") return <p className="text-[12px] italic text-ax-muted" key={index}>{block.text.replace(/\\\$/g, "$")}</p>
        return <Text key={index} value={block.text} />
      })}
    </div>
  )
}

function Options({ question, locked, onAnswer }) {
  const answer = question.answer?.letter
  const table = question.columns?.length >= 2
  return (
    <div className="mt-3 grid gap-1.5">
      {table && (
        <McqTable
          columns={question.columns}
          disabled={locked}
          letterOf={(option) => option.letter}
          options={question.options}
          tone={(option) => (option.letter === answer ? "correct" : "")}
          onSelect={(option) => onAnswer(option.letter === answer ? "" : option.letter)}
        />
      )}
      {!table && question.options.map((option) => {
        const right = option.letter === answer
        return (
          <div className={cn("flex items-start gap-3 rounded-[8px] border px-3 py-2", right ? "border-ax-good/40 bg-ax-good/[0.07]" : "border-ax-line/55")} key={option.letter}>
            <button
              aria-label={right ? `Option ${option.letter} is correct` : `Mark option ${option.letter} as correct`}
              aria-pressed={right}
              className={cn("mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold", right ? "border-ax-good bg-ax-good text-ax-on-strong" : "border-ax-line-strong text-ax-text-2 hover:border-ax-good/70")}
              disabled={locked}
              type="button"
              onClick={() => onAnswer(right ? "" : option.letter)}
            >
              {right ? <Check className="size-3.5" /> : option.letter}
            </button>
            <Text className="text-[14.5px]" value={option.text} />
          </div>
        )
      })}
      <p className="text-[12px] text-ax-muted">
        {answer
          ? `Correct answer ${answer}, ${question.answer.how}.`
          : `The answers did not say which option is correct. Click the correct ${table ? "row" : "one"}, or let the AI work it out with the explanation.`}
      </p>
    </div>
  )
}

function PaperQuestionCard({ batchId, question, decisions = PAPER_DECISIONS, picked, state, answer, job, sent, result, slug, locked, saved, economics, onPick, onDecide, onEdit, onAnswered, onSplit, onJoin }) {
  const subjectId = useContext(ScrapeSubject)
  const [open, setOpen] = useState(state === "needs_decision" || state === "blocked")
  const [editing, setEditing] = useState(false)
  const [splitting, setSplitting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const essay = isEssayRoute(question)
  const [label, tone] = sent ? STATE.imported : STATE[state] || ["", ""]
  const checks = (question.needs || []).filter((need) => need.kind === "check")
  const blocked = (question.needs || []).filter((need) => need.kind === "blocked")

  async function change(changes) {
    setBusy(true)
    setProblem("")
    try {
      await onEdit(question.id, changes)
      setEditing(false)
    } catch (failure) {
      setProblem(failure.message)
    }
    setBusy(false)
  }

  async function reshape(work) {
    setBusy(true)
    setProblem("")
    try {
      await work()
      setSplitting(false)
    } catch (failure) {
      setProblem(failure.message)
    }
    setBusy(false)
  }

  function join() {
    if (!window.confirm(`Join question ${question.paper_number || question.number} again? The separate questions are removed, and the question and its answer come back as they were before the split. Changes made since are lost.`)) return
    reshape(() => onJoin(question.id))
  }

  const onVisual = (visualId, visualChange) => change({ visual: { id: visualId, ...visualChange } })
  const canAdd = !locked && !sent && !editing
  const addTo = (where) => canAdd && <AddVisual disabled={busy} where={where} onAdd={(visual) => onEdit(question.id, { visual })} />
  const empty = !question.stem.text.trim() && !question.stem.visuals.length && !question.parts.some((part) => part.text.trim() || part.visuals.length)
  const visualsFor = (items) => items.map((visual) => (
    <PaperVisual batchId={batchId} key={visual.id} locked={locked || Boolean(sent)} subjectId={subjectId} visual={visual} onChange={(c) => onVisual(visual.id, c)} />
  ))

  return (
    <article className={cn("overflow-hidden rounded-[10px] border bg-ax-page", picked ? "border-ax-peri/45" : "border-ax-line/70")}>
      <header className="flex items-center gap-3 px-4">
        <input
          aria-label={`Select question ${question.number}`}
          checked={picked}
          className="size-4 shrink-0 accent-ax-peri"
          disabled={locked || Boolean(sent) || state === "blocked"}
          type="checkbox"
          onChange={(event) => onPick(question.id, event.target.checked)}
        />
        <button aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left" type="button" onClick={() => setOpen(!open)}>
          <span className="shrink-0 text-[14.5px] font-semibold text-ax-text">Question {question.number}{question.split?.name || ""}</span>
          {question.paper_number && <span className="shrink-0 text-[12px] text-ax-muted">(question {question.paper_number} in the paper)</span>}
          <span className="shrink-0 text-[12px] text-ax-muted">{plural(question.marks || 0, "mark")}</span>
          {question.placeholder && empty && <span className="shrink-0 rounded-full border border-ax-cream/40 px-2 py-0.5 text-[11px] text-ax-cream">Not found: fill in</span>}
          <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-[11px]", essay ? "border-ax-gold/35 text-ax-cream" : "border-ax-line-3 text-ax-text-2")}>
            {essay ? "Essay bank" : "Moderation"}
          </span>
          {!open && <span className="min-w-0 flex-1 truncate text-[13px] text-ax-muted">{withoutDiagramLines(question.stem.text).replace(/\s+/g, " ").trim().slice(0, 140) || question.parts[0]?.text}</span>}
          <span className={cn("ml-auto shrink-0 text-[12px]", tone)}>{label}</span>
          {!essay && !sent && answer && <span className={cn("hidden shrink-0 text-[11px] md:inline", ANSWER_TONE[answer])}>{answerLabel(question, answer)}</span>}
          <ChevronDown className={cn("size-4 shrink-0 text-ax-muted transition-transform", open && "rotate-180")} />
        </button>
      </header>

      {open && (
        <div className="grid gap-3 border-t border-ax-line/55 px-4 py-4 sm:px-6">
          {blocked.filter((need) => need.key !== "essay").map((need) => <p className="text-[13px] text-ax-bad-soft" key={need.id}>{need.message}</p>)}
          {checks.map((need) => (
            <label className="flex items-start gap-2 text-[13px] text-ax-cream" key={need.id}>
              <input checked={isSettled(need, decisions)} className="mt-1 accent-ax-gold" disabled={locked || Boolean(sent)} type="checkbox" onChange={(event) => onDecide(question.id, { acknowledged: event.target.checked ? [...(decisions.acknowledged || []), need.id] : (decisions.acknowledged || []).filter((id) => id !== need.id) })} />
              <span>{need.message} <span className="text-ax-muted">I checked this.</span></span>
            </label>
          ))}

          {question.checked_notes?.length > 0 && !sent && (
            <div className="rounded-[8px] border border-ax-line/55 bg-ax-tint/[0.03] px-4 py-3">
              <p className="text-[12px] font-medium text-ax-text-2">Checked against the paper</p>
              <ul className="mt-1.5 grid gap-1 text-[12.5px] text-ax-muted">
                {question.checked_notes.map((note) => <li className="flex gap-2" key={note}><span aria-hidden className="mt-[7px] size-1 shrink-0 rounded-full bg-ax-peri-soft" />{note}</li>)}
              </ul>
            </div>
          )}
          {question.placeholder && empty && !editing && !sent && (
            <div className="grid gap-2 rounded-[8px] border border-dashed border-ax-cream/30 px-4 py-3">
              <p className="text-[13px] text-ax-cream">{(question.checks || []).find((check) => check.id === "missing")?.message || "This question could not be read from the PDF, often because it is a picture. Type it in, or add a screenshot of it."}</p>
              <button className="h-9 w-fit rounded-[6px] bg-ax-text px-3 text-[13px] font-semibold text-ax-on-strong disabled:opacity-50" disabled={locked || busy} type="button" onClick={() => setEditing(true)}>Type it in</button>
            </div>
          )}
          {splitting && !editing && <SplitPanel busy={busy} question={question} onCancel={() => setSplitting(false)} onSplit={(groups) => reshape(() => onSplit(question.id, groups))} />}
          {editing ? (
            essay
              ? <EssayEditor batchId={batchId} busy={busy} question={question} onCancel={() => { setEditing(false); setProblem("") }} onSave={change} />
              : <Editor busy={busy} essay={essay} question={question} onCancel={() => { setEditing(false); setProblem("") }} onSave={change} />
          ) : essay ? (
            <>
              <EssayBody batchId={batchId} locked={locked || Boolean(sent)} question={question} subjectId={subjectId} onVisual={onVisual} />
              {addTo("stem")}
            </>
          ) : (
            <>
              <PlacedText renderText={(value) => <Text value={value} />} renderVisual={(visual) => visualsFor([visual])} text={question.stem.text} visuals={question.stem.visuals} />
              {visualsFor(unplacedVisuals(question.stem.visuals, question.stem.text))}
              {addTo("stem")}
              {question.type === "mcq" && <Options locked={locked || Boolean(sent) || busy} question={question} onAnswer={(letter) => change({ answer: letter })} />}
              {question.parts.map((part, index) => {
                // (a)(i), (a)(ii): the words of (a) under "(a)", then (i) and (ii) set in below it, as in the paper.
                const place = partPlace(question.parts, index)
                const waiting = unplacedVisuals(part.visuals, part.lead, part.text)
                const underLead = leadVisualIds(part)
                const showLetter = place.sub && place.first
                return (
                  <div className={cn("grid gap-1", place.sub && !place.first ? "pt-2" : "border-t border-ax-line/40 pt-3")} key={part.label}>
                    {(showLetter || part.lead) && (
                      <div className="flex items-start gap-3">
                        {showLetter && <span className="pt-1 text-[14px] font-semibold text-ax-text-d">({place.letter})</span>}
                        <div className="min-w-0 flex-1"><PlacedText renderText={(value) => <Text value={value} />} renderVisual={(visual) => visualsFor([visual])} text={part.lead} visuals={part.visuals} /></div>
                      </div>
                    )}
                    {visualsFor(waiting.filter((visual) => underLead.has(String(visual.id))))}
                    <div className={cn("flex items-start gap-3", place.sub && "pl-8")}>
                      <span className="pt-1 text-[14px] font-semibold text-ax-text-d">{place.sub || `(${part.label})`}</span>
                      <div className="min-w-0 flex-1"><PlacedText renderText={(value) => <Text value={value} />} renderVisual={(visual) => visualsFor([visual])} text={part.text} visuals={part.visuals} /></div>
                      <span className={cn("shrink-0 pt-1 text-[12px]", part.marks ? "text-ax-muted" : "text-ax-cream")}>
                        {part.marks ? `${plural(part.marks, "mark")}${part.marks_from ? " (from the guidelines)" : ""}` : "No marks: edit to add them"}
                      </span>
                    </div>
                    <div className={cn("grid gap-1", place.sub && "pl-8")}>
                      {visualsFor(waiting.filter((visual) => !underLead.has(String(visual.id))))}
                      {addTo(part.label)}
                      <OfficialGuide guide={part.official} />
                    </div>
                  </div>
                )
              })}
            </>
          )}
          {!editing && <OfficialGuide guide={question.official} />}

          {problem && <p className="rounded-[6px] border border-ax-bad/20 bg-ax-bad/10 px-3 py-2 text-[13px] text-ax-bad-pale" role="alert">{problem}</p>}
          {result?.status === "failed" && <p className="rounded-[6px] border border-ax-bad/20 bg-ax-bad/10 px-3 py-2 text-[13px] text-ax-bad-pale" role="alert">Not sent: {(result.errors || []).join(" ")}</p>}
          {!result && question.last_error && <p className="text-[13px] text-ax-bad-soft">Last time this could not be sent: {question.last_error}</p>}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {sent ? (
              sent.essay
                ? <Link className={LINK} href={`/subjects/${slug}/essays?essay=${sent.essay}`}>Open in the essay bank</Link>
                : <span className="text-[12.5px] text-ax-muted">In moderation.</span>
            ) : (
              <>
                {!editing && <button className={cn(LINK, "inline-flex items-center gap-1")} disabled={locked || busy} type="button" onClick={() => setEditing(true)}><Pencil className="size-3" />Edit question</button>}
                {question.can_split && !editing && !splitting && (
                  <button className={cn(LINK, "inline-flex items-center gap-1")} disabled={locked || busy || answer === "running"} type="button" onClick={() => setSplitting(true)}><Scissors className="size-3" />Split into separate questions</button>
                )}
                {question.joinable && (
                  <button className={cn(LINK, "inline-flex items-center gap-1")} disabled={locked || busy} type="button" onClick={join}><Combine className="size-3" />Join question {question.paper_number || question.number} again</button>
                )}
                <button className={cn(LINK, "inline-flex items-center gap-1")} disabled={locked || busy} type="button" onClick={() => change({ route: essay ? "moderation" : "essay" })}>
                  <Send className="size-3" />{essay ? "Send to moderation instead (it is really a short answer question)" : "Send to the essay bank instead"}
                </button>
              </>
            )}
          </div>
          {essay && !sent && <p className="text-[12px] text-ax-muted">Essays go to the essay bank, not to moderation or the question bank. They are never marked.</p>}
        </div>
      )}

      {open && !essay && !sent && (
        <SolutionPanel
          batchId={batchId}
          decisions={decisions}
          job={job}
          locked={locked}
          question={question}
          revisable={economics}
          saved={saved}
          onAnswered={onAnswered}
          onDecide={(change) => onDecide(question.id, change)}
        />
      )}
    </article>
  )
}

export const PaperQuestion = memo(PaperQuestionCard)
