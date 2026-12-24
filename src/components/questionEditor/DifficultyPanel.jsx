"use client"

import { useState } from "react"
import useSWR from "swr"
import { Gauge, Loader2 } from "lucide-react"

import fetcher from "@/lib/fetcher"
import { cn } from "@/lib/utils"

const money = (value) => (value < 0.01 && value > 0 ? `$${value.toFixed(4)}` : `$${(value || 0).toFixed(2)}`)

/**
 * For the course coordinator of a course with a difficulty standard: how the question bank's levels stand, and one
 * button that checks every question written before the standard (still at Exam Practice, or at a level the course
 * no longer has, like Challenge in Year 10 Maths). Shown while the course offers that catch-up run, and elsewhere
 * (Year 12 Economics, already caught up) only when old questions were left unchecked.
 */
export function DifficultyPanel({ subjectId }) {
  const url = subjectId ? `/api/questions/difficulty/${subjectId}` : null
  const { data, mutate } = useSWR(url, fetcher, { refreshInterval: (latest) => (latest?.running ? 3000 : 0) })
  const [starting, setStarting] = useState(false)
  const [problem, setProblem] = useState("")
  if (!data?.applies) return null
  const busy = starting || data.running
  if (!data.catch_up && !data.left_over && !busy) return null
  const relevel = data.relevel?.length ? ` or at ${data.relevel.join(", ")}` : ""

  async function start() {
    setStarting(true)
    setProblem("")
    try {
      const response = await fetch(url, { method: "POST" })
      const body = await response.json().catch(() => ({}))
      if (!response.ok && response.status !== 409) setProblem(body.detail || "The check could not start.")
      await mutate(body.total !== undefined ? body : undefined)
    } finally {
      setStarting(false)
    }
  }

  return (
    <section aria-label="Difficulty standard" className="rounded-2xl border border-ax-line bg-ax-surface px-5 py-4">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-ax-text"><Gauge className="size-4 text-ax-peri-soft" />Difficulty standard</p>
          <p className="mt-1 max-w-[70ch] text-[12.5px] leading-relaxed text-ax-muted">
            Questions in this course get their level from the Atlas standard when they enter moderation, not from their author. You can still change a level here; your choice is kept.
            {relevel ? ` This course has no ${data.relevel.join(", ")} level, so questions left there are levelled again.` : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {data.levels.map((row) => (
              <span className="rounded-full border border-ax-line px-3 py-1 text-[12.5px] text-ax-text-2" key={row.level}>
                {row.name} <span className="font-semibold text-ax-text">{row.count}</span>
              </span>
            ))}
          </div>
          <p className="mt-2 text-[12.5px] text-ax-muted">
            {data.checked} set by the standard · {data.overridden} changed by a moderator · {data.due} at Exam Practice{relevel} not checked yet
            {data.spent > 0 ? ` · ${money(data.spent)} spent` : ""}
          </p>
          {data.failed > 0 && !busy && <p className="mt-1 text-[12.5px] text-ax-cream">{data.failed} could not be checked last time. Checking again tries them once more.</p>}
          {!data.configured && <p className="mt-1 text-[12.5px] text-ax-cream">Difficulty checks are not set up on the server.</p>}
          {problem && <p className="mt-1 text-[12.5px] text-ax-bad-soft" role="alert">{problem}</p>}
        </div>
        <button
          className={cn("inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-ax-text px-4 text-[13px] font-semibold text-ax-on-strong disabled:opacity-50")}
          disabled={busy || !data.due || !data.configured}
          type="button"
          onClick={start}
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {busy ? `Checking, ${data.due} left` : data.due ? `Check ${data.due} question${data.due === 1 ? "" : "s"} (about ${money(data.estimate)})` : "All checked"}
        </button>
      </div>
    </section>
  )
}
