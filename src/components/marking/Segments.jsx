"use client"

import { Fragment } from "react"
import katex from "katex"

import { BOOKLET_MACROS } from "@/lib/questionText"
import { cn } from "@/lib/utils"

function mathsHtml(latex, large) {
  return katex.renderToString(large ? `\\displaystyle ${latex}` : latex, { macros: { ...BOOKLET_MACROS }, strict: "ignore", throwOnError: false, trust: false })
}

/**
 * Words and maths that arrive already separated ([{t:"text"|"math", v}]), so nothing is guessed and
 * no character of a student's answer is read as formatting. `large`: full-size fractions.
 */
export function Segments({ value, large = false, className }) {
  // A full stop or comma right after maths stays on the same line as the maths.
  const pieces = (value || []).map((piece, index, all) => {
    const after = piece.t === "math" && all[index + 1]?.t === "text" ? /^[.,;:!?)]+/.exec(all[index + 1].v)?.[0] || "" : ""
    const taken = piece.t === "text" && all[index - 1]?.t === "math" ? /^[.,;:!?)]+/.exec(piece.v)?.[0].length || 0 : 0
    return { ...piece, v: piece.v.slice(taken), after }
  })
  return (
    <span className={cn("[overflow-wrap:anywhere]", className)}>
      {pieces.map((piece, index) => (
        piece.t === "math"
          ? (
            <span className="inline-block max-w-full overflow-x-auto overflow-y-hidden whitespace-nowrap align-middle [scrollbar-width:none]" key={index}>
              <span dangerouslySetInnerHTML={{ __html: mathsHtml(piece.v, large) }} />{piece.after}
            </span>
          )
          : <Fragment key={index}>{piece.v.split("\n").map((line, i) => <Fragment key={i}>{i > 0 && <br />}{line}</Fragment>)}</Fragment>
      ))}
    </span>
  )
}
