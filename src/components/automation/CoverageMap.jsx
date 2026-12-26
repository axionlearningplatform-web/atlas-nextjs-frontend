"use client"

import { useMemo, useState } from "react"
import { Check, ChevronDown, Minus, Search } from "lucide-react"

import { cn } from "@/lib/utils"

import { LEVEL_NAMES, LEVEL_SHORT } from "./shared"

const FILTERS = [
  { key: "all", label: "All concepts" },
  { key: "few", label: "Fewer than 3" },
  { key: "often", label: "Often examined" },
  { key: "no_ace", label: "No ACE yet" },
]

function shade(count) {
  if (!count) return "border border-dashed border-ax-line text-ax-muted/70"
  if (count < 3) return "bg-ax-peri/15 text-ax-text-2"
  if (count < 6) return "bg-ax-peri/35 text-ax-text"
  return "bg-ax-peri/60 text-ax-text-hi"
}

function matches(concept, filter, query) {
  if (query && !`${concept.name} ${concept.descriptor}`.toLowerCase().includes(query)) return false
  if (filter === "few") return concept.total < 3
  if (filter === "often") return concept.often_examined
  if (filter === "no_ace") return concept.ace === 0
  return true
}

function Box({ state }) {
  return (
    <span className={cn("flex size-4 shrink-0 items-center justify-center rounded border", state !== "none" ? "border-ax-peri bg-ax-peri text-ax-page" : "border-ax-line group-hover:border-ax-muted")}>
      {state === "all" && <Check className="size-3" strokeWidth={3} />}
      {state === "some" && <Minus className="size-3" strokeWidth={3} />}
    </span>
  )
}

/**
 * Every Layer 3 concept of the course with its questions counted by level, read fresh from the bank (papers, questions
 * written by hand and earlier ACE questions all count). A guide only: a small dot point may rightly have few questions.
 * A subtopic's or topic's box ticks all of its (shown) concepts at once. `selected` maps a concept to its set number.
 */
