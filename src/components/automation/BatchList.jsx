"use client"

import Link from "next/link"
import { useState } from "react"
import useSWR from "swr"
import { AlertTriangle, ArrowRight, Check, ChevronDown, CircleSlash, Clock, Loader2, RotateCcw, ShieldCheck, Square } from "lucide-react"

import fetcher from "@/lib/fetcher"
import { cn } from "@/lib/utils"

import { FORMAT_SHORT, LEVEL_NAMES, duration, money, when } from "./shared"

const STAGE_WORDS = { plan: "Planning", write: "Writing", answer: "Answering", review: "Checking", revise: "Fixing what the check found", save: "Saving", level: "Levelling" }


// What was asked for, in one line: "Tariffs, Quotas +3 together (6)" for a set, plain names for concepts on their own.
function groupLine(batch) {
  if (!batch.groups?.length) return batch.concepts.join(" · ")
  return batch.groups
    .map((group) => {
      if (!group.together) return group.concepts[0]
      const shown = group.concepts.slice(0, 2).join(", ")
      const more = group.concepts.length > 2 ? ` +${group.concepts.length - 2}` : ""
      return `${shown}${more} together (${group.count})`
    })
    .join(" · ")
}

function Progress({ counts }) {
  const total = counts.total || 1
  const parts = [
    { key: "done", className: "bg-ax-good" },
    { key: "running", className: "bg-ax-peri animate-pulse" },
    { key: "dropped", className: "bg-ax-cream/70" },
    { key: "failed", className: "bg-ax-bad" },
    { key: "cancelled", className: "bg-ax-muted/50" },
  ]
  return (
    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-ax-line/70" role="img" aria-label={`${counts.done} of ${counts.total} in moderation`}>
      {parts.map((part) => counts[part.key] ? <div key={part.key} className={part.className} style={{ width: `${(counts[part.key] / total) * 100}%` }} /> : null)}
    </div>
  )
}

function Summary({ counts }) {
  const pieces = [
    counts.done && `${counts.done} in moderation`,
    counts.running && `${counts.running} being written`,
    counts.queued && `${counts.queued} waiting`,
    counts.dropped && `${counts.dropped} dropped by the checks`,
    counts.failed && `${counts.failed} failed`,
    counts.cancelled && `${counts.cancelled} cancelled`,
  ].filter(Boolean)
  return <span>{pieces.join(" · ") || "Nothing yet"}</span>
}

function Steps({ steps }) {
  return (
    <ol className="flex items-center gap-1" aria-label="Progress">
      {steps.map((step, index) => (
        <li key={step.key} className="flex items-center gap-1" title={`${step.label}: ${step.state}`}>
          {index > 0 && <span aria-hidden className={cn("h-px w-2.5", step.state === "waiting" ? "bg-ax-line" : "bg-ax-peri/60")} />}
          <span
            className={cn(
              "flex size-2.5 items-center justify-center rounded-full",
              step.state === "done" && "bg-ax-peri",
              step.state === "active" && "bg-ax-peri ring-4 ring-ax-peri/25 animate-pulse",
              step.state === "stopped" && "bg-ax-bad",
              step.state === "waiting" && "border border-ax-line",
            )}
          />
          <span className="sr-only">{step.label}</span>
        </li>
      ))}
    </ol>
  )
}

function StatusIcon({ status }) {
  const shared = "size-4 shrink-0"
  if (status === "running") return <Loader2 className={cn(shared, "animate-spin text-ax-peri")} />
  if (status === "done") return <Check className={cn(shared, "text-ax-good")} />
  if (status === "dropped") return <CircleSlash className={cn(shared, "text-ax-cream")} />
  if (status === "failed") return <AlertTriangle className={cn(shared, "text-ax-bad-soft")} />
  if (status === "cancelled") return <Square className={cn(shared, "text-ax-muted")} />
  return <Clock className={cn(shared, "text-ax-muted")} />
}

