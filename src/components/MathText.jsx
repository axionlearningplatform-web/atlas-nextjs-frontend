"use client"

import { useMemo } from "react"
import katex from "katex"

import { splitInlineMath } from "@/lib/inlineMath"
import { BOOKLET_MACROS } from "@/lib/questionText"

// Short text with inline LaTeX: "Find $\frac{dy}{dx}$ by the chain rule".
export default function MathText({ children, className }) {
  const parts = useMemo(
    () =>
      splitInlineMath(children).map((part) => {
        if (part.type !== "math") return part
        try {
          const html = katex.renderToString(part.value, {
            throwOnError: true,
            displayMode: false,
            macros: { ...BOOKLET_MACROS },
            strict: "ignore",
          })
          return { ...part, html }
        } catch {
          // Unfinished or broken LaTeX shows as typed rather than disappearing.
          return { type: "text", value: `$${part.value}$` }
        }
      }),
    [children]
  )

  return (
    <span className={className ? `atlas-question-math ${className}` : "atlas-question-math"}>
      {parts.map((part, index) =>
        part.html ? (
          <span key={index} dangerouslySetInnerHTML={{ __html: part.html }} />
        ) : (
          <span key={index}>{part.value}</span>
        )
      )}
    </span>
  )
}
