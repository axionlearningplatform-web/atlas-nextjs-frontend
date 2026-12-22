"use client"

/**
 * A course's next syllabus, laid out as tags, next to the current one: where every current concept goes,
 * what is new and what is not carried over. Reference only — nothing here is used for tagging.
 */

import { useMemo, useState } from "react"
import { ArrowLeft, ChevronRight, Search, X } from "lucide-react"

import MathText from "@/components/MathText"
import { cn } from "@/lib/utils"

const HUES = [265, 158, 52, 328, 212, 28]
export const areaColour = (index) => `oklch(0.66 0.12 ${HUES[index % HUES.length]})`

// "HSC Topic 3 — Economic Issues" → { label: "HSC Topic 3", name: "Economic Issues" }
export function splitTopic(name) {
  const parts = String(name).split(/\s+[—–]\s+/)
  return parts.length > 1 ? { label: parts[0], name: parts.slice(1).join(" — ") } : { label: "", name }
}

const STATUS = {
  new: { label: "New", tone: "bg-ax-peri/[0.13] text-ax-peri-4" },
  reworded: { label: "Reworded", tone: "bg-ax-tint/[0.06] text-ax-text-2" },
  merged: { label: "Merged", tone: "bg-ax-tint/[0.06] text-ax-text-2" },
  split: { label: "Split", tone: "bg-ax-tint/[0.06] text-ax-text-2" },
  same: { label: "Same", tone: "text-ax-muted" },
}

const FILTERS = [
  ["all", "All"],
  ["new", "New"],
  ["changed", "Changed"],
  ["moved", "Moved"],
  ["removed", "Not carried over"],
]

function matchesFilter(concept, filter) {
  if (filter === "all") return true
  if (filter === "new") return concept.status === "new"
  if (filter === "changed") return ["reworded", "merged", "split"].includes(concept.status)
  if (filter === "moved") return concept.moved_from.length > 0
  return false
}

function StatusBadge({ status, count }) {
  const s = STATUS[status]
  if (!s) return null
  return (
    <span className={cn("inline-flex h-[22px] items-center rounded-full px-2 text-[11.5px] font-medium", s.tone)}>
      {s.label}
      {status === "merged" && count > 1 && <span className="ml-1 tabular-nums opacity-70">{count}</span>}
    </span>
  )
}

function Stat({ label, value, hint, accent }) {
  return (
    <div className="px-6 py-5">
      <p className="text-[13px] text-ax-muted">{label}</p>
      <p className={cn("mt-1 text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums", accent ? "text-ax-peri-soft" : "text-ax-text")}>{value}</p>
      {hint && <p className="mt-2 text-[12.5px] text-ax-muted">{hint}</p>}
    </div>
  )
}

