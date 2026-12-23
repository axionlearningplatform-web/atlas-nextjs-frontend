"use client"

import { ArrowDownToLine, CornerDownLeft } from "lucide-react"

import { hasVisualContent, placeDiagramInText, placedDiagramIds, unplaceDiagram } from "@/lib/questionText"

/**
 * Where the diagrams of a text appear: after the text (the default), or between two of its sentences.
 * Placing one adds its line, [[diagram:ID]], to the text; the teacher moves that line to where the diagram
 * belongs, the same way as in worked solutions.
 */
export function DiagramPlacement({ text, visuals, onTextChange, cursor = null }) {
  const drawn = (visuals || []).filter((visual) => visual?.id && hasVisualContent(visual))
  if (!drawn.length) return null
  const placed = new Set(placedDiagramIds(text))

  return (
    <div className="grid gap-1.5 rounded-[6px] border border-ax-line/55 px-3 py-2">
      <p className="text-[12px] text-ax-muted">
        Diagrams show after the text unless you place them. A placed diagram has a line like <code className="text-ax-text-2">[[diagram:…]]</code> in the text. Move that line to where the diagram should appear.
      </p>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {drawn.map((visual, index) => {
          const name = visual.name || `Diagram ${index + 1}`
          return placed.has(String(visual.id)) ? (
            <button
              className="inline-flex min-h-8 items-center gap-1 text-[12.5px] text-ax-peri-soft underline-offset-4 hover:underline"
              key={visual.id}
              type="button"
              onClick={() => onTextChange(unplaceDiagram(text, String(visual.id)))}
            >
              <CornerDownLeft className="size-3.5" />Show {name} after the text
            </button>
          ) : (
            <button
              className="inline-flex min-h-8 items-center gap-1 text-[12.5px] text-ax-peri-soft underline-offset-4 hover:underline"
              key={visual.id}
              type="button"
              onClick={() => onTextChange(placeDiagramInText(text, String(visual.id), cursor))}
            >
              <ArrowDownToLine className="size-3.5" />Place {name} in the text
            </button>
          )
        })}
      </div>
    </div>
  )
}