function Item({ item, slug, onRetry, retrying }) {
  const [open, setOpen] = useState(false)
  const aimed = item.level
  const landed = item.level_result
  const published = item.moderation_status === "published"
  const heading = item.title || item.idea || (item.status === "queued" ? "Waiting for its plan" : "Planning")
  return (
    <li className="rounded-xl border border-ax-line bg-ax-page/50 px-4 py-3">
      <div className="flex items-start gap-3">
        <span className="mt-0.5"><StatusIcon status={item.status} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className={cn("min-w-0 text-[13.5px] font-medium", item.title ? "text-ax-text" : "italic text-ax-text-2")}>{heading}</p>
            {item.revised && <span className="rounded-full border border-ax-line px-2 py-px text-[11px] text-ax-muted" title="A check found something and the question was fixed once">Fixed once</span>}
            {item.checks.solver === true && (
              <span className="inline-flex items-center gap-1 rounded-full border border-ax-good/40 px-2 py-px text-[11px] text-ax-good" title="Solved again without seeing the key, with the same answer">
                <ShieldCheck className="size-3" />Key confirmed
              </span>
            )}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[12px] text-ax-muted">
            <span className="truncate" title={item.concepts?.length > 1 ? item.concepts.join(" + ") : undefined}>
              {item.concepts?.length ? item.concepts.join(" + ") : item.concept.name}
            </span>
            <span aria-hidden>·</span>
            <span>{LEVEL_NAMES[aimed]} {FORMAT_SHORT[item.format]}</span>
            {landed && landed !== aimed && <span className="text-ax-cream" title="The course's difficulty standard levelled it differently">→ levelled {LEVEL_NAMES[landed]}</span>}
            {item.status === "running" && <span className="text-ax-peri-soft">{STAGE_WORDS[item.stage] || "Working"}</span>}
          </p>
          {item.preview && (
            <button className="mt-1.5 block w-full text-left" type="button" onClick={() => setOpen(!open)}>
              <span className={cn("block text-[12.5px] leading-relaxed text-ax-text-2", !open && "line-clamp-2")}>{item.preview}</span>
            </button>
          )}
          {open && item.checks.review && <p className="mt-1.5 text-[12px] text-ax-muted"><span className="text-ax-text-2">Check:</span> {item.checks.review}</p>}
          {(item.status === "dropped" || item.status === "failed") && item.reason && (
            <p className={cn("mt-1.5 text-[12.5px]", item.status === "failed" ? "text-ax-bad-soft" : "text-ax-cream")}>{item.reason}</p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <Steps steps={item.steps} />
          <div className="flex items-center gap-3">
            {item.cost > 0 && <span className="text-[11.5px] tabular-nums text-ax-muted">{money(item.cost)}</span>}
            {item.question_id && (
              published
                ? <span className="text-[12px] text-ax-good">Published</span>
                : <Link className="inline-flex items-center gap-1 text-[12.5px] text-ax-peri-soft underline-offset-4 hover:underline" href={`/subjects/${slug}/moderation?question=${item.question_id}`}>
                    Open in moderation<ArrowRight className="size-3.5" />
                  </Link>
            )}
            {["dropped", "failed", "cancelled"].includes(item.status) && (
              <button className="inline-flex items-center gap-1 text-[12.5px] text-ax-text-2 hover:text-ax-text disabled:opacity-50" type="button" disabled={retrying} onClick={() => onRetry(item.id)}>
                <RotateCcw className={cn("size-3.5", retrying && "animate-spin")} />Try again
              </button>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}

function Batch({ subjectId, slug, summary, open, onToggle, onChanged }) {
  const running = summary.status === "running"
  const url = open ? `/api/automation/${subjectId}/batches/${summary.id}` : null
  const { data, mutate } = useSWR(url, fetcher, { refreshInterval: (latest) => ((latest || summary).status === "running" ? 3000 : 0), keepPreviousData: true })
  const batch = data || summary
  const [busy, setBusy] = useState("")

  async function act(path, key) {
    setBusy(key)
    try {
      const response = await fetch(path, { method: "POST", credentials: "include" })
      if (response.ok) {
        await mutate(await response.json(), { revalidate: false })
        onChanged?.()
      }
    } finally {
      setBusy("")
    }
  }

  return (
    <li className="rounded-2xl border border-ax-line bg-ax-surface">
      <button className="flex w-full items-start gap-4 px-5 py-4 text-left" type="button" aria-expanded={open} onClick={onToggle}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-[14.5px] font-semibold text-ax-text">{when(batch.created_at)}</p>
            <p className="text-[12.5px] text-ax-muted">{batch.counts.total} question{batch.counts.total === 1 ? "" : "s"}{batch.created_by ? ` · ${batch.created_by}` : ""}</p>
            {batch.status === "running" && <span className="inline-flex items-center gap-1.5 text-[12px] text-ax-peri-soft"><span className="size-1.5 animate-pulse rounded-full bg-ax-peri" aria-hidden />Running{batch.eta_seconds ? `, ${duration(batch.eta_seconds)} left` : ""}</span>}
            {batch.status === "cancelled" && <span className="text-[12px] text-ax-muted">Cancelled</span>}
          </div>
          <p className="mt-1 truncate text-[12.5px] text-ax-text-2">{groupLine(batch)}</p>
          {batch.note && <p className="mt-0.5 truncate text-[12px] italic text-ax-muted">Note: {batch.note}</p>}
          <div className="mt-3"><Progress counts={batch.counts} /></div>
          <p className="mt-2 text-[12px] text-ax-muted"><Summary counts={batch.counts} />{batch.published ? ` · ${batch.published} published` : ""}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="text-[13px] tabular-nums text-ax-text">{money(batch.cost)}</span>
          <ChevronDown className={cn("size-4 text-ax-muted transition-transform", open && "rotate-180")} />
        </div>
      </button>
      {open && (
        <div className="border-t border-ax-line px-5 pb-5 pt-4">
          {running && (
            <div className="mb-3 flex justify-end">
              <button
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-ax-line px-3 text-[12.5px] text-ax-text-2 hover:border-ax-muted hover:text-ax-text disabled:opacity-50"
                type="button" disabled={busy === "cancel"}
                onClick={() => window.confirm("Stop this batch? Questions already in moderation stay there; the rest are cancelled.") && act(`/api/automation/${subjectId}/batches/${summary.id}/cancel`, "cancel")}
              >
                <Square className="size-3.5" />Stop batch
              </button>
            </div>
          )}
          {!data ? (
            <p className="flex items-center gap-2 text-[13px] text-ax-muted"><Loader2 className="size-4 animate-spin" />Loading</p>
          ) : (
            <ul className="grid gap-2">
              {data.items.map((item) => (
                <Item key={item.id} item={item} slug={slug} retrying={busy === `retry-${item.id}`}
                  onRetry={(id) => act(`/api/automation/${subjectId}/items/${id}/retry`, `retry-${id}`)} />
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  )
}

/** Every batch, newest first. The open one follows its questions live through Plan, Write, Answer, Check and Level. */
export function BatchList({ subjectId, slug, batches, openId, onOpen, onChanged }) {
  if (!batches?.length) {
    return (
      <p className="rounded-2xl border border-dashed border-ax-line px-5 py-8 text-center text-[13px] text-ax-muted">
        No batches yet. Questions you create appear here as they are written, then wait in moderation for approval.
      </p>
    )
  }
  return (
    <ul className="grid gap-3">
      {batches.map((batch) => (
        <Batch key={batch.id} subjectId={subjectId} slug={slug} summary={batch} open={openId === batch.id}
          onToggle={() => onOpen(openId === batch.id ? null : batch.id)} onChanged={onChanged} />
      ))}
    </ul>
  )
}
