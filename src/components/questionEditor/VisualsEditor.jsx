"use client"

import { useState } from "react"
import { ChevronDown, Plus, Trash2 } from "lucide-react"

import { DiagramAssistant } from "@/components/diagram/DiagramAssistant"
import { TikzInlinePreview } from "@/components/questionEditor/previewPanel"
import { SvgSourcePreview } from "@/components/diagram/SvgSourcePreview"
import { SvgVisualEditor } from "@/components/diagram/SvgVisualEditor"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { uniqueSvgIds } from "@/lib/svgIds"
import { themedSvg, useDarkTheme } from "@/lib/theme"
import { cn, createId } from "@/lib/utils"

export const emptyTikzVisual = (index = 0) => ({
  id: createId(),
  name: `Visual ${index + 1}`,
  code: "",
  svg: "",
  alt_description: "",
})

// Image → SVG visual: `scene` (the model's structured diagram) + `svg` (rendered in the browser,
// sanitised by the server before it is stored). No TikZ code.
const emptySvgVisual = (index = 0) => ({
  id: createId(),
  kind: "svg",
  name: `Visual ${index + 1}`,
  code: "",
  svg: "",
  scene: null,
  alt_description: "",
})

export const isSvgVisual = (visual) => visual?.kind === "svg"
export const visualHasContent = (visual) => Boolean(String(visual?.code || "").trim() || (isSvgVisual(visual) && visual?.svg))