export function CoverageMap({ coverage, levels, selected, sets = 1, onToggle, onToggleMany }) {
  const [filter, setFilter] = useState("all")
  const [query, setQuery] = useState("")
  const [closed, setClosed] = useState(() => new Set())
  const needle = query.trim().toLowerCase()

  const topics = useMemo(
    () =>
      (coverage?.topics || [])
        .map((topic) => ({
          ...topic,
          subtopics: topic.subtopics
            .map((subtopic) => ({ ...subtopic, concepts: subtopic.concepts.filter((c) => matches(c, filter, needle)) }))
            .filter((subtopic) => subtopic.concepts.length),
        }))
        .filter((topic) => topic.subtopics.length),
    [coverage, filter, needle],
  )
  const shownLevels = levels.map((level) => level.value)

  const withPlace = (concept, subtopic) => ({ ...concept, subtopic: subtopic.name })
  function boxState(concepts) {
    const ticked = concepts.filter((concept) => selected.has(concept.id)).length
    return ticked === 0 ? "none" : ticked === concepts.length ? "all" : "some"
  }

  function toggleTopic(id) {
    const next = new Set(closed)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setClosed(next)
  }

  return (
    <section aria-label="Coverage" className="min-w-0 rounded-2xl border border-ax-line bg-ax-surface">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-ax-line px-5 py-4">
        <div>
          <h2 className="text-[16px] font-semibold text-ax-text">Coverage</h2>
          <p className="mt-0.5 max-w-[60ch] text-[12.5px] text-ax-muted">
            Questions in the bank for each concept, by level. Some dot points are small by nature, so use this as a guide. Tick dot points, or a whole subtopic, to write for.
          </p>
        </div>
        <label className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ax-muted" />
          <input
            className="h-8 w-52 rounded-md border border-ax-line bg-ax-page pl-8 pr-2 text-[13px] text-ax-text placeholder:text-ax-muted focus:border-ax-peri focus:outline-none"
            placeholder="Find a concept"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-ax-line p-1">
          {FILTERS.map((option) => (
            <button
              key={option.key}
              className={cn("h-7 rounded-md px-2.5 text-[12.5px] transition-colors", filter === option.key ? "bg-ax-raised text-ax-text" : "text-ax-muted hover:text-ax-text")}
              type="button"
              onClick={() => setFilter(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="text-[12px] text-ax-muted tabular-nums">
          {coverage?.questions ?? 0} questions · {coverage?.from_papers ?? 0} from papers · {coverage?.ace ?? 0} ACE
        </p>
      </div>

      <div className="px-2 pb-3 pt-2">
        {!topics.length && <p className="px-3 py-8 text-center text-[13px] text-ax-muted">No concepts match.</p>}
        {topics.map((topic) => {
          const open = !closed.has(topic.id)
          const topicConcepts = topic.subtopics.flatMap((subtopic) => subtopic.concepts.map((concept) => withPlace(concept, subtopic)))
          return (
            <div key={topic.id} className="mt-1">
              <div className="flex items-center gap-1 rounded-md pl-1 hover:bg-ax-tint/[0.04]">
                <button
                  className="group flex size-8 items-center justify-center"
                  type="button"
                  aria-label={`Choose every concept in ${topic.name}`}
                  title="Tick every concept in this topic"
                  onClick={() => onToggleMany(topicConcepts)}
                >
                  <Box state={boxState(topicConcepts)} />
                </button>
                <button className="flex flex-1 items-center gap-2 py-2 pr-3 text-left" type="button" aria-expanded={open} onClick={() => toggleTopic(topic.id)}>
                  <ChevronDown className={cn("size-4 text-ax-muted transition-transform", !open && "-rotate-90")} />
                  <span className="text-[13px] font-semibold uppercase tracking-[0.05em] text-ax-text-2">{topic.name}</span>
                </button>
              </div>
              {open && topic.subtopics.map((subtopic) => (
                <div key={subtopic.id} className="mb-2">
                  <div className="grid grid-cols-[1fr_auto] items-end gap-4 px-3 pb-1 pt-2">
                    <button
                      className="group flex min-w-0 items-center gap-3 text-left"
                      type="button"
                      title="Tick every concept in this subtopic"
                      onClick={() => onToggleMany(subtopic.concepts.map((concept) => withPlace(concept, subtopic)))}
                    >
                      <Box state={boxState(subtopic.concepts)} />
                      <span className="truncate text-[12.5px] font-medium text-ax-muted group-hover:text-ax-text-2">{subtopic.name}</span>
                    </button>
                    <div className="flex items-center gap-1 pr-[78px] text-[10.5px] font-medium text-ax-muted" aria-hidden>
                      {shownLevels.map((level) => <span key={level} className="w-8 text-center" title={LEVEL_NAMES[level]}>{LEVEL_SHORT[level]}</span>)}
                    </div>
                  </div>
                  <ul className="grid gap-0.5">
                    {subtopic.concepts.map((concept) => {
                      const chosen = selected.has(concept.id)
                      const setNumber = selected.get(concept.id)
                      return (
                        <li key={concept.id}>
                          <button
                            className={cn(
                              "group grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors",
                              chosen ? "bg-ax-peri/[0.09] ring-1 ring-ax-peri/40" : "hover:bg-ax-tint/[0.04]",
                            )}
                            type="button"
                            aria-pressed={chosen}
                            title={concept.descriptor || concept.name}
                            onClick={() => onToggle(withPlace(concept, subtopic))}
                          >
                            <Box state={chosen ? "all" : "none"} />
                            <span className="min-w-0">
                              <span className="block truncate text-[13.5px] text-ax-text">{concept.name}</span>
                              <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-ax-muted">
                                <span className="tabular-nums">{concept.total} question{concept.total === 1 ? "" : "s"}</span>
                                {chosen && sets > 1 && <span className="rounded bg-ax-peri/20 px-1.5 text-[10.5px] font-medium text-ax-text-2">Set {setNumber}</span>}
                                {concept.often_examined && <span className="inline-flex items-center gap-1 text-ax-cream"><span className="size-1.5 rounded-full bg-ax-gold" aria-hidden />Often examined</span>}
                                {concept.waiting > 0 && <span className="text-ax-peri-soft">{concept.waiting} being written</span>}
                              </span>
                            </span>
                            <span className="flex items-center gap-1">
                              {shownLevels.map((level) => (
                                <span
                                  key={level}
                                  className={cn("flex h-7 w-8 items-center justify-center rounded-md text-[12px] tabular-nums", shade(concept.levels[level]))}
                                  title={`${concept.levels[level]} ${LEVEL_NAMES[level]}`}
                                >
                                  {concept.levels[level] || "·"}
                                </span>
                              ))}
                              <span className="ml-2 w-[70px] text-right text-[12px] tabular-nums text-ax-muted" title="ACE questions on this concept">
                                <span className={cn(concept.ace ? "text-ax-text-2" : "")}>{concept.ace}</span> ACE
                              </span>
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )
        })}
      </div>
    </section>
  )
}
