"use client"

import { useState } from "react"
import { ArrowDown, ArrowUp, PenLine, Trash2, X } from "lucide-react"

import { SvgVisualEditor } from "@/components/diagram/SvgVisualEditor"
import { AddVisual } from "@/components/paperImport/PaperQuestion"
import { DrawnSvg } from "@/components/paperImport/PaperVisual"
import { drawScene, movePiece } from "@/lib/paperImport"
import { cn } from "@/lib/utils"

export const PIECE_KINDS = [["text", "Question or text"], ["quote", "Extract (boxed)"], ["source", "Source line"], ["table", "Table (LaTeX)"]]
const FIELD = "w-full rounded-[6px] border border-ax-line/70 bg-ax-tint/[0.035] px-3 py-2 text-[14px] leading-relaxed text-ax-text outline-none focus:border-ax-peri-2/40"
const LINK = "min-h-8 text-[12.5px] text-ax-peri-soft underline-offset-4 hover:underline disabled:opacity-40"
const TOOL = "flex size-8 items-center justify-center rounded-[6px] text-ax-muted hover:text-ax-text disabled:opacity-30"
const BUTTON = "inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-ax-line-3/70 px-2.5 text-[12px] text-ax-text-2 hover:border-ax-peri-soft/60 hover:text-ax-text"

let pieceKeys = 0
const keyed = (piece) => ({ ...piece, key: (pieceKeys += 1) })

/** The essay as the editor holds it: its pieces with keys, marks and number as text. */
export function draftOf(essay) {
  const pieces = (essay.stimulus || []).map((block) => keyed(block.type === "visual" ? { type: "visual", visual: { ...block.visual } } : { type: block.type, text: block.text }))
  return { pieces: pieces.length ? pieces : [keyed({ type: "text", text: "" })], marks: String(essay.marks ?? ""), number: String(essay.number ?? "") }
}

/** What the server keeps; a diagram with a scene is drawn again from it there. */
export function payloadOf(draft) {
  return {
    stimulus: draft.pieces.map(({ type, text, visual }) => (type === "visual" ? { type, visual } : { type, text })),
    marks: Number.parseInt(draft.marks, 10) || null,
    number: Number.parseInt(draft.number, 10) || null,
  }
}

/** The pieces as the page shows them, for the plain view: a diagram being edited is drawn from its scene. */
export function previewBlocks(draft) {
  return draft.pieces
    .filter((piece) => piece.type === "visual" || piece.text?.trim())
    .map(({ type, text, visual }) => (type === "visual" ? { type, visual: visual.scene ? { ...visual, svg: drawScene(visual.scene) } : visual } : { type, text }))
}

function VisualPiece({ visual, imageUrl, subjectId, onChange }) {
  const [editing, setEditing] = useState(false)
  const svg = visual.scene ? drawScene(visual.scene) : visual.svg
  return (
    <div className="grid gap-2">
      {visual.kind === "svg" ? (
        <div className="rounded-[8px] bg-ax-sidebar p-3"><DrawnSvg label={visual.alt} svg={svg} /></div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- served by our API, or a picture chosen just now
        <img alt={visual.alt || "Stimulus"} className="mx-auto max-h-[320px] max-w-full rounded-[4px] bg-white object-contain" src={visual.image || imageUrl(visual.key)} />
      )}
      {visual.scene && !editing && (
        <button className={cn(BUTTON, "w-fit")} type="button" onClick={() => setEditing(true)}><PenLine className="size-3.5" />Edit diagram</button>
      )}
      {editing && (
        <div className="grid gap-2">
          <SvgVisualEditor
            subjectId={subjectId}
            visual={{ id: "essay-diagram", kind: "svg", scene: visual.scene, svg, original_scene: null, alt_description: visual.alt || "" }}
            onApply={(next) => onChange({ ...(next.scene ? { scene: next.scene } : {}), ...(next.alt_description ? { alt: next.alt_description } : {}) })}
          />
          <button className={cn(BUTTON, "w-fit")} type="button" onClick={() => setEditing(false)}>Done</button>
        </div>
      )}
      <details className="text-[12px] text-ax-muted">
        <summary className="cursor-pointer select-none hover:text-ax-text-2">Description (read by screen readers)</summary>
        <textarea aria-label="Description" className={cn(FIELD, "mt-2 min-h-[60px] text-[13px]")} value={visual.alt || ""} onChange={(event) => onChange({ alt: event.target.value })} />
      </details>
    </div>
  )
}

