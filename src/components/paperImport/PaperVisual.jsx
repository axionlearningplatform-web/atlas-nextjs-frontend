"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useSWRConfig } from "swr"
import { Eye, PenLine, RotateCcw, Trash2, Wand2 } from "lucide-react"

import { SvgVisualEditor } from "@/components/diagram/SvgVisualEditor"
import { drawScene, hasPicture, isDrawn, pictureUrl } from "@/lib/paperImport"
import { uniqueSvgIds } from "@/lib/svgIds"
import { themedSvg, useDarkTheme } from "@/lib/theme"

const TOOL = "inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-ax-line-3/70 px-2.5 text-[12px] text-ax-text-2 transition-colors hover:border-ax-peri-soft/60 hover:text-ax-text disabled:opacity-40"

export function DrawnSvg({ svg, label, className = "" }) {
  const dark = useDarkTheme()
  if (!svg) return <p className="text-[12px] italic text-ax-muted">This diagram could not be drawn.</p>
  return (
    <figure aria-label={label || "Diagram"} className={`flex justify-center ${className}`} role="img">
      {/* Drawn by our renderer from numbers and escaped text; sanitised again by the server when saved. */}
      <div className="flex w-full justify-center [&_svg]:block [&_svg]:h-auto [&_svg]:max-h-[380px] [&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: uniqueSvgIds(themedSvg(svg, dark)) }} />
    </figure>
  )
}

/**
 * One diagram of an imported question. Diagrams drawn in the PDF are redrawn here from their scene, so
 * they stay editable; pictures (scans) are cut from the PDF and can be redrawn as a diagram with AI.
 * Screenshots and diagrams the teacher added (a question that was a picture in the PDF) work the same way.
 * `onChange({scene, alt} | {scene: null} | {remove: true})` saves the change on the server.
 */
export function PaperVisual({ batchId, visual, subjectId, locked, onChange }) {
  const [comparing, setComparing] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(null) // {scene, svg, original_scene} while the editor is open
  const timer = useRef(null)
  const pending = useRef(null)
  const drawn = isDrawn(visual)
  // An SVG the teacher added is shown as it is: the server made it safe and recoloured it when it was added.
  const added = visual.kind === "svg"
  const svg = useMemo(() => (drawn ? drawScene(visual.scene) : added ? visual.svg || "" : ""), [drawn, added, visual.scene, visual.svg])
  const { mutate } = useSWRConfig()
  // AI redraws are counted in this import's AI use: show the new total.
  const refreshUsage = useCallback(() => { mutate(`/api/questions/imports/${batchId}/solutions/`) }, [mutate, batchId])
  const picture = hasPicture(visual)
  const original = picture ? pictureUrl(batchId, visual.id) : ""
  const what = visual.upload ? "screenshot" : visual.kind === "image" ? "picture" : added ? "SVG" : "diagram"

  // The latest onChange, for a save that happens after the render that scheduled it.
  const save = useRef(onChange)
  useEffect(() => { save.current = onChange })
  const flush = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = null
    const change = pending.current
    pending.current = null
    if (change) save.current(change)
  }, [])
  // Leaving with a change not yet saved: save it now.
  useEffect(() => flush, [flush])

  function apply(next) {
    setDraft((current) => ({ ...current, ...next }))
    if (!next.scene) return
    pending.current = { scene: next.scene, ...(next.alt_description ? { alt: next.alt_description } : {}) }
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 800)
  }

  // Done saves what is waiting and keeps showing the edited diagram until the saved one comes back
  // (a failed save brings the question back from the server, and the diagram with it).
  function done() {
    flush()
    setEditing(false)
    setDraft((current) => current && { ...current, base: visual.scene })
  }

  const active = editing || (draft && draft.base === visual.scene) ? draft : null
  const shown = active?.svg || svg
  return (
    <div className="my-3 grid gap-2 rounded-[10px] border border-ax-line/55 bg-ax-sidebar p-3">
      {comparing ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <figure className="grid gap-1">
            <figcaption className="text-[11px] text-ax-muted">{visual.upload ? "Your screenshot" : "In the paper"}</figcaption>
            {/* eslint-disable-next-line @next/next/no-img-element -- a crop served by our API */}
            <img alt={visual.upload ? "The screenshot" : `The paper's ${what}`} className="max-h-[380px] w-full rounded-[6px] bg-white object-contain" src={original} />
          </figure>
          <figure className="grid gap-1">
            <figcaption className="text-[11px] text-ax-muted">{shown ? "As it will look" : "Sent as this picture"}</figcaption>
            {shown ? <DrawnSvg label={visual.alt} svg={shown} /> : null}
          </figure>
        </div>
      ) : shown ? (
        <DrawnSvg label={visual.alt} svg={shown} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- a crop served by our API
        <img alt={visual.alt} className="mx-auto max-h-[380px] max-w-full rounded-[6px] bg-white object-contain" loading="lazy" src={original} />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-[11.5px] text-ax-muted">
          {added
            ? "SVG you added, sent as it is"
            : visual.kind === "scene"
            ? (picture ? "Drawn from the PDF, editable" : "Diagram you drew, editable")
            : drawn ? `${visual.upload ? "Screenshot" : "Picture"} redrawn as a diagram` : visual.upload ? "Your screenshot, sent as it is" : "Picture from the paper, sent as it is"}
        </span>
        {picture && (
          <button className={TOOL} type="button" onClick={() => setComparing(!comparing)}>
            <Eye className="size-3.5" />{comparing ? `Hide the ${visual.upload ? "screenshot" : "paper"}` : `Compare with the ${visual.upload ? "screenshot" : "paper"}`}
          </button>
        )}
        {!editing && !added && (
          <button className={TOOL} disabled={locked} type="button" onClick={() => { setDraft(null); setEditing(true) }}>
            {drawn ? <><PenLine className="size-3.5" />Edit diagram</> : <><Wand2 className="size-3.5" />Redraw as an editable diagram (AI)</>}
          </button>
        )}
        {visual.kind === "image" && drawn && !editing && (
          <button className={TOOL} disabled={locked} type="button" onClick={() => onChange({ scene: null })}>
            <RotateCcw className="size-3.5" />Use the {visual.upload ? "screenshot" : "picture"} instead
          </button>
        )}
        {!editing && (
          <button aria-label={`Remove this ${what}`} className={TOOL} disabled={locked} type="button" onClick={() => { if (window.confirm(`Remove this ${what} from the question?`)) onChange({ remove: true }) }}>
            <Trash2 className="size-3.5" />Remove
          </button>
        )}
      </div>

      {visual.notes?.length > 0 && <p className="text-[11.5px] text-ax-muted">{visual.notes.join(" ")}</p>}

      {visual.alt && (
        <details className="text-[12px] text-ax-muted">
          <summary className="cursor-pointer select-none hover:text-ax-text-2">Description (read by the AI and screen readers)</summary>
          <p className="mt-1 leading-relaxed text-ax-text-2">{visual.alt}</p>
        </details>
      )}

      {editing && (
        <div className="grid gap-2">
          <SvgVisualEditor
            importId={batchId}
            onAiUsed={refreshUsage}
            sourceName={picture ? `${visual.id}.jpg` : ""}
            sourceUrl={original}
            subjectId={subjectId}
            visual={{ id: visual.id, kind: "svg", scene: active?.scene || visual.scene || null, svg: shown, original_scene: active?.original_scene || visual.original_scene || null, alt_description: visual.alt || "" }}
            onApply={apply}
          />
          <button className={`${TOOL} w-fit`} type="button" onClick={done}>Done</button>
        </div>
      )}
    </div>
  )
}
