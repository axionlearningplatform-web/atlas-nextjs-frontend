"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { ChevronDown, Loader2, Scissors } from "lucide-react"

import MathText from "@/components/MathText"
import { cn } from "@/lib/utils"
import fetcher from "@/lib/fetcher"

import { money } from "./shared"

const hiddenKey = (subjectId) => `atlas-shorten-hidden-${subjectId}`

function plural(count, one, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`
}

/**
 * A one-off for the course coordinator: ACE questions written before stems were kept to HSC length are read once, and
 * those that run long are shortened (the server keeps every fact their answers use, and another AI checks each change).
 * Shown while some older question has not been read, then as a summary of what changed until it is hidden.
 */
export function ShortenPanel({ subjectId }) {
  const url = subjectId ? `/api/automation/${subjectId}/shorten` : null
  const [starting, setStarting] = useState(false)
  const [problem, setProblem] = useState("")
  const [open, setOpen] = useState(false)
  // The panel mounts in the browser, once the page has its data, so the stored choice can be read at once.
  const [hidden, setHidden] = useState(() => typeof window !== "undefined" && window.localStorage.getItem(hiddenKey(subjectId)) === "1")
  const [watchUntil, setWatchUntil] = useState(0)
  const { data, mutate } = useSWR(url, fetcher, {
    refreshInterval: (latest) => (latest?.running || Date.now() < watchUntil ? 3000 : 0),
  })

  const busy = starting || Boolean(data?.running)
  const finished = data && !busy && data.due === 0
  if (!data || !data.total || (finished && hidden)) return null

  async function start() {
    setStarting(true)
    setProblem("")
    setWatchUntil(Date.now() + 20000)
    window.localStorage.removeItem(hiddenKey(subjectId))
    setHidden(false)
    try {
      const response = await fetch(url, { method: "POST" })
      const body = await response.json().catch(() => ({}))
      if (!response.ok && response.status !== 409) setProblem(body.detail || "Shortening could not start.")
      await mutate(body.total !== undefined ? body : undefined)
    } finally {
      setStarting(false)
    }
  }

  function hide() {
    window.localStorage.setItem(hiddenKey(subjectId), "1")
    setHidden(true)
  }

  const counts = data.counts || {}
  const short = (counts.fine || 0) + (counts.tight || 0)
  const outcome = [
    `${plural(counts.shortened || 0, "stem")} shortened`,
    short && `${short} already short enough`,
    counts.kept && `${counts.kept} left as ${counts.kept === 1 ? "it was" : "they were"}, because the check would not agree to a shorter version`,
    counts.edited && `${counts.edited} changed by someone while it ran, so their wording stands`,
  ].filter(Boolean).join(", ")

  return (
    <section aria-label="Shorten older questions" className="rounded-2xl border border-ax-line bg-ax-surface px-5 py-4">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-ax-text"><Scissors className="size-4 text-ax-peri-soft" />Shorten older questions</p>
          {finished ? (
            <p className="mt-1 max-w-[75ch] text-[12.5px] leading-relaxed text-ax-muted">
              Done: {outcome}. Spent {money(data.spent)}.
            </p>
          ) : (
            <p className="mt-1 max-w-[75ch] text-[12.5px] leading-relaxed text-ax-muted">
              {plural(data.due, "ACE question")} {data.due === 1 ? "was" : "were"} written before stems were kept to HSC length. Atlas reads each one and shortens a stem that runs long, keeping every fact its answers use. Another AI checks each change before it is saved. Questions that are already short stay as they are.
            </p>
          )}
          {counts.failed > 0 && !busy && <p className="mt-1 text-[12.5px] text-ax-cream">{plural(counts.failed, "question")} could not be read last time. Shortening again tries {counts.failed === 1 ? "it" : "them"} once more.</p>}
          {!data.configured && <p className="mt-1 text-[12.5px] text-ax-cream">The AI keys for Automation are not set up on the server.</p>}
          {problem && <p className="mt-1 text-[12.5px] text-ax-bad-soft" role="alert">{problem}</p>}
        </div>
        {finished ? (
          <button className="inline-flex h-9 shrink-0 items-center rounded-lg border border-ax-line px-3.5 text-[13px] text-ax-text-2 hover:bg-ax-raised" type="button" onClick={hide}>
            Hide
          </button>
        ) : (
          <button
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-ax-text px-4 text-[13px] font-semibold text-ax-on-strong disabled:opacity-50"
            disabled={busy || !data.due || !data.configured}
            type="button"
            onClick={start}
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            {busy ? `Reading, ${data.left || data.due} left` : `Shorten stems${data.estimate > 0 ? ` (about ${money(data.estimate)})` : ""}`}
          </button>
        )}
      </div>

      {data.changed?.length > 0 && (
        <div className="mt-3 border-t border-ax-line pt-3">
          <button className="inline-flex items-center gap-1.5 text-[12.5px] text-ax-peri-soft" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
            {open ? "Hide the changes" : `See the ${plural(data.changed.length, "change")}`}
          </button>
          {open && (
            <ul className="mt-3 space-y-3">
              {data.changed.map((change) => (
                <li key={change.question_id} className="rounded-xl border border-ax-line bg-ax-page/40 px-4 py-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="font-mono text-[11.5px] text-ax-muted">{change.words?.[0]} words → {change.words?.[1]}</p>
                    <Link className="text-[12.5px] text-ax-peri-soft underline-offset-4 hover:underline" href={`/questions/${change.question_id}`}>Open question</Link>
                  </div>
                  <div className="mt-2 grid gap-3 md:grid-cols-2">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.05em] text-ax-muted">Before</p>
                      <div className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-ax-muted"><MathText>{change.before}</MathText></div>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.05em] text-ax-muted">After</p>
                      <div className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-ax-text"><MathText>{change.after}</MathText></div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
