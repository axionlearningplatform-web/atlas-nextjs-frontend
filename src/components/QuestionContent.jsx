"use client"

import { Fragment } from "react"

import { MarkdownMath } from "@/components/MarkdownMath"
import { textWithDiagrams } from "@/lib/questionText"
import { cn } from "@/lib/utils"

/**
 * Question text with the diagrams its [[diagram:ID]] lines place, in reading order (lib/questionText.js).
 * Each screen keeps its own look: `renderText(text)` and `renderVisual(visual)` draw the pieces. Diagrams
 * the text does not place are the caller's to show after it, as before.
 */
export function PlacedText({ text, visuals, renderText, renderVisual }) {
  return textWithDiagrams(text, visuals).map((block, index) => (
    <Fragment key={block.visual ? `visual-${block.visual.id}` : `text-${index}`}>
      {block.visual ? renderVisual(block.visual) : renderText(block.text)}
    </Fragment>
  ))
}

const ROW_TONE = {
  "": "hover:bg-ax-tint/[0.04]",
  selected: "bg-ax-peri/[0.09]",
  correct: "bg-ax-good/[0.09]",
  wrong: "bg-ax-bad/[0.08]",
  muted: "opacity-70",
}
const LETTER_TONE = {
  "": "border-ax-line-strong text-ax-muted",
  selected: "border-ax-peri bg-ax-peri text-ax-page",
  correct: "border-ax-good/70 text-ax-good",
  wrong: "border-ax-bad/60 text-ax-bad",
  muted: "border-ax-line-strong text-ax-muted",
}

/**
 * Multiple choice options that are rows of a table (Cause | Effect), the way the HSC prints them. A row is
 * one option: the whole row is chosen. `tone(option)` is "", "selected", "correct", "wrong" or "muted".
 */
export function McqTable({ columns, options, letterOf, tone = () => "", onSelect = null, disabled = false, className = "" }) {
  const grid = { gridTemplateColumns: `3.25rem repeat(${columns.length}, minmax(0, 1fr))` }
  return (
    <div className={cn("overflow-hidden rounded-xl border border-ax-line font-sans", className)} role={onSelect ? "radiogroup" : undefined}>
      <div className="grid border-b border-ax-line bg-ax-tint/[0.035]" style={grid}>
        <span />
        {columns.map((heading, index) => (
          <span className="border-l border-ax-line px-4 py-2.5 text-[13px] font-semibold text-ax-text-2" key={index}>{heading}</span>
        ))}
      </div>
      {options.map((option, index) => {
        const letter = letterOf(option, index)
        const state = tone(option) || ""
        const Row = onSelect ? "button" : "div"
        return (
          <Row
            aria-checked={onSelect ? state === "selected" : undefined}
            aria-label={onSelect ? `Option ${letter}` : undefined}
            className={cn("grid w-full items-stretch border-b border-ax-line text-left transition-colors last:border-b-0", ROW_TONE[state] || "", onSelect && !disabled && "cursor-pointer")}
            disabled={onSelect ? disabled : undefined}
            key={`${option.id || letter}-${index}`}
            role={onSelect ? "radio" : undefined}
            style={grid}
            type={onSelect ? "button" : undefined}
            onClick={onSelect ? () => onSelect(option) : undefined}
          >
            <span className="flex items-center justify-center py-3">
              <span className={cn("inline-flex size-7 items-center justify-center rounded-full border text-[13px] font-semibold", LETTER_TONE[state] || LETTER_TONE[""])}>{letter}</span>
            </span>
            {columns.map((_, cellIndex) => (
              <span className="flex items-center border-l border-ax-line px-4 py-3" key={cellIndex}>
                <MarkdownMath className="text-[15px] leading-snug text-ax-text-c">{option.cells?.[cellIndex] || ""}</MarkdownMath>
              </span>
            ))}
          </Row>
        )
      })}
    </div>
  )
}
