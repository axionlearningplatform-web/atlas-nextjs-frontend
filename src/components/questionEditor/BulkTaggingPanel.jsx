"use client"

import { useEffect, useRef, useState } from "react"
import useSWR from "swr"
import { Loader2, Tags } from "lucide-react"

import fetcher from "@/lib/fetcher"

const money = (value) => (value < 0.01 && value > 0 ? `$${value.toFixed(4)}` : `$${(value || 0).toFixed(2)}`)

/**
 * For the course coordinator: one button that tags every question of the course that has no tags yet (questions
 * scraped before tagging ran on submission). The AI's suggestions go straight on as tags; moderators still review
 * them in each question. Shown only while some question is untagged.
 */
export function BulkTaggingPanel({ subjectId, onFinished }) {
  const url = subjectId ? `/api/questions/bulk-tagging/${subjectId}` : null
  const [starting, setStarting] = useState(false)
  const [problem, setProblem] = useState("")
  // Keep polling for a short while after starting: the run can be between questions when the server answers.
  const [watchUntil, setWatchUntil] = useState(0)
  const { data, mutate } = useSWR(url, fetcher, {
    refreshInterval: (latest) => (latest?.running || Date.now() < watchUntil ? 3000 : 0),
  })
  const wasBusy = useRef(false)
  const busy = starting || Boolean(data?.running)

  useEffect(() => {
    if (wasBusy.current && !busy) onFinished?.()
    wasBusy.current = busy
  }, [busy, onFinished])

  if (!data || (!data.untagged && !busy)) return null

  async function start() {
    setStarting(true)
    setProblem("")
    setWatchUntil(Date.now() + 20000)
    try {
      const response = await fetch(url, { method: "POST" })
      const body = await response.json().catch(() => ({}))
      if (!response.ok && response.status !== 409) setProblem(body.detail || "Tagging could not start.")
      await mutate(body.untagged !== undefined ? body : undefined)
    } finally {
      setStarting(false)
    }
  }

  const count = data.untagged
  return (
    <section aria-label="Untagged questions" className="rounded-2xl border border-ax-line bg-ax-surface px-5 py-4">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-ax-text"><Tags className="size-4 text-ax-peri-soft" />Untagged questions</p>
          <p className="mt-1 max-w-[70ch] text-[12.5px] leading-relaxed text-ax-muted">
            {count} question{count === 1 ? " has" : "s have"} no tags yet. Atlas can tag them all from this course&apos;s tags. Questions that already have tags are left as they are, and you can still change any tag when you review a question.
          </p>
          {data.failed > 0 && !busy && <p className="mt-1 text-[12.5px] text-ax-cream">{data.failed} could not be tagged last time. Tagging again tries them once more.</p>}
          {!data.configured && <p className="mt-1 text-[12.5px] text-ax-cream">AI tagging is not set up on the server.</p>}
          {problem && <p className="mt-1 text-[12.5px] text-ax-bad-soft" role="alert">{problem}</p>}
        </div>
        <button
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-ax-text px-4 text-[13px] font-semibold text-ax-on-strong disabled:opacity-50"
          disabled={busy || !count || !data.configured}
          type="button"
          onClick={start}
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {busy ? `Tagging, ${count} left` : `Tag ${count} question${count === 1 ? "" : "s"}${data.estimate > 0 ? ` (about ${money(data.estimate)})` : ""}`}
        </button>
      </div>
    </section>
  )
}
