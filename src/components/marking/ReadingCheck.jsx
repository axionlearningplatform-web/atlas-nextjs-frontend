"use client"

import { useState } from "react"
import { ChevronDown, Loader2, Pencil } from "lucide-react"

import { Segments } from "@/components/marking/Segments"
import { splitMaths } from "@/lib/markedAnswer"
import { cn } from "@/lib/utils"

/** How each line was read. If one is wrong the student corrects it and only the marking runs again. */
export function ReadingCheck({ result, onReread }) {
  const blocks = (result.blocks || []).filter((block) => block.kind !== "scribble" && block.kind !== "printed")
  const unsure = blocks.filter((block) => block.unsure).length
  const [open, setOpen] = useState(false)
  const [drafts, setDrafts] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const editable = Boolean(onReread) && result.corrections_left > 0
  const changed = Object.fromEntries(blocks.filter((b) => drafts[b.id] !== undefined && drafts[b.id].trim() !== b.raw.trim()).map((b) => [b.id, drafts[b.id]]))
  if (!blocks.length) return null

  async function markAgain() {
    setBusy(true)
    setError("")
    try {
      await onReread(changed)
      setDrafts({})
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-2xl border border-ax-line bg-ax-surface">
      <button aria-expanded={open} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left focus-visible:outline-2 focus-visible:outline-ax-peri-soft" onClick={() => setOpen(!open)} type="button">
        <span>
          <span className="block text-[14px] font-medium text-ax-text-d">How your writing was read</span>
          <span className="block text-[13px] text-ax-muted">
            {unsure ? `${unsure} line${unsure === 1 ? " was" : "s were"} hard to read. Worth a check.` : editable ? "Something misread? Fix it and have it marked again." : "Each line as the marker saw it."}
          </span>
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-ax-muted transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="border-t border-ax-line px-4 pb-4">
          <ul className="divide-y divide-ax-line">
            {blocks.map((block) => {
              const draft = drafts[block.id]
              return (
                <li className="py-2.5" key={block.id}>
                  <div className="flex items-start gap-3">
                    <div className={cn("min-w-0 flex-1 text-[15px] leading-relaxed text-ax-text-c", block.crossed && draft === undefined && "line-through opacity-60")}>
                      <Segments value={draft === undefined ? block.text : splitMaths(draft)} />
                      {block.unsure && draft === undefined && <span className="ml-2 whitespace-nowrap rounded-lg bg-ax-peri-soft/14 px-1.5 py-0.5 text-[12px] text-ax-peri-3">hard to read</span>}
                      {block.corrected && draft === undefined && <span className="ml-2 text-[12px] text-ax-muted">corrected by you</span>}
                    </div>
                    {editable && draft === undefined && (
                      <button
                        aria-label={`Correct line ${block.id}`}
                        className="-my-1.5 flex size-11 shrink-0 items-center justify-center rounded-[6px] text-ax-muted transition-colors hover:bg-ax-tint/[0.05] hover:text-ax-peri-soft focus-visible:outline-2 focus-visible:outline-ax-peri-soft"
                        disabled={busy}
                        onClick={() => setDrafts({ ...drafts, [block.id]: block.raw })}
                        type="button"
                      >
                        <Pencil className="size-4" />
                      </button>
                    )}
                  </div>
                  {draft !== undefined && (
                    <div className="mt-2">
                      <textarea
                        aria-label={`What line ${block.id} says`}
                        autoFocus
                        className="min-h-16 w-full resize-y rounded-[6px] border border-ax-tint/[0.1] bg-ax-sidebar px-3 py-2 font-mono text-[16px] leading-relaxed text-ax-text outline-none focus:border-ax-peri/60"
                        disabled={busy}
                        maxLength={2000}
                        onChange={(event) => setDrafts({ ...drafts, [block.id]: event.target.value })}
                        value={draft}
                      />
                      <div className="mt-1 flex items-center justify-between gap-3 text-[12px] text-ax-muted">
                        <p>Write exactly what is on your page. Maths goes between $ signs.</p>
                        <button
                          className="min-h-11 shrink-0 px-2 text-[13px] text-ax-text-2 hover:text-ax-text"
                          disabled={busy}
                          onClick={() => setDrafts(Object.fromEntries(Object.entries(drafts).filter(([id]) => id !== block.id)))}
                          type="button"
                        >
                          Undo
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          {error && <p className="mt-2 text-[13px] text-ax-bad" role="alert">{error}</p>}
          {editable && Object.keys(changed).length > 0 && (
            <button
              className="mt-3 inline-flex h-11 items-center gap-2 rounded-xl bg-ax-text px-5 text-[14px] font-medium text-ax-page transition-colors hover:bg-ax-text-max disabled:opacity-60"
              disabled={busy}
              onClick={markAgain}
              type="button"
            >
              {busy && <Loader2 className="size-4 animate-spin" />}
              {busy ? "Marking again" : "Mark again with this reading"}
            </button>
          )}
          {onReread && !editable && <p className="mt-2 text-[13px] text-ax-muted">This answer can&apos;t be marked again. Start a new attempt instead.</p>}
        </div>
      )}
    </section>
  )
}