/**
 * The essay edited piece by piece, as on the scrape page: text, extracts, source lines, tables, diagrams and
 * pictures, in the order the page shows them. Nothing is saved until Save; the viewer goes back to the plain
 * page afterwards.
 */
export function EssayEditMode({ essayId, subjectId, draft, onDraft, imageUrl }) {
  const pieces = draft.pieces
  const setPieces = (next) => onDraft({ ...draft, pieces: next })
  const update = (index, change) => setPieces(pieces.map((piece, i) => (i === index ? { ...piece, ...change } : piece)))
  const updateVisual = (index, change) => setPieces(pieces.map((piece, i) => (i === index ? { ...piece, visual: { ...piece.visual, ...change } } : piece)))
  const addBelow = (index, type) => setPieces([...pieces.slice(0, index + 1), keyed({ type, text: "" }), ...pieces.slice(index + 1)])

  async function addVisual({ image, svg, scene }) {
    let visual
    if (image) visual = { kind: "image", image, alt: "" }
    else if (scene) visual = { kind: "svg", scene, svg: drawScene(scene), alt: "Diagram drawn by a coordinator." }
    else {
      const response = await fetch(`/api/questions/essays/${essayId}/svg`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ svg }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "This SVG could not be added.")
      visual = { kind: "svg", svg: data.svg, scene: null, alt: data.alt || "" }
    }
    setPieces([...pieces, keyed({ type: "visual", visual })])
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-4">
        <label className="grid gap-1 text-[12.5px] text-ax-text-2">
          Question number
          <input className={cn(FIELD, "h-10 w-28")} inputMode="numeric" value={draft.number} onChange={(event) => onDraft({ ...draft, number: event.target.value.replace(/\D/g, "").slice(0, 2) })} />
        </label>
        <label className="grid gap-1 text-[12.5px] text-ax-text-2">
          Marks
          <input className={cn(FIELD, "h-10 w-28")} inputMode="numeric" value={draft.marks} onChange={(event) => onDraft({ ...draft, marks: event.target.value.replace(/\D/g, "").slice(0, 2) })} />
        </label>
      </div>
      <p className="mt-2 text-[12.5px] text-ax-text-2">The essay as it is shown, piece by piece. Move pieces up or down; a source line goes under what it names.</p>
      {pieces.map((piece, index) => {
        const visual = piece.type === "visual" ? piece.visual : null
        return (
          <div className="grid gap-2 rounded-[8px] border border-ax-line/55 bg-ax-page px-3 py-2.5" key={piece.key}>
            <div className="flex items-center gap-2">
              {visual ? (
                <span className="text-[12.5px] font-semibold text-ax-text-2">{visual.kind === "image" ? "Picture" : visual.scene ? "Diagram" : "SVG"}</span>
              ) : (
                <select aria-label="Kind of piece" className="h-8 rounded-[6px] border border-ax-line/70 bg-ax-page px-2 text-[12.5px] text-ax-text" value={piece.type} onChange={(event) => update(index, { type: event.target.value })}>
                  {PIECE_KINDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
              <span className="ml-auto flex items-center">
                <button aria-label="Move up" className={TOOL} disabled={index === 0} type="button" onClick={() => setPieces(movePiece(pieces, index, -1))}><ArrowUp className="size-4" /></button>
                <button aria-label="Move down" className={TOOL} disabled={index === pieces.length - 1} type="button" onClick={() => setPieces(movePiece(pieces, index, 1))}><ArrowDown className="size-4" /></button>
                {visual ? (
                  <button aria-label="Remove this picture" className={cn(TOOL, "hover:text-ax-bad-soft")} type="button" onClick={() => { if (window.confirm("Remove this from the essay?")) setPieces(pieces.filter((_, i) => i !== index)) }}><Trash2 className="size-4" /></button>
                ) : (
                  <button aria-label="Remove this piece" className={cn(TOOL, "hover:text-ax-bad-soft")} type="button" onClick={() => setPieces(pieces.filter((_, i) => i !== index))}><X className="size-4" /></button>
                )}
              </span>
            </div>
            {visual ? (
              <VisualPiece imageUrl={imageUrl} subjectId={subjectId} visual={visual} onChange={(change) => updateVisual(index, change)} />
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
      <p className="text-[11.5px] text-ax-muted">LaTeX. Money is written \$. Pictures, SVGs and diagrams are added at the end: move them into place.</p>
      <AddVisual where="stem" onAdd={addVisual} />
    </div>
  )
}
