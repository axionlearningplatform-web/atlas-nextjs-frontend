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
    <section className="rounded-[8px] border border-white/[0.07] bg-[#171410]">
      <button aria-expanded={open} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left focus-visible:outline-2 focus-visible:outline-[#dba476]" onClick={() => setOpen(!open)} type="button">
        <span>
          <span className="block text-[14px] font-medium text-[#cfc4b9]">How your writing was read</span>
          <span className="block text-[13px] text-[#8f8378]">
            {unsure ? `${unsure} line${unsure === 1 ? " was" : "s were"} hard to read. Worth a check.` : editable ? "Something misread? Fix it and have it marked again." : "Each line as the marker saw it."}
          </span>
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-[#8f8378] transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="border-t border-white/[0.06] px-4 pb-4">
          <ul className="divide-y divide-white/[0.05]">
            {blocks.map((block) => {
              const draft = drafts[block.id]
              return (
                <li className="py-2.5" key={block.id}>
                  <div className="flex items-start gap-3">
                    <div className={cn("min-w-0 flex-1 text-[15px] leading-relaxed text-[#ddd3c9]", block.crossed && draft === undefined && "line-through opacity-60")}>
                      <Segments value={draft === undefined ? block.text : splitMaths(draft)} />
                      {block.unsure && draft === undefined && <span className="ml-2 whitespace-nowrap rounded-[4px] bg-[#d9a15f]/14 px-1.5 py-0.5 text-[12px] text-[#e3bd8d]">hard to read</span>}
                      {block.corrected && draft === undefined && <span className="ml-2 text-[12px] text-[#8f8378]">corrected by you</span>}
                    </div>
                    {editable && draft === undefined && (
                      <button
                        aria-label={`Correct line ${block.id}`}
                        className="-my-1.5 flex size-11 shrink-0 items-center justify-center rounded-[6px] text-[#8f8378] transition-colors hover:bg-white/[0.05] hover:text-[#dba476] focus-visible:outline-2 focus-visible:outline-[#dba476]"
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
                        className="min-h-16 w-full resize-y rounded-[6px] border border-white/[0.1] bg-[#120f0d] px-3 py-2 font-mono text-[16px] leading-relaxed text-[#e8e4dc] outline-none focus:border-[#c8864a]/60"
                        disabled={busy}
                        maxLength={2000}
                        onChange={(event) => setDrafts({ ...drafts, [block.id]: event.target.value })}
                        value={draft}
                      />
                      <div className="mt-1 flex items-center justify-between gap-3 text-[12px] text-[#8f8378]">
                        <p>Write exactly what is on your page. Maths goes between $ signs.</p>
                        <button
                          className="min-h-11 shrink-0 px-2 text-[13px] text-[#b5a89d] hover:text-[#eee9e4]"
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
          {error && <p className="mt-2 text-[13px] text-[#e0a08f]" role="alert">{error}</p>}
          {editable && Object.keys(changed).length > 0 && (
            <button
              className="mt-3 inline-flex h-11 items-center gap-2 rounded-[6px] border border-[#9b673d]/50 bg-[#c8864a]/14 px-5 text-[14px] font-medium text-[#efbd94] transition-colors hover:bg-[#c8864a]/22 disabled:opacity-60"
              disabled={busy}
              onClick={markAgain}
              type="button"
            >
              {busy && <Loader2 className="size-4 animate-spin" />}
              {busy ? "Marking again" : "Mark again with this reading"}
            </button>
          )}
          {onReread && !editable && <p className="mt-2 text-[13px] text-[#8f8378]">This answer can&apos;t be marked again. Start a new attempt instead.</p>}
        </div>
      )}
    </section>
  )
}
