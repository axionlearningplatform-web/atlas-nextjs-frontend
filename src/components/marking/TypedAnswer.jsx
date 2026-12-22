"use client"

import { Segments } from "@/components/marking/Segments"
import { NUMBER_COLOURS, SHADES, WORDS } from "@/components/marking/PageViewer"
import { typedRows } from "@/lib/markedAnswer"
import { cn } from "@/lib/utils"

/** The typed answer as the student wrote it, with the marked lines shaded. */
export function TypedAnswer({ result, selected, onSelect }) {
  return (
    <section aria-label="Your answer" className="rounded-2xl border border-ax-line bg-ax-sidebar">
      <p className="border-b border-ax-line px-4 py-3 text-[13px] text-ax-muted">Your answer</p>
      <div className="max-h-[min(68vh,760px)] overflow-y-auto overscroll-contain px-4 py-4 text-[15px] leading-[2] text-ax-text">
        {typedRows(result).map((row) => (
          <p className={cn(row.gap && "mt-4")} key={row.lines[0].id}>
            {row.lines.map((line) => {
              const chosen = selected.includes(line.id)
              return (
                <span key={line.id}>
                  {/* A span, not a button: long sentences have to wrap like text. */}
                  <span
                    aria-label={`Line ${line.id.split(".")[1]}, ${WORDS[line.tone]}${line.number ? `, note ${line.number}` : ""}`}
                    aria-pressed={chosen}
                    className={cn(
                      "cursor-pointer rounded-lg box-decoration-clone px-1.5 py-1 transition-[box-shadow,background-color,opacity] duration-150",
                      "focus-visible:outline-2 focus-visible:outline-ax-peri-soft",
                      SHADES.ink[line.tone],
                      chosen ? "shadow-[0_0_0_2px_var(--ax-peri-soft)]" : selected.length > 0 && "opacity-55"
                    )}
                    data-line={line.id}
                    onClick={() => onSelect(line.id)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" && event.key !== " ") return
                      event.preventDefault()
                      onSelect(line.id)
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    {line.number && (
                      <span aria-hidden="true" className={cn("mr-2 inline-flex size-[20px] items-center justify-center rounded-full align-middle font-sans text-[12px] font-semibold leading-none tabular-nums text-ax-on-strong", NUMBER_COLOURS[line.kind])}>{line.number}</span>
                    )}
                    <Segments value={line.text} />
                  </span>{" "}
                </span>
              )
            })}
          </p>
        ))}
      </div>
    </section>
  )
}
