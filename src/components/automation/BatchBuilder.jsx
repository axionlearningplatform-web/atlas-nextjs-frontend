"use client"

import { useMemo, useState } from "react"
import { Loader2, Minus, Plus, Sparkles, X } from "lucide-react"

import { cn } from "@/lib/utils"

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

function toggle(list, value, order) {
  const next = list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
  return order.filter((item) => next.includes(item))
}

/**
 * The batch being put together: the chosen concepts with how many questions each, the levels and kinds to spread them
 * over, and a note to the writer. Shows exactly what will be asked for, and what it costs, before anything starts.
 */
export function BatchBuilder({ subjectId, options, chosen, onCount, onRemove, onClear, onCreated }) {
  const available = options.levels.map((level) => level.value)
  const [levels, setLevels] = useState(() => ["exam_practice", "challenge"].filter((level) => available.includes(level)))
  const [formats, setFormats] = useState(FORMAT_ORDER)
  const [stimulus, setStimulus] = useState("auto")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")

  const concepts = useMemo(() => [...chosen.values()], [chosen])
  const total = concepts.reduce((sum, item) => sum + item.count, 0)
  const limit = options.limits.per_batch
  const mix = useMemo(() => {
    const counts = {}
    for (const item of concepts) {
      for (const [level, format] of spread(item.count, levels, formats)) {
        const key = `${level}|${format}`
        counts[key] = (counts[key] || 0) + 1
      }
    }
    return LEVEL_ORDER.flatMap((level) => FORMAT_ORDER.map((format) => ({ level, format, count: counts[`${level}|${format}`] || 0 }))).filter((row) => row.count)
  }, [concepts, levels, formats])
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
          targets: concepts.map((item) => ({ concept_id: item.concept.id, count: item.count, levels, formats, stimulus })),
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
          <p className="mt-0.5 text-[12.5px] text-ax-muted">Questions for each concept are planned together, so no two are alike.</p>
        </div>
        {concepts.length > 0 && (
          <button className="text-[12.5px] text-ax-muted underline-offset-4 hover:text-ax-text hover:underline" type="button" onClick={onClear}>Clear</button>
        )}
      </div>

      <div className="space-y-5 px-5 py-4">
        {!concepts.length ? (
          <p className="rounded-xl border border-dashed border-ax-line px-4 py-6 text-center text-[13px] leading-relaxed text-ax-muted">
            Choose concepts from Coverage. Each one gets its own questions.
          </p>
        ) : (
          <ul className="grid max-h-[280px] gap-1.5 overflow-y-auto pr-1">
            {concepts.map((item) => (
              <li key={item.concept.id} className="flex items-center gap-2 rounded-lg border border-ax-line bg-ax-page/60 py-1.5 pl-3 pr-1.5">
                <span className="min-w-0 flex-1 truncate text-[13px] text-ax-text" title={item.concept.name}>{item.concept.name}</span>
                <div className="flex items-center rounded-md border border-ax-line">
                  <button className="flex size-7 items-center justify-center text-ax-muted hover:text-ax-text disabled:opacity-40" type="button" aria-label="Fewer"
                    disabled={item.count <= 1} onClick={() => onCount(item.concept.id, item.count - 1)}><Minus className="size-3.5" /></button>
                  <span className="w-6 text-center text-[13px] tabular-nums text-ax-text">{item.count}</span>
                  <button className="flex size-7 items-center justify-center text-ax-muted hover:text-ax-text disabled:opacity-40" type="button" aria-label="More"
                    disabled={item.count >= options.limits.per_concept} onClick={() => onCount(item.concept.id, item.count + 1)}><Plus className="size-3.5" /></button>
                </div>
                <button className="flex size-7 items-center justify-center rounded-md text-ax-muted hover:bg-ax-tint/[0.06] hover:text-ax-text" type="button"
                  aria-label={`Remove ${item.concept.name}`} onClick={() => onRemove(item.concept.id)}><X className="size-3.5" /></button>
              </li>
            ))}
          </ul>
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
