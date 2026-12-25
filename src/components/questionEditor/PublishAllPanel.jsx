"use client"

import { useState } from "react"
import { CheckCheck, ChevronDown, Loader2 } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * For the course coordinator: publish every question waiting for review in one go (questions/publish_all.py).
 * Each question must pass the same rules as publishing it by hand; the ones that do not stay in the queue,
 * with the reason. Questions sent back for changes are never touched. Publishing one at a time still works.
 */
export function PublishAllPanel({ subjectId, waiting, onPublished, onOpen }) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null) // {published, skipped, waiting} | {problem}
  const [showSkipped, setShowSkipped] = useState(false)

  if (!subjectId || (!waiting && !result)) return null

  async function publish() {
    const confirmed = window.confirm(
      `Publish all ${waiting} question${waiting === 1 ? "" : "s"} waiting for review? Students will see them straight away. Any question with missing answers or tags stays in the queue. Save the question you are editing first.`,
    )
    if (!confirmed) return
    setBusy(true)
    setResult(null)
    try {
      const response = await fetch(`/api/questions/publish-all/${subjectId}`, { method: "POST", credentials: "include" })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) setResult({ problem: body.detail || "The questions could not be published." })
      else {
        setResult(body)
        setShowSkipped(false)
        await onPublished?.(new Set(body.published_ids || []))
      }
    } catch {
      setResult({ problem: "The server could not be reached. Nothing more was published." })
    }
    setBusy(false)
  }

  const skipped = result?.skipped || []
  return (
    <section aria-label="Publish all" className="rounded-2xl border border-ax-peri/35 bg-ax-peri/[0.06] px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-ax-text">
            {waiting ? `${waiting} question${waiting === 1 ? "" : "s"} waiting for review` : "The review queue is empty"}
          </p>
          <p className="mt-0.5 max-w-[70ch] text-[12.5px] text-ax-muted">
            Publish all checks each question against the publishing rules: complete answers, a topic and subtopic, and a concept on every part.
          </p>
        </div>
        {waiting > 0 && (
          <button
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-ax-peri px-5 text-[14px] font-semibold text-ax-page transition-opacity hover:opacity-90 disabled:opacity-50"
            disabled={busy}
            type="button"
            onClick={publish}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <CheckCheck className="size-4" />}
            {busy ? "Publishing…" : `Publish all ${waiting}`}
          </button>
        )}
      </div>

      {result?.problem && <p className="mt-3 text-[13px] text-ax-bad-soft" role="alert">{result.problem}</p>}
      {result && !result.problem && (
        <div className="mt-3 border-t border-ax-line/55 pt-3" role="status">
          <p className="text-[13px] text-ax-text-2">
            {result.published ? `Published ${result.published} question${result.published === 1 ? "" : "s"}.` : "Nothing was published."}
            {skipped.length > 0 && ` ${skipped.length} stayed in the queue.`}
            {skipped.length > 0 && (
              <button className="ml-2 inline-flex items-center gap-1 text-ax-peri-soft underline-offset-4 hover:underline" type="button" onClick={() => setShowSkipped(!showSkipped)}>
                {showSkipped ? "Hide why" : "See why"}
                <ChevronDown className={cn("size-3.5 transition-transform", showSkipped && "rotate-180")} />
              </button>
            )}
          </p>
          {showSkipped && (
            <ul className="mt-2 grid max-h-64 gap-1 overflow-y-auto pr-1">
              {skipped.map((item) => (
                <li key={item.id}>
                  <button className="flex w-full items-baseline gap-3 rounded-md px-2 py-1.5 text-left text-[12.5px] hover:bg-ax-tint/[0.05]" type="button" onClick={() => onOpen?.(item.id)}>
                    <span className="min-w-0 flex-1 truncate text-ax-text-2">{item.title}</span>
                    <span className="shrink-0 text-ax-cream">{item.reason}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
