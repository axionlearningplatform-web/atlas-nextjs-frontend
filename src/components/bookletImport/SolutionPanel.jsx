"use client"

import { createContext, useContext, useState } from "react"
import { Loader2 } from "lucide-react"
import useSWR from "swr"

import { MarkingCriteriaEditor, SolutionDiagrams } from "@/components/questionEditor/AnswerFields"
import { RichTextArea } from "@/components/questionEditor/RichTextArea"
import { AnswerSection } from "@/components/WorkedSolution"
import { Button } from "@/components/ui/button"
import { answerLabel, answerState, EMPTY_DECISIONS, openPoints, plural } from "@/lib/bookletImport"
import { criteriaPayload, syncCriteria } from "@/lib/solutions"

// The subject of the scrape, for the diagram tools in the answer editor (they are paid per subject).
export const ScrapeSubject = createContext(null)

const BUTTON = "h-10 rounded-[6px] border-ax-line-3/70 bg-transparent px-4 text-[13px] text-ax-text-2"

export async function post(batchId, action, body) {
  try {
    const response = await fetch(`/api/questions/imports/${batchId}/${action}/`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    const data = await response.json().catch(() => ({}))
    if (response.ok) return data
    throw new Error(typeof data.detail === "string" ? data.detail : `The server returned HTTP ${response.status}.`)
  } catch (error) {
    throw error instanceof TypeError ? new Error("The connection dropped. Try again.") : error
  }
}

export const generateAnswers = (batchId, items, force = false) => post(batchId, "generate", { items, force })

function editable(detail) {
  const marks = new Map(detail.sections.map((section) => [section.label, section.marks]))
  return {
    ...detail.content,
    sections: detail.content.sections.map((section) => ({
      ...section,
      marks: marks.get(section.label) || 0,
      marking_criteria: syncCriteria(marks.get(section.label), section.marking_criteria),
    })),
  }
}

function saved(draft) {
  return {
    version: draft.version,
    correct_option: draft.correct_option || "",
    sections: draft.sections.map((section) => ({
      label: section.label,
      sample_solution: section.sample_solution || "",
      solution_visuals: section.solution_visuals || [],
      marking_criteria: criteriaPayload(section.marking_criteria),
    })),
  }
}

function Editor({ question, draft, setDraft }) {
  const mcq = question.type === "mcq"
  const subjectId = useContext(ScrapeSubject)

  function update(index, change) {
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, position) => (position === index ? { ...section, ...change(section) } : section)),
    }))
  }

  return (
    <div className="grid gap-8">
      {mcq && (
        <fieldset>
          <legend className="mb-2 text-[13px] font-semibold text-ax-text-c">Correct answer</legend>
          <div className="flex flex-wrap gap-2">
            {question.options.map((option) => (
              <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-[6px] border border-ax-line-3/70 px-4 text-[14px] text-ax-text-d has-checked:border-ax-good/45 has-checked:bg-ax-good/10 has-checked:text-ax-good-soft" key={option.letter}>
                <input checked={draft.correct_option === option.letter} className="accent-ax-good" name={`correct-${question.id}`} type="radio" onChange={() => setDraft((current) => ({ ...current, correct_option: option.letter }))} />
                {option.letter}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {draft.sections.map((section, index) => (
        <section className="grid gap-4" key={section.label}>
          {section.label && <h4 className="text-[15px] font-semibold text-ax-text-b">Part {section.label}, {plural(section.marks, "mark")}</h4>}
          <div className="grid gap-2">
            <p className="text-[13px] font-semibold text-ax-text-2">{mcq ? "Explanation" : "Sample solution"}</p>
            <RichTextArea
              aria-label={mcq ? "Explanation" : `Sample solution ${section.label}`}
              className="min-h-[180px] p-4 text-[14px] leading-relaxed text-ax-text-b"
              toolbarHint="LaTeX"
              value={section.sample_solution || ""}
              onValueChange={(value) => update(index, () => ({ sample_solution: value }))}
            />
            <SolutionDiagrams
              subjectId={subjectId}
              text={section.sample_solution}
              visuals={section.solution_visuals || []}
              onChange={(visuals) => update(index, () => ({ solution_visuals: visuals }))}
              onTextChange={(change) => update(index, (current) => ({ sample_solution: change(current.sample_solution) }))}
            />
          </div>
          {!mcq && (
            <div className="grid gap-2">
              <p className="text-[13px] font-semibold text-ax-text-2">Marking criteria</p>
              <MarkingCriteriaEditor subjectId={subjectId} marks={section.marks} rows={section.marking_criteria} onChange={(rows) => update(index, () => ({ marking_criteria: rows }))} />
            </div>
          )}
        </section>
      ))}
    </div>
  )
}

const REQUEST_FIELD = "min-h-[84px] w-full rounded-[6px] border border-ax-line/70 bg-ax-tint/[0.035] px-3 py-2 text-[14px] leading-relaxed text-ax-text outline-none focus:border-ax-peri-2/40"

/** A change for the AI to make to the answer there is, instead of writing it again and hoping. */
function ChangeRequest({ sections, busy, onSend, onCancel }) {
  const [request, setRequest] = useState("")
  const [part, setPart] = useState("")
  const parts = sections.filter((section) => section.label)
  return (
    <div className="grid gap-3 rounded-[8px] border border-ax-peri/30 bg-ax-page px-4 py-3">
      <label className="grid gap-1.5">
        <span className="text-[13px] font-semibold text-ax-text-2">What should change?</span>
        <textarea
          autoFocus
          className={REQUEST_FIELD}
          maxLength={1500}
          placeholder="For example: add an AD/AS diagram showing the shift, mention the multiplier, or make the criteria name the policy lag."
          value={request}
          onChange={(event) => setRequest(event.target.value)}
        />
      </label>
      {parts.length > 1 && (
        <label className="flex flex-wrap items-center gap-2 text-[13px] text-ax-text-2">
          Change
          <select className="h-9 rounded-[6px] border border-ax-line/70 bg-ax-page px-2 text-[13px] text-ax-text" value={part} onChange={(event) => setPart(event.target.value)}>
            <option value="">every part</option>
            {parts.map((section) => <option key={section.label} value={section.label}>only part {section.label}</option>)}
          </select>
        </label>
      )}
      <p className="text-[12px] text-ax-muted">The AI rewrites this answer with your change and keeps the rest. It uses AI credits.</p>
      <div className="flex flex-wrap gap-2">
        <Button className="h-10 rounded-[6px] bg-ax-text px-4 text-[13px] font-semibold text-ax-on-strong hover:bg-ax-text" disabled={busy || request.trim().length < 3} type="button" onClick={() => onSend(request.trim(), part)}>
          {busy ? "Starting" : "Make the change"}
        </Button>
        <Button className={BUTTON} disabled={busy} type="button" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}

/** The solution and marking criteria (or explanation) of one imported question: read, correct, write again. */
export function SolutionPanel({ batchId, question, decisions = EMPTY_DECISIONS, job, locked, revisable = false, saved: changesSaved, onAnswered, onDecide }) {
  const [draft, setDraft] = useState(null)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState("")
  const [problem, setProblem] = useState("")
  const mcq = question.type === "mcq"
  const noun = mcq ? "explanation" : "solution and marking criteria"
  const waiting = openPoints(question, decisions).length > 0
  const state = answerState(decisions, job)

  // Alt text of the question's diagrams does not change its answer.
  const { marks, placements, acknowledged, correct_option } = decisions
  const body = { question_id: question.id, decisions }
  // A question changed a moment ago is asked about only once the server knows it.
  const ask = async (action, data) => {
    await changesSaved()
    return post(batchId, action, data)
  }
  const version = JSON.stringify([question.question_marks, question.stem, question.parts, question.options])
  const { data: detail, error, mutate } = useSWR(
    waiting || !job?.has_content ? null : ["import-solution", batchId, question.id, version, JSON.stringify([marks, placements, acknowledged, correct_option]), job?.updated_at || ""],
    () => ask("solution", { ...body, content: null }),
    { revalidateOnFocus: false, revalidateOnReconnect: false, keepPreviousData: true, shouldRetryOnError: false }
  )

  async function act(name, work) {
    setBusy(name)
    setProblem("")
    try {
      await work()
    } catch (failure) {
      setProblem(failure.message)
    }
    setBusy("")
  }

  function generate() {
    const replace = Boolean(job?.has_content)
    if (replace && !window.confirm(`Write this ${noun} again? The current version is replaced, and it uses AI credits.`)) return
    act("generate", async () => {
      await changesSaved()
      await generateAnswers(batchId, [body], Boolean(job))
      setDraft(null)
      await onAnswered()
    })
  }

  function revise(request, part) {
    act("revise", async () => {
      await changesSaved()
      await post(batchId, "revise", { ...body, request, part })
      setAsking(false)
      setDraft(null)
      await onAnswered()
    })
  }

  function save(content) {
    act("save", async () => {
      const next = await ask("solution", { ...body, content })
      // The teacher's version now decides which option is correct.
      if (correct_option && next.content.correct_option !== correct_option) onDecide({ correct_option: "" })
      await mutate(next, { revalidate: false })
      setDraft(null)
      await onAnswered()
    })
  }

  return (
    <section aria-label={mcq ? "Explanation" : "Solution and marking criteria"} className="grid min-w-0 gap-4 border-t border-ax-line/55 bg-ax-sidebar px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-ax-text-b">{mcq ? "Explanation" : "Solution and marking criteria"}</h3>
        <p className="flex items-center gap-2 text-[12px] text-ax-text-2" role="status">
          {state === "running" && <Loader2 className="size-3.5 animate-spin" />}
          {answerLabel(question, state)}{job?.manual && state === "ready" ? ", checked by a teacher" : ""}
        </p>
      </div>

      {waiting ? (
        <p className="text-[13px] text-ax-text">Settle the open points above first. The answer depends on them.</p>
      ) : (
        <>
          {job?.error && <p className="text-[13px] text-ax-text">{job.error}</p>}
          {job?.issues?.length > 0 && (
            <ul className="grid gap-1 rounded-[6px] border border-ax-line-strong bg-ax-raised px-4 py-3 text-[13px] text-ax-text">
              {job.issues.map((issue, index) => (
                <li key={index}>{issue.part_id && issue.part_id !== "question" ? `Part ${issue.part_id}: ` : ""}{issue.message}</li>
              ))}
            </ul>
          )}
          {state === "mismatch" && (
            <p className="flex flex-wrap items-center gap-3 text-[13px] text-ax-text">
              You chose option {correct_option}, but the explanation is for option {job.correct_option}.
              <button className="min-h-9 text-ax-peri-soft underline-offset-4 hover:underline" type="button" onClick={() => onDecide({ correct_option: "" })}>Use option {job.correct_option}</button>
            </p>
          )}
          {detail?.stale && state !== "running" && !job?.outdated && <p className="text-[13px] text-ax-text">The question changed after this was written. Write it again, or check it and save it as complete.</p>}

          {draft ? (
            <Editor draft={draft} question={question} setDraft={setDraft} />
          ) : detail && job?.has_content ? (
            <div className="grid gap-8">
              {mcq && <p className="text-[14px] font-semibold text-ax-good-soft">Correct answer: {detail.content.correct_option || "not chosen"}</p>}
              {detail.content.sections.map((section) => (
                <AnswerSection
                  criteria={section.marking_criteria}
                  key={section.label}
                  text={section.sample_solution}
                  title={section.label && `Part ${section.label}`}
                  visuals={section.solution_visuals}
                />
              ))}
            </div>
          ) : state === "running" && (
            <p className="text-[13px] text-ax-muted">This is being written. You can keep working on the other questions.</p>
          )}
          {!draft && detail?.request && job?.has_content && (
            <p className="text-[12px] text-ax-muted">{state === "running" ? "Making the change you asked for" : "Last change asked for"}: “{detail.request}”</p>
          )}
          {asking && !draft && detail && state !== "running" && (
            <ChangeRequest busy={busy === "revise"} sections={detail.sections} onCancel={() => setAsking(false)} onSend={revise} />
          )}

          {(problem || error) && <p className="rounded-[6px] border border-ax-bad/20 bg-ax-bad/10 px-4 py-2 text-[13px] text-ax-bad-pale" role="alert">{problem || error.message}</p>}

          <div className="flex flex-wrap items-center gap-2">
            {draft ? (
              <>
                <Button className="h-10 rounded-[6px] bg-ax-text px-4 text-[13px] font-semibold text-ax-on-strong hover:bg-ax-text" disabled={Boolean(busy) || locked} type="button" onClick={() => save(saved(draft))}>
                  {busy === "save" ? "Saving" : "Save as complete"}
                </Button>
                <Button className={BUTTON} disabled={Boolean(busy)} type="button" variant="outline" onClick={() => { setDraft(null); setProblem("") }}>Cancel</Button>
              </>
            ) : (
              <>
                {job?.has_content && (state === "needs_review" || state === "outdated" || state === "failed" || (state === "ready" && detail?.stale)) && (
                  <Button className={BUTTON} disabled={!detail || Boolean(busy) || locked} type="button" variant="outline" onClick={() => save(saved(editable(detail)))}>
                    {busy === "save" ? "Saving" : "I checked it, mark as complete"}
                  </Button>
                )}
                <Button className={BUTTON} disabled={Boolean(busy) || locked} type="button" variant="outline" onClick={() => act("open", async () => setDraft(editable(job?.has_content && detail ? detail : await ask("solution", { ...body, content: null }))))}>
                  {job?.has_content ? "Edit" : "Write it yourself"}
                </Button>
                {revisable && job?.has_content && detail && state !== "running" && !asking && (
                  <Button className={BUTTON} disabled={Boolean(busy) || locked} type="button" variant="outline" onClick={() => setAsking(true)}>Ask for changes</Button>
                )}
                {state !== "running" && (
                  <Button className={BUTTON} disabled={Boolean(busy) || locked} type="button" variant="outline" onClick={generate}>
                    {busy === "generate" ? "Starting" : job?.has_content ? "Write again with AI" : "Write with AI"}
                  </Button>
                )}
              </>
            )}
            {job?.tokens > 0 && <span className="text-[12px] text-ax-muted">{job.tokens.toLocaleString("en-AU")} tokens, US${job.cost.toFixed(4)}</span>}
          </div>
        </>
      )}
    </section>
  )
}
