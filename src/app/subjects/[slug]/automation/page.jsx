"use client"

import { useState } from "react"
import { useParams } from "next/navigation"
import useSWR from "swr"
import { Loader2 } from "lucide-react"

import { BatchBuilder } from "@/components/automation/BatchBuilder"
import { BatchList } from "@/components/automation/BatchList"
import { ClaudePanel } from "@/components/automation/ClaudePanel"
import { CoverageMap } from "@/components/automation/CoverageMap"
import { HowItWorks } from "@/components/automation/HowItWorks"
import { ShortenPanel } from "@/components/automation/ShortenPanel"
import * as Sets from "@/components/automation/sets"
import { money } from "@/components/automation/shared"
import fetcher from "@/lib/fetcher"

function Stat({ label, value }) {
  return (
    <div className="min-w-[88px]">
      <p className="text-[11.5px] uppercase tracking-[0.05em] text-ax-muted">{label}</p>
      <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-ax-text">{value}</p>
    </div>
  )
}

/**
 * Automation (Year 12 Economics, course coordinators): new ACE questions written by AI. The teacher sees where the bank
 * is thin, chooses concepts, levels and kinds, and follows every question through its checks to moderation.
 */
export default function AutomationPage() {
  const { slug } = useParams()
  const { data: subjects = [] } = useSWR("/api/subjects/", fetcher)
  const subject = subjects.find((item) => item.slug === slug)
  const url = subject ? `/api/automation/${subject.id}` : null
  const { data, error, mutate } = useSWR(url, fetcher, {
    refreshInterval: (latest) => (latest?.totals?.working ? 8000 : 30000),
    keepPreviousData: true,
  })
  const [plan, setPlan] = useState(Sets.EMPTY)
  const [openId, setOpenId] = useState(null)
  const shownOpen = openId === undefined ? null : openId ?? data?.batches?.find((batch) => batch.status === "running")?.id ?? null

  const change = (fn) => setPlan((current) => fn(current))
  const selected = Sets.selection(plan)

  async function created(batch) {
    setPlan(Sets.EMPTY)
    setOpenId(batch.id)
    await mutate()
    document.getElementById("batches")?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  const forbidden = error?.status === 403
  const unavailable = error?.status === 404 || (data && !data.available)

  return (
    <main className="min-h-[calc(100vh-64px)] bg-ax-page px-6 pb-24 pt-12 text-ax-text md:px-8 lg:px-10">
      <section className="ax-rise mx-auto w-full max-w-[1280px]">
        <p className="font-mono text-[12.5px] text-ax-muted">{subject?.title || subject?.name || "Course"} · Authoring</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <div className="max-w-2xl">
            <h1 className="text-[clamp(1.85rem,2.8vw,2.4rem)] font-semibold leading-[1.1] tracking-[-0.025em]">Automation</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-ax-text-2">
              New ACE ECO questions, unlike any in the bank. Each one is planned, written, answered and checked before it reaches moderation, where one moderator approves it.
            </p>
          </div>
          {data?.totals && (
            <div className="flex flex-wrap gap-x-8 gap-y-3 rounded-2xl border border-ax-line bg-ax-surface px-5 py-3">
              <Stat label="Made" value={data.totals.made} />
              <Stat label="In moderation" value={data.totals.in_moderation} />
              <Stat label="Published" value={data.totals.published} />
              <Stat label="Spent" value={money(data.totals.spent)} />
            </div>
          )}
        </div>

        {forbidden ? (
          <p className="mt-12 text-[14px] text-ax-muted">Only the course coordinator can use Automation.</p>
        ) : unavailable ? (
          <p className="mt-12 text-[14px] text-ax-muted">Automation is only for Year 12 Economics.</p>
        ) : error && !data ? (
          <p className="mt-12 text-[14px] text-ax-muted">Automation could not be loaded. It will try again in a moment.</p>
        ) : !data ? (
          <div className="mt-16 flex items-center gap-2 text-[14px] text-ax-muted"><Loader2 className="size-4 animate-spin" />Loading</div>
        ) : (
          <>
            <div className="mt-8"><HowItWorks estimate={data.estimate} /></div>
            <div className="mt-6 empty:hidden"><ShortenPanel subjectId={subject.id} /></div>
            <div className="mt-6 empty:hidden"><ClaudePanel subjectId={subject.id} /></div>

            <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
              <CoverageMap coverage={data.coverage} levels={data.levels} selected={selected} sets={plan.sets.length}
                onToggle={(concept) => change((current) => Sets.toggleConcept(current, concept))}
                onToggleMany={(concepts) => change((current) => Sets.toggleMany(current, concepts))} />
              <BatchBuilder subjectId={subject.id} options={data} state={plan} onChange={change}
                onClear={() => setPlan(Sets.EMPTY)} onCreated={created} />
            </div>

            <section id="batches" aria-label="Batches" className="mt-10 scroll-mt-6">
              <div className="mb-3 flex items-baseline justify-between gap-4">
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-ax-muted">Batches</h2>
                {data.totals.dropped > 0 && <p className="text-[12.5px] text-ax-muted">{data.totals.dropped} dropped by the checks so far, never sent to moderation</p>}
              </div>
              <BatchList subjectId={subject.id} slug={slug} batches={data.batches} openId={shownOpen} onOpen={(id) => setOpenId(id === null ? undefined : id)} onChanged={() => mutate()} />
            </section>
          </>
        )}
      </section>
    </main>
  )
}