export function TikzVisualsEditor({ visuals, onChange, subjectId = null, questionId = null, max = Infinity }) {
  const dark = useDarkTheme()
  const normalized = Array.isArray(visuals) ? visuals : []
  // "Clear editor" on an SVG visual remounts its editor, so its undo history starts fresh too.
  const [clears, setClears] = useState({})
  // The picture each TikZ visual had before its code was edited, shown until the edit has compiled.
  const [before, setBefore] = useState({})

  function updateVisual(index, updates) {
    const next = [...normalized]
    next[index] = { ...next[index], ...updates }
    onChange(next)
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      {normalized.length < max && <div className="flex flex-wrap gap-2">
        <Button
          className="w-fit rounded-xl border-ax-line/55 bg-ax-tint/[0.035] text-ax-text-e hover:bg-ax-raised"
          type="button"
          variant="outline"
          onClick={() => onChange([...normalized, emptyTikzVisual(normalized.length)])}
        >
          <Plus className="size-4" />
          Add TikZ Visual
        </Button>
        <Button
          className="w-fit rounded-xl border-ax-line/55 bg-ax-tint/[0.035] text-ax-text-e hover:bg-ax-raised"
          type="button"
          variant="outline"
          onClick={() => onChange([...normalized, emptySvgVisual(normalized.length)])}
        >
          <Plus className="size-4" />
          Add SVG Visual (from image)
        </Button>
      </div>}

      {normalized.length === 0 && (
        <p className="rounded-2xl border border-ax-line/55 bg-ax-surface px-4 py-3 text-sm text-ax-muted-3">
          No visuals added.
        </p>
      )}

      {normalized.map((visual, index) => (
        <details
          className="group overflow-hidden rounded-2xl border border-ax-line/55 bg-ax-surface"
          key={visual.id || index}
          open={index === normalized.length - 1}
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 truncate text-sm font-semibold text-ax-text">
              {visual.name || `Visual ${index + 1}`}
            </span>
            <span className="flex items-center gap-2 text-xs text-ax-muted-3">
              {isSvgVisual(visual)
                ? (visual.svg ? "SVG · ready" : "SVG · not generated")
                : (visual.code?.trim() ? "TikZ · code added" : "TikZ · empty")}
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
            </span>
          </summary>
          <div className="grid grid-cols-1 gap-3 border-t border-ax-line/55 p-4">
            {isSvgVisual(visual) ? (visual.scene || !visual.svg) && (
              <SvgVisualEditor
                key={`${visual.id}:${clears[visual.id] || 0}`}
                visual={visual}
                subjectId={subjectId}
                onApply={(patch) => updateVisual(index, patch)}
              />
            ) : (
              <DiagramAssistant
                visual={visual}
                subjectId={subjectId}
                questionId={questionId}
                onApply={(patch) => updateVisual(index, patch)}
              />
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Input
                className="h-9 min-w-[180px] flex-1 rounded-xl border-ax-line/55 bg-ax-tint/[0.035] text-sm text-ax-text"
                placeholder={`Visual ${index + 1}`}
                value={visual.name || ""}
                onChange={(event) => updateVisual(index, { name: event.target.value })}
              />
              <Button
                className="rounded-xl border-ax-line/55 bg-ax-tint/[0.035] text-xs text-ax-text-e hover:bg-ax-raised"
                size="sm"
                type="button"
                variant="outline"
                onClick={() => {
                  if (isSvgVisual(visual)) setClears((current) => ({ ...current, [visual.id]: (current[visual.id] || 0) + 1 }))
                  updateVisual(
                    index,
                    isSvgVisual(visual)
                      ? { svg: "", scene: null, original_scene: null, alt_description: "" }
                      : { code: "", svg: "", alt_description: "", ai_spec: null }
                  )
                }}
              >
                Clear editor
              </Button>
              <Button
                className="rounded-full"
                size="sm"
                type="button"
                variant="destructive"
                onClick={() => onChange(normalized.filter((_, itemIndex) => itemIndex !== index))}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
            {isSvgVisual(visual) && !visual.scene && (
              // SVG source (written by the AI or pasted) has no scene to edit. The server sanitises it on save.
              <details>
                <summary className="cursor-pointer text-[12px] text-ax-muted hover:text-ax-peri-soft">SVG code</summary>
                <Textarea
                  aria-label="SVG code"
                  className="mt-2 min-h-[140px] rounded-[10px] border-ax-line/55 bg-ax-tint/[0.035] p-4 font-mono text-[13px] text-ax-text"
                  spellCheck={false}
                  placeholder={'Or paste SVG code here, e.g. <svg viewBox="0 0 200 120"> ...'}
                  value={visual.svg || ""}
                  onChange={(event) => updateVisual(index, { svg: event.target.value })}
                />
              </details>
            )}
            {visual.svg && isSvgVisual(visual) && !visual.scene && <SvgSourcePreview alt={visual.alt_description} svg={visual.svg} />}
            {visual.svg && !isSvgVisual(visual) ? (
              <div
                className="flex justify-center rounded-2xl border border-ax-line/55 bg-ax-page p-3 [&_svg]:h-auto [&_svg]:max-h-[260px] [&_svg]:max-w-full"
                aria-label="Rendered diagram"
                dangerouslySetInnerHTML={{ __html: uniqueSvgIds(themedSvg(visual.svg, dark)) }}
              />
            ) : !isSvgVisual(visual) && visual.code?.trim() ? (
              // Editing the code clears the saved picture (the server draws it again on save), so show the
              // live preview of the code as it is now: the last working picture stays up while it compiles.
              <div className="rounded-2xl border border-ax-line/55 bg-ax-page px-3 [&_svg]:max-h-[260px]" aria-label="Rendered diagram">
                <TikzInlinePreview code={visual.code} previous={before[visual.id]} />
              </div>
            ) : null}
            {!isSvgVisual(visual) && (
            <details className="group/code" open={Boolean(visual.code?.trim()) && !visual.ai_spec}>
              <summary className="cursor-pointer list-none text-[12px] text-ax-muted hover:text-ax-peri-soft [&::-webkit-details-marker]:hidden">
                <ChevronDown className="mr-1 inline size-3.5 transition-transform group-open/code:rotate-180" />
                TikZ code (optional, for advanced edits)
              </summary>
              <Textarea
                className="mt-2 min-h-[180px] rounded-3xl border-ax-line/55 bg-ax-tint/[0.035] p-5 font-mono text-[13px] leading-relaxed text-ax-text focus-visible:ring-ax-peri-2/40"
                placeholder="Paste TikZ code here, e.g. \\begin{tikzpicture} ..."
                spellCheck={false}
                value={visual.code || ""}
                onChange={(event) => {
                  if (visual.svg) setBefore((current) => ({ ...current, [visual.id]: visual.svg }))
                  updateVisual(index, { code: event.target.value, svg: "" })
                }}
              />
            </details>
            )}
            <div className="grid gap-2">
              <label className="text-[12.5px] font-medium text-ax-muted">
                Alt description {visualHasContent(visual) ? <span className="text-ax-bad">*</span> : null}
              </label>
              <Textarea
                className="min-h-[86px] rounded-2xl border-ax-line/55 bg-ax-tint/[0.035] p-4 text-sm leading-relaxed text-ax-text focus-visible:ring-ax-peri-2/40"
                placeholder="Describe the diagram for marking, e.g. structural formula CH3-C(CH3)(Cl)-CH(OH)-C(=O)-O-CH2-CH3."
                value={visual.alt_description || ""}
                onChange={(event) => updateVisual(index, { alt_description: event.target.value })}
              />
              {visualHasContent(visual) && !visual.alt_description?.trim() ? (
                <p className="text-xs text-ax-bad">
                  Required for every diagram. This is sent to the marker as diagram context.
                </p>
              ) : null}
            </div>
          </div>
        </details>
      ))}
    </div>
  )
}
