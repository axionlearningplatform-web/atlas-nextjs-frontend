"use client"

import { useMemo, useState } from "react"
import { Layers, Loader2, Minus, Plus, Sparkles, X } from "lucide-react"

import { cn } from "@/lib/utils"

import * as Sets from "./sets"
import { FORMAT_SHORT, LEVEL_NAMES, LEVEL_SHORT, duration, money, spread } from "./shared"

const LEVEL_ORDER = ["foundational", "intermediate", "exam_practice", "challenge"]
const FORMAT_ORDER = ["mcq", "short", "multi"]
const LEVEL_HINTS = {
  foundational: "Recall one idea",
  intermediate: "Use one idea: clean and logical, nothing to overthink",
  exam_practice: "The typical HSC short answer standard",
  challenge: "A real twist, still inside the syllabus",
}

function Chip({ active, onClick, children, title }) {
  return (
    <button
      className={cn(
        "h-8 rounded-full border px-3 text-[12.5px] transition-colors",
        active ? "border-ax-peri bg-ax-peri/15 text-ax-text" : "border-ax-line text-ax-muted hover:border-ax-muted hover:text-ax-text",
      )}
      type="button"
      aria-pressed={active}
      title={title}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function Stepper({ value, min = 1, max, onChange, label }) {
  return (
    <div className="flex items-center rounded-md border border-ax-line">
      <button className="flex size-7 items-center justify-center text-ax-muted hover:text-ax-text disabled:opacity-40" type="button" aria-label={`Fewer ${label}`}
        disabled={value <= min} onClick={() => onChange(value - 1)}><Minus className="size-3.5" /></button>
      <span className="w-6 text-center text-[13px] tabular-nums text-ax-text">{value}</span>
      <button className="flex size-7 items-center justify-center text-ax-muted hover:text-ax-text disabled:opacity-40" type="button" aria-label={`More ${label}`}
        disabled={value >= max} onClick={() => onChange(value + 1)}><Plus className="size-3.5" /></button>
    </div>
  )
}

function SetCard({ set, number, many, active, limits, onChange, onActivate }) {
  const together = Sets.isTogether(set)
  const name = Sets.setName(set, number)
  const count = Sets.setCount(set, limits.per_set)
  return (
    <div
      className={cn("rounded-xl border bg-ax-page/60 p-3 transition-colors", many && active ? "border-ax-peri/60" : "border-ax-line", many && !active && "cursor-pointer hover:border-ax-muted")}
      onClick={many && !active ? onActivate : undefined}
    >
      <div className="flex items-center gap-2">
        <Layers className="size-3.5 shrink-0 text-ax-muted" />
        <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-ax-text">{name}</p>
        <span className="text-[11.5px] tabular-nums text-ax-muted">{set.items.length} dot point{set.items.length === 1 ? "" : "s"}</span>
        {many && active && <span className="text-[11px] text-ax-peri-soft">Adding here</span>}
        {many && (
          <button className="flex size-6 items-center justify-center rounded text-ax-muted hover:text-ax-text" type="button" aria-label={`Remove ${name}`}
            onClick={(event) => { event.stopPropagation(); onChange(Sets.removeSet) }}><X className="size-3.5" /></button>
        )}
      </div>

      {!set.items.length ? (
        <p className="mt-2 text-[12.5px] text-ax-muted">Tick dot points or a subtopic in Coverage to fill this set.</p>
      ) : (
        <>
          {set.items.length > 1 && (
            <div className="mt-3 grid grid-cols-2 rounded-lg border border-ax-line p-0.5 text-[12.5px]" role="radiogroup" aria-label={`How ${name} is written`}>
              {[[true, "Together"], [false, "Each on its own"]].map(([value, label]) => (
                <button key={label} type="button" role="radio" aria-checked={set.together === value}
                  className={cn("h-7 rounded-md transition-colors", set.together === value ? "bg-ax-raised text-ax-text" : "text-ax-muted hover:text-ax-text")}
                  onClick={(event) => { event.stopPropagation(); onChange((state) => Sets.update(state, set.id, { together: value })) }}>
                  {label}
                </button>
              ))}
            </div>
          )}

          {together ? (
            <>
              <ul className="mt-3 flex max-h-[132px] flex-wrap gap-1.5 overflow-y-auto">
                {set.items.map((item) => (
                  <li key={item.concept.id} className="inline-flex max-w-full items-center gap-1 rounded-full border border-ax-line py-0.5 pl-2.5 pr-1 text-[12px] text-ax-text-2">
                    <span className="truncate" title={item.concept.name}>{item.concept.name}</span>
                    <button className="flex size-4 items-center justify-center rounded-full text-ax-muted hover:text-ax-text" type="button" aria-label={`Remove ${item.concept.name}`}
                      onClick={(event) => { event.stopPropagation(); onChange((state) => Sets.removeConcept(state, item.concept.id)) }}><X className="size-3" /></button>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-[12.5px] text-ax-text-2">Questions for the whole set</p>
                <Stepper value={count} max={limits.per_set} label="questions" onChange={(value) => onChange((state) => Sets.update(state, set.id, { count: value }))} />
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-ax-muted">
                Planned as one area: a question may combine dot points, and a small one may be folded into another rather than tested alone.
              </p>
            </>
          ) : (
            <ul className="mt-3 grid max-h-[240px] gap-1.5 overflow-y-auto pr-1">
              {set.items.map((item) => (
                <li key={item.concept.id} className="flex items-center gap-2 rounded-lg border border-ax-line py-1.5 pl-3 pr-1.5">
                  <span className="min-w-0 flex-1 truncate text-[13px] text-ax-text" title={item.concept.name}>{item.concept.name}</span>
                  <Stepper value={item.count} max={limits.per_concept} label={`questions on ${item.concept.name}`}
                    onChange={(value) => onChange((state) => Sets.updateItem(state, set.id, item.concept.id, value))} />
                  <button className="flex size-7 items-center justify-center rounded-md text-ax-muted hover:bg-ax-tint/[0.06] hover:text-ax-text" type="button"
                    aria-label={`Remove ${item.concept.name}`} onClick={(event) => { event.stopPropagation(); onChange((state) => Sets.removeConcept(state, item.concept.id)) }}><X className="size-3.5" /></button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

function toggle(list, value, order) {
  const next = list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
  return order.filter((item) => next.includes(item))
}

/**
 * The batch being put together: sets of concepts (together, or each on its own), the levels and kinds to spread the
 * questions over, and a note to the writer. Shows what will be asked for, and what it costs, before anything starts.
 * `state` comes from ./sets; `onChange(fn)` applies one of its functions.
 */
export function BatchBuilder({ subjectId, options, state, onChange, onClear, onCreated }) {
  const available = options.levels.map((level) => level.value)
  const [levels, setLevels] = useState(() => ["exam_practice", "challenge"].filter((level) => available.includes(level)))
  const [formats, setFormats] = useState(FORMAT_ORDER)
  const [stimulus, setStimulus] = useState("auto")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")

  const limits = options.limits
  const perSet = limits.per_set || 20
  const chosenCount = state.sets.reduce((sum, set) => sum + set.items.length, 0)
  const total = Sets.total(state, perSet)
  const limit = limits.per_batch
  const mix = useMemo(() => {
    const counts = {}
    for (const target of Sets.targets(state, { levels, formats, stimulus: "auto" }, perSet)) {
      for (const [level, format] of spread(target.count * (target.together ? 1 : target.concept_ids.length), levels, formats)) {
        const key = `${level}|${format}`
        counts[key] = (counts[key] || 0) + 1
      }
    }
    return LEVEL_ORDER.flatMap((level) => FORMAT_ORDER.map((format) => ({ level, format, count: counts[`${level}|${format}`] || 0 }))).filter((row) => row.count)
  }, [state, levels, formats, perSet])
  const perQuestion = options.estimate.per_question
  const seconds = Math.ceil(total / Math.max(1, options.estimate.workers)) * options.estimate.seconds_per_question
  const ready = total > 0 && total <= limit && levels.length && formats.length && options.configured

  async function create() {
    setBusy(true)
    setProblem("")
    try {
      const response = await fetch(`/api/automation/${subjectId}/batches`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targets: Sets.targets(state, { levels, formats, stimulus }, perSet),
          note: note.trim(),
        }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) setProblem(body.detail || "The batch could not be started.")
      else {
        setNote("")
        onCreated?.(body)
      }
    } catch {
      setProblem("The server could not be reached. Nothing was started.")
    }
    setBusy(false)
  }

  return (
    <section aria-label="New batch" className="rounded-2xl border border-ax-line bg-ax-surface lg:sticky lg:top-6">
      <div className="flex items-center justify-between gap-4 border-b border-ax-line px-5 py-4">
        <div>
          <h2 className="text-[16px] font-semibold text-ax-text">New batch</h2>
          <p className="mt-0.5 text-[12.5px] text-ax-muted">Dot points ticked together form a set. Write a set as one area, or each dot point on its own.</p>
        </div>
        {chosenCount > 0 && (
          <button className="text-[12.5px] text-ax-muted underline-offset-4 hover:text-ax-text hover:underline" type="button" onClick={onClear}>Clear</button>
        )}
      </div>

      <div className="space-y-5 px-5 py-4">
        {!chosenCount ? (
          <p className="rounded-xl border border-dashed border-ax-line px-4 py-6 text-center text-[13px] leading-relaxed text-ax-muted">
            Tick dot points in Coverage, or a subtopic&apos;s box for all of it. They form a set you can write together or one by one.
          </p>
        ) : (
          <div className="grid gap-2">
            {state.sets.map((set, index) => (
              <SetCard key={set.id} set={set} number={index + 1} many={state.sets.length > 1} active={set.id === state.active}
                limits={{ ...limits, per_set: perSet }} onActivate={() => onChange((current) => Sets.activate(current, set.id))}
                onChange={(fn) => onChange(fn === Sets.removeSet ? (current) => Sets.removeSet(current, set.id) : fn)} />
            ))}
            {state.sets.find((set) => set.id === state.active)?.items.length > 0 && (
              <button className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-dashed border-ax-line text-[12.5px] text-ax-muted hover:border-ax-muted hover:text-ax-text"
                type="button" onClick={() => onChange(Sets.addSet)}>
                <Plus className="size-3.5" />Start another set
              </button>
            )}
          </div>
        )}

        <div>
          <p className="mb-2 text-[12px] font-medium uppercase tracking-[0.05em] text-ax-muted">Levels</p>
          <div className="flex flex-wrap gap-1.5">
            {options.levels.map((level) => (
              <Chip key={level.value} active={levels.includes(level.value)} title={LEVEL_HINTS[level.value]} onClick={() => setLevels(toggle(levels, level.value, LEVEL_ORDER))}>
                {level.label}
              </Chip>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[12px] font-medium uppercase tracking-[0.05em] text-ax-muted">Kinds</p>
          <div className="flex flex-wrap gap-1.5">
            {options.formats.map((format) => (
              <Chip key={format.value} active={formats.includes(format.value)} onClick={() => setFormats(toggle(formats, format.value, FORMAT_ORDER))}>
                {format.label}
              </Chip>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="mb-2 block text-[12px] font-medium uppercase tracking-[0.05em] text-ax-muted">Stimulus</span>
          <select
            className="h-9 w-full rounded-md border border-ax-line bg-ax-page px-2.5 text-[13px] text-ax-text focus:border-ax-peri focus:outline-none"
            value={stimulus}
            onChange={(event) => setStimulus(event.target.value)}
          >
            {options.stimuli.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="mb-2 block text-[12px] font-medium uppercase tracking-[0.05em] text-ax-muted">Note to the writer <span className="normal-case tracking-normal">(optional)</span></span>
          <textarea
            className="min-h-[68px] w-full resize-y rounded-md border border-ax-line bg-ax-page px-3 py-2 text-[13px] leading-relaxed text-ax-text placeholder:text-ax-muted focus:border-ax-peri focus:outline-none"
            maxLength={400}
            placeholder="For example: use a commodity-exporting economy, or avoid calculations."
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
      </div>

      <div className="border-t border-ax-line px-5 py-4">
        {total > 0 && (
          <>
            <div className="flex flex-wrap gap-1.5">
              {mix.map((row) => (
                <span key={`${row.level}-${row.format}`} className="rounded-md bg-ax-raised px-2 py-1 text-[11.5px] text-ax-text-2" title={`${row.count} ${LEVEL_NAMES[row.level]} ${FORMAT_SHORT[row.format]}`}>
                  <span className="tabular-nums text-ax-text">{row.count}</span> {LEVEL_SHORT[row.level]} · {FORMAT_SHORT[row.format]}
                </span>
              ))}
            </div>
            <p className="mt-3 text-[12.5px] text-ax-muted">
              About <span className="tabular-nums text-ax-text-2">{money(perQuestion * total)}</span> and {duration(seconds)} in all.
              {total > limit && <span className="text-ax-bad-soft"> A batch can have at most {limit} questions.</span>}
            </p>
          </>
        )}
        {!options.configured && <p className="mt-2 text-[12.5px] text-ax-bad-soft">AI is not configured on the server.</p>}
        {problem && <p className="mt-2 text-[12.5px] text-ax-bad-soft" role="alert">{problem}</p>}
        <button
          className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-ax-peri px-5 text-[14px] font-semibold text-ax-page transition-opacity hover:opacity-90 disabled:opacity-40"
          disabled={!ready || busy}
          type="button"
          onClick={create}
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {busy ? "Starting…" : total ? `Create ${total} question${total === 1 ? "" : "s"}` : "Create questions"}
        </button>
      </div>
    </section>
  )
}
