"use client"

import { useState } from "react"
import { Check, Loader2, RotateCcw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { plural } from "@/lib/bookletImport"
import { cn } from "@/lib/utils"

const minutesBetween = (start, end) => (start && end ? Math.max(1, Math.round((new Date(end) - new Date(start)) / 60000)) : null)

function Stages({ stages }) {
  return (
    <ol className="mt-4 grid gap-2.5">
      {stages.map((stage) => (
        <li className={cn("flex items-center gap-3 text-[13.5px]", stage.state === "waiting" ? "text-ax-muted" : "text-ax-text")} key={stage.key}>
          <span className="flex size-5 shrink-0 items-center justify-center">
            {stage.state === "done" ? <Check className="size-4 text-ax-good" />
              : stage.state === "running" ? <Loader2 className="size-4 animate-spin text-ax-peri-soft" />
                : <span className="size-1.5 rounded-full bg-ax-line-3" />}
          </span>
          {stage.label}
        </li>
      ))}
    </ol>
  )
}

/**
 * An advanced scrape's state on the scrape page (questions/advanced_scrape.py on the server). While it runs the
 * page is locked and fetched again every few seconds; afterwards this says what it changed.
 */
export function AdvancedPanel({ batch, onRetry }) {
  const run = batch.advanced
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  if (!run) return null
  const counts = run.counts || {}

  async function retry() {
    setBusy(true)
    setProblem("")
    try {
      await onRetry()
    } catch (failure) {
      setProblem(failure.message)
    }
    setBusy(false)
  }

  if (run.status === "queued" || run.status === "running") {
    return (
      <section aria-live="polite" className="rounded-[10px] border border-ax-peri/35 bg-ax-peri/[0.06] px-5 py-5">
        <p className="flex items-center gap-2 text-[15px] font-medium text-ax-text"><Loader2 className="size-4 animate-spin text-ax-peri-soft" />Advanced scrape in progress</p>
        <p className="mt-1 max-w-[65ch] text-[13px] text-ax-text-2">
          AI is checking this paper page by page. The questions open when it is done, often in 10 to 30 minutes. You can leave this page: the check carries on.
        </p>
        <Stages stages={run.stages} />
      </section>
    )
  }

  if (run.status === "failed" || run.status === "stalled") {
    return (
      <section className="rounded-[10px] border border-ax-cream/35 bg-ax-cream/[0.06] px-5 py-4">
        <p className="text-[15px] font-medium text-ax-text">{run.status === "stalled" ? "The advanced scrape stopped part way" : "The advanced scrape did not finish"}</p>
        <p className="mt-1 max-w-[65ch] text-[13px] text-ax-text-2">
          {run.error || "The server restarted while it was checking."} Work already done is kept and not paid for again. The questions below can still be checked by hand.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button className="h-9 rounded-[6px] bg-ax-text px-4 text-[13px] font-semibold text-ax-on-strong hover:bg-ax-text" disabled={busy} type="button" onClick={retry}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-3.5" />}Try again
          </Button>
          {problem && <p className="text-[12.5px] text-ax-bad-soft" role="alert">{problem}</p>}
        </div>
      </section>
    )
  }

  const minutes = minutesBetween(run.started_at, run.finished_at)
  const facts = [
    counts.fixes && plural(counts.fixes, "correction"),
    counts.redrawn && plural(counts.redrawn, "diagram") + " redrawn",
    counts.split && plural(counts.split, "question") + " split",
    counts.removed && plural(counts.removed, "extra box", "extra boxes") + " removed",
  ].filter(Boolean)
  const toCheck = counts.answers_to_check || 0
  return (
    <section className="rounded-[10px] border border-ax-line bg-ax-surface px-5 py-4">
      <p className="flex items-center gap-2 text-[15px] font-medium text-ax-text"><Check className="size-4 text-ax-good" />Advanced scrape done{minutes ? ` in ${plural(minutes, "minute")}` : ""}</p>
      <p className="mt-1 max-w-[70ch] text-[13px] text-ax-text-2">
        {facts.length ? `${facts.join(", ")}. ` : "Nothing needed changing. "}
        {counts.answers_ready ? `${plural(counts.answers_ready, "answer")} written and checked. ` : ""}
        {toCheck ? `${plural(toCheck, "answer")} still ${toCheck === 1 ? "needs" : "need"} a look. ` : ""}
        Each question says what was changed. Look them over, then send.
      </p>
    </section>
  )
}