// Each current topic as one bar: how many of its concepts go to each new area, and how many stop.
function Flows({ flows, areas }) {
  return (
    <section className="rounded-2xl border border-ax-line bg-ax-surface p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ax-text">Where the current topics go</h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-ax-muted">
          {areas.map((area, i) => (
            <span key={area} className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: areaColour(i) }} />
              {splitTopic(area).label || splitTopic(area).name}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full border border-ax-line-strong" />
            Not carried over
          </span>
        </div>
      </div>
      <div className="mt-5 grid gap-4">
        {flows.map((flow) => {
          const { label, name } = splitTopic(flow.topic)
          return (
            <div key={flow.topic} className="grid gap-1.5 md:grid-cols-[320px_minmax(0,1fr)] md:items-center md:gap-5">
              <p className="min-w-0 truncate text-[13.5px] text-ax-text-2" title={flow.topic}>
                {label && <span className="mr-2 font-mono text-[11.5px] text-ax-muted">{label.replace(/^HSC\s+/, "")}</span>}
                {name}
              </p>
              <div className="flex h-7 w-full gap-[3px] overflow-hidden rounded-lg">
                {flow.to.map((dest, i) =>
                  dest.count ? (
                    <div
                      key={dest.topic}
                      title={`${dest.count} to ${dest.topic}`}
                      className="flex min-w-[26px] items-center justify-center text-[11.5px] font-medium tabular-nums text-white/95"
                      style={{ flexGrow: dest.count, background: areaColour(i) }}
                    >
                      {dest.count}
                    </div>
                  ) : null
                )}
                {flow.removed > 0 && (
                  <div
                    title={`${flow.removed} not carried over`}
                    className="flex min-w-[26px] items-center justify-center border border-dashed border-ax-line-strong text-[11.5px] tabular-nums text-ax-muted first:rounded-l-lg last:rounded-r-lg"
                    style={{
                      flexGrow: flow.removed,
                      backgroundImage: "repeating-linear-gradient(135deg, transparent 0 6px, color-mix(in srgb, var(--ax-line-strong) 45%, transparent) 6px 7px)",
                    }}
                  >
                    {flow.removed}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function matchesQuery(concept, query) {
  if (!query) return true
  return `${concept.name} ${concept.description} ${concept.sources.map((s) => s.name).join(" ")}`.toLowerCase().includes(query)
}

function ConceptRow({ concept, showDescriptors }) {
  const [open, setOpen] = useState(false)
  const sources = concept.sources
  const from = sources.length === 1 ? sources[0].name : sources.length > 1 ? `${sources.length} current concepts` : null
  return (
    <li className="border-t border-ax-line/70 first:border-t-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 px-4 py-3 text-left transition-colors hover:bg-ax-tint/[0.025]"
      >
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[14px] text-ax-text">
              <MathText>{concept.name}</MathText>
            </span>
            <StatusBadge status={concept.status} count={sources.length} />
            {concept.moved_from.length > 0 && (
              <span className="inline-flex h-[22px] items-center rounded-full bg-ax-mark/[0.14] px-2 text-[11.5px] font-medium text-ax-text-2">
                Moved from {concept.moved_from.map((t) => splitTopic(t).label.replace(/^HSC\s+/, "") || splitTopic(t).name).join(", ")}
              </span>
            )}
          </span>
          {showDescriptors && concept.description && (
            <span className="mt-1 block text-[13px] leading-relaxed text-ax-muted">{concept.description}</span>
          )}
        </span>
        <span className="flex items-center gap-2 pt-0.5">
          {from && (
            <span className="hidden max-w-[260px] truncate text-[12.5px] text-ax-muted md:inline" title={sources.map((s) => s.name).join(" · ")}>
              ← {from}
            </span>
          )}
          <ChevronRight className={cn("size-4 shrink-0 text-ax-faint transition-transform duration-200", open && "rotate-90")} />
        </span>
      </button>
      {open && (
        <div className="grid gap-4 px-4 pb-4 md:grid-cols-2">
          <div className="rounded-xl bg-ax-page/60 p-4">
            <p className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-ax-muted">New syllabus</p>
            <p className="mt-2 text-[13.5px] leading-relaxed text-ax-text-2">{concept.description || "No descriptor."}</p>
          </div>
          <div className="rounded-xl border border-dashed border-ax-line p-4">
            <p className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-ax-muted">From the current syllabus</p>
            {sources.length ? (
              <ul className="mt-2 grid gap-3">
                {sources.map((s) => (
                  <li key={s.name}>
                    <p className="text-[13.5px] text-ax-text">{s.name}</p>
                    <p className="mt-0.5 text-[12px] text-ax-muted">
                      {splitTopic(s.topic).label.replace(/^HSC\s+/, "") || splitTopic(s.topic).name} › {s.subtopic}
                    </p>
                    {s.description && <p className="mt-1 text-[12.5px] leading-relaxed text-ax-muted">{s.description}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[13.5px] text-ax-muted">Nothing — this is new content.</p>
            )}
          </div>
        </div>
      )}
    </li>
  )
}

function RemovedList({ removed, query }) {
  const groups = useMemo(() => {
    const out = new Map()
    for (const c of removed) {
      if (query && !`${c.name} ${c.description}`.toLowerCase().includes(query)) continue
      const key = c.topic
      if (!out.has(key)) out.set(key, [])
      out.get(key).push(c)
    }
    return [...out.entries()]
  }, [removed, query])
  if (!groups.length) return <p className="px-1 text-[13.5px] text-ax-muted">Nothing matches.</p>
  return (
    <div className="grid gap-5">
      {groups.map(([topic, concepts]) => (
        <section key={topic} className="overflow-hidden rounded-2xl border border-ax-line bg-ax-surface">
          <header className="flex items-baseline justify-between gap-3 border-b border-ax-line px-5 py-3.5">
            <p className="text-[14px] font-medium text-ax-text">
              <span className="mr-2 font-mono text-[11.5px] text-ax-muted">{splitTopic(topic).label.replace(/^HSC\s+/, "")}</span>
              {splitTopic(topic).name}
            </p>
            <span className="text-[12px] tabular-nums text-ax-muted">{concepts.length}</span>
          </header>
          <ul>
            {concepts.map((c) => (
              <li key={c.name} className="border-t border-ax-line/70 px-5 py-3 first:border-t-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <p className="text-[14px] text-ax-text-2">{c.name}</p>
                  {c.now_in && (
                    <span className="inline-flex h-[22px] items-center rounded-full border border-ax-line px-2 text-[11.5px] text-ax-muted">
                      Now in {c.now_in}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-ax-muted">
                  {c.subtopic}
                  {c.description ? ` · ${c.description}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

export default function NextSyllabus({ plan, courseTitle, tagsHref }) {
  const [filter, setFilter] = useState("all")
  const [search, setSearch] = useState("")
  const [showDescriptors, setShowDescriptors] = useState(false)
  const query = search.trim().toLowerCase()
  const areas = plan.topics.map((t) => t.name)
  const s = plan.summary

  const counts = useMemo(() => {
    const all = plan.topics.flatMap((t) => t.subtopics.flatMap((sub) => sub.concepts))
    return Object.fromEntries(FILTERS.map(([key]) => [key, key === "removed" ? plan.removed.length : all.filter((c) => matchesFilter(c, key)).length]))
  }, [plan])

  return (
    <div className="ax-rise">
      <a href={tagsHref} className="inline-flex items-center gap-1.5 text-[13px] text-ax-muted transition-colors hover:text-ax-text">
        <ArrowLeft className="size-3.5" /> Syllabus tags
      </a>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div className="max-w-3xl">
          <p className="font-mono text-[12.5px] text-ax-muted">{courseTitle} · Next syllabus</p>
          <h1 className="mt-3 text-[clamp(1.85rem,2.8vw,2.4rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-ax-text">
            {plan.name}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ax-text-2">
            The new syllabus laid out as tags, and where every current concept goes in it.
          </p>
        </div>
        <span className="rounded-full border border-ax-line px-3 py-1 text-[12.5px] text-ax-muted">Reference only · not used for tagging yet</span>
      </div>

      <div className="mt-9 grid divide-y divide-ax-line overflow-hidden rounded-2xl border border-ax-line bg-ax-surface lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <Stat label="Concepts" value={s.next_concepts} hint={`in ${s.next_topics} areas · ${s.current_concepts} today in ${s.current_topics} topics`} />
        <Stat label="Carried over" value={s.carried} hint={`of today's ${s.current_concepts}, reworded, merged or split`} />
        <Stat label="New" value={s.statuses.new} hint="with nothing behind them today" accent />
        <Stat
          label="Not carried over"
          value={s.removed}
          hint={s.elsewhere ? `${s.elsewhere} of these move to another course` : "current concepts with no place"}
        />
      </div>

      {plan.mapped && (
        <div className="mt-5">
          <Flows flows={plan.flows} areas={areas} />
        </div>
      )}

      {/* Toolbar */}
      <div className="sticky top-[64px] z-10 -mx-2 mt-8 flex flex-wrap items-center gap-3 bg-ax-page px-2 py-3">
        <div className="inline-flex flex-wrap rounded-xl border border-ax-line bg-ax-surface p-1">
          {FILTERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-[13px] transition-colors",
                filter === key ? "bg-ax-raised text-ax-text" : "text-ax-muted hover:text-ax-text"
              )}
            >
              {label}
              <span className="ml-1.5 tabular-nums text-ax-faint">{counts[key]}</span>
            </button>
          ))}
        </div>
        <div className="relative min-w-[200px] flex-1 md:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ax-faint" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a concept"
            className="h-9 w-full rounded-xl border border-ax-line bg-ax-surface pl-8 pr-8 text-[13px] text-ax-text outline-none placeholder:text-ax-faint focus:border-ax-peri/60"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Clear" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ax-faint hover:text-ax-text">
              <X className="size-3.5" />
            </button>
          )}
        </div>
        {filter !== "removed" && (
          <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-[13px] text-ax-text-2">
            <input type="checkbox" checked={showDescriptors} onChange={(e) => setShowDescriptors(e.target.checked)} />
            Show descriptors
          </label>
        )}
      </div>

      <div className="mt-4">
        {filter === "removed" ? (
          <RemovedList removed={plan.removed} query={query} />
        ) : (
          <div className="grid gap-8">
            {plan.topics.map((area, i) => {
              const subtopics = area.subtopics
                .map((sub) => ({ ...sub, concepts: sub.concepts.filter((c) => matchesFilter(c, filter) && matchesQuery(c, query)) }))
                .filter((sub) => sub.concepts.length)
              if (!subtopics.length) return null
              const { label, name } = splitTopic(area.name)
              const total = area.subtopics.reduce((n, sub) => n + sub.concepts.length, 0)
              return (
                <section key={area.name}>
                  <header className="mb-3 flex items-end justify-between gap-4 px-1">
                    <div className="flex items-start gap-3">
                      <span className="mt-[9px] size-2.5 shrink-0 rounded-full" style={{ background: areaColour(i) }} />
                      <div>
                        {label && <p className="font-mono text-[12px] text-ax-muted">{label}</p>}
                        <h2 className="text-[19px] font-semibold tracking-[-0.01em] text-ax-text">{name}</h2>
                      </div>
                    </div>
                    <p className="text-[12.5px] tabular-nums text-ax-muted">
                      {area.subtopics.length} subtopics · {total} concepts
                    </p>
                  </header>
                  <div className="grid gap-3">
                    {subtopics.map((sub) => (
                      <div key={sub.name} className="overflow-hidden rounded-2xl border border-ax-line bg-ax-surface">
                        <div className="flex items-baseline justify-between gap-3 border-b border-ax-line px-4 py-3">
                          <p className="text-[14px] font-medium text-ax-text">{sub.name}</p>
                          <span className="text-[12px] tabular-nums text-ax-muted">{sub.concepts.length}</span>
                        </div>
                        <ul>
                          {sub.concepts.map((c) => (
                            <ConceptRow key={c.name} concept={c} showDescriptors={showDescriptors} />
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
