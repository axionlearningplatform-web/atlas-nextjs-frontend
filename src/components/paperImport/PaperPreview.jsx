"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Check, Loader2, Pencil } from "lucide-react"
import useSWR from "swr"

import { AiUsage } from "@/components/bookletImport/AiUsage"
import { useLeaveGuard } from "@/components/bookletImport/LeaveGuard"
import { AdvancedPanel } from "@/components/paperImport/AdvancedPanel"
import { generateAnswers } from "@/components/bookletImport/SolutionPanel"
import { PaperQuestion } from "@/components/paperImport/PaperQuestion"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { answerState, isPending, plural } from "@/lib/bookletImport"
import fetcher from "@/lib/fetcher"
import { isEssayRoute, PAPER_DECISIONS, paperState, readSource, withDrawings } from "@/lib/paperImport"

async function call(url, body) {
  let response
  try {
    response = await fetch(url, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  } catch {
    throw new Error("The connection dropped. Try again.")
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : `The server returned HTTP ${response.status}.`)
  return data
}

async function submitQuestion(batchId, question, decisions) {
  try {
    const data = await call(`/api/questions/imports/${batchId}/submit/`, { question_id: question.id, decisions: withDrawings(question, decisions) })
    return data.status ? data : { status: "failed", errors: ["The server did not answer."] }
  } catch (failure) {
    // It may have been saved: sending it again is safe, because each question is only sent once.
    return { status: "failed", errors: [failure.message] }
  }
}

/** Edits are saved one after another, each on the version the last one returned. */
function useEdits(batch, mutate) {
  const queue = useRef(Promise.resolve(true))
  const revision = useRef(batch.revision || 0)
  const [saving, setSaving] = useState(0)

  const edit = useCallback((questionId, changes) => {
    setSaving((count) => count + 1)
    const job = queue.current.then(async () => {
      try {
        const data = await call(`/api/questions/papers/${batch.id}/edit/`, { revision: revision.current, question_id: questionId, changes })
        revision.current = data.revision
        await mutate((current) => current && ({
          ...current, revision: data.revision, summary: data.summary,
          questions: current.questions.map((question) => (question.id === questionId ? data.question : question)),
        }), { revalidate: false })
        return data
      } catch (failure) {
        const fresh = await mutate().catch(() => null)
        if (fresh) revision.current = fresh.revision || 0
        throw failure
      } finally {
        setSaving((count) => count - 1)
      }
    })
    queue.current = job.then(() => true, () => true)
    return job
  }, [batch.id, mutate])

  // split / join: the server answers with the whole import, and which questions replaced which.
  const reshape = useCallback((action, body) => {
    setSaving((count) => count + 1)
    const job = queue.current.then(async () => {
      try {
        const { replaced, ...data } = await call(`/api/questions/papers/${batch.id}/${action}/`, { revision: revision.current, ...body })
        revision.current = data.revision
        await mutate(data, { revalidate: false })
        return replaced || {}
      } catch (failure) {
        const fresh = await mutate().catch(() => null)
        if (fresh) revision.current = fresh.revision || 0
        throw failure
      } finally {
        setSaving((count) => count - 1)
      }
    })
    queue.current = job.then(() => true, () => true)
    return job
  }, [batch.id, mutate])

  const settled = useCallback(() => queue.current, [])
  return { edit, reshape, settled, saving: saving > 0, setRevision: (value) => { revision.current = value } }
}

function SourceLine({ batch, mutate, onRevision, locked }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(batch.source)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const read = readSource(editing ? value : batch.source)

  async function save() {
    setBusy(true)
    setProblem("")
    try {
      const data = await call(`/api/questions/papers/${batch.id}/source/`, { source: value })
      onRevision(data.revision)
      await mutate(data, { revalidate: false })
      setEditing(false)
    } catch (failure) {
      setProblem(failure.message)
    }
    setBusy(false)
  }

  if (editing) {
    return (
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Input aria-label="Source" className="h-10 w-64 rounded-[6px] border-ax-line/55 bg-ax-tint/[0.035] px-3 text-[14px] text-ax-text" maxLength={200} value={value} onChange={(event) => setValue(event.target.value)} />
          <Button className="h-10 rounded-[6px] bg-ax-text px-4 text-[13px] font-semibold text-ax-on-strong hover:bg-ax-text" disabled={busy || !value.trim()} type="button" onClick={save}>Save</Button>
          <Button className="h-10 rounded-[6px] border-ax-line-3/70 bg-transparent px-4 text-[13px] text-ax-text-2" type="button" variant="outline" onClick={() => { setEditing(false); setValue(batch.source) }}>Cancel</Button>
        </div>
        <p className={read.hint ? "text-[12px] text-ax-cream" : "text-[12px] text-ax-muted"}>{read.hint || (read.official ? `The official HSC paper, ${read.year}.` : `${read.name} trial, ${read.year}.`)}</p>
        {problem && <p className="text-[12px] text-ax-bad-soft" role="alert">{problem}</p>}
      </div>
    )
  }
  return (
    <div className="grid gap-1">
      <p className="flex flex-wrap items-center gap-2 text-[15px] text-ax-text">
        {batch.source}
        <span className="text-[12.5px] text-ax-muted">{read.official ? "Official HSC paper" : "School paper"}</span>
        {!locked && <button className="inline-flex min-h-8 items-center gap-1 text-[12.5px] text-ax-peri-soft underline-offset-4 hover:underline" type="button" onClick={() => setEditing(true)}><Pencil className="size-3" />Change</button>}
      </p>
      {read.hint && <p className="text-[12.5px] text-ax-cream">{read.hint} <button className="text-ax-peri-soft underline-offset-4 hover:underline" type="button" onClick={() => setEditing(true)}>Change the source</button></p>}
    </div>
  )
}

function Summary({ batch, mutate, onRevision, locked }) {
  const { summary, answers, paper } = batch
  const numbers = [
    ["Questions", summary.questions], ["Multiple choice", summary.mcq], ["Short answer", summary.saq], ["Essays", summary.essays],
    ["Diagrams", summary.diagrams], ["Pictures", summary.pictures], ["Tables", summary.tables], ["To check", summary.to_check],
  ].filter(([label, value]) => value || ["Questions", "Essays"].includes(label))
  const found = []
  if (answers.mode === "none") found.push("No answers were given.")
  else {
    found.push(`${answers.mcq_found} of ${answers.mcq_total} multiple choice answers found${paper.answers_how ? ` ${paper.answers_how}` : ""}.`)
    found.push(answers.guides_found ? `Marking guidelines for ${plural(answers.guides_found, "question or part", "questions and parts")}.` : "No marking guidelines were found.")
    if (answers.samples_skipped) found.push(`${plural(answers.samples_skipped, "page")} of scanned student answers left out.`)
  }
  return (
    <div className="grid gap-4">
      <div>
        <p className="break-words text-[13px] text-ax-muted">{batch.filename}</p>
        <SourceLine batch={batch} locked={locked} mutate={mutate} onRevision={onRevision} />
      </div>
      <dl className="flex flex-wrap gap-x-8 gap-y-4">
        {numbers.map(([label, value]) => (
          <div key={label}>
            <dd className="text-[26px] font-medium leading-none text-ax-text-hi">{value}</dd>
            <dt className="mt-1.5 text-[12px] text-ax-muted">{label}</dt>
          </div>
        ))}
      </dl>
      <p className="max-w-[75ch] text-[13px] text-ax-text-2">{found.join(" ")}</p>
      {batch.warnings?.map((warning) => <p className="text-[13px] text-ax-cream" key={warning}>{warning}</p>)}
    </div>
  )
}

async function saveScrape(batchId, picks, decisions) {
  try {
    await call(`/api/questions/imports/${batchId}/save/`, { picks, decisions })
    return ""
  } catch (failure) {
    return `The scrape could not be saved: ${failure.message.replace(/\.$/, "")}`
  }
}

const snapshot = (picks, decisions) => JSON.stringify({ picks, decisions })

/** A paper import: check each question, then send essays to the essay bank and the rest to moderation. */
export function PaperPreview({ batch, slug, mutate }) {
  const kept = batch.saved ? batch.progress || {} : {}
  const run = batch.advanced
  const checking = run?.status === "queued" || run?.status === "running"
  // After an advanced scrape every question starts selected: the teacher looks them over and sends.
  const [picks, setPicks] = useState(() => kept.picks || (run?.status === "done"
    ? Object.fromEntries(batch.questions.filter((question) => !question.entry_id && !question.essay_id).map((question) => [question.id, true]))
    : {}))
  const [decisions, setDecisions] = useState(kept.decisions || {})
  const [listed, setListed] = useState(Boolean(batch.saved))
  const [savedAs, setSavedAs] = useState(() => snapshot(kept.picks || {}, kept.decisions || {}))
  const [touched, setTouched] = useState(false)
  const [saveState, setSaveState] = useState("")
  const [saveProblem, setSaveProblem] = useState("")
  const [results, setResults] = useState({})
  const [progress, setProgress] = useState(null)
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState("")
  const stopRef = useRef(false)
  const { edit, reshape, settled, saving, setRevision } = useEdits(batch, mutate)
  const { data: answers, mutate: refreshAnswers } = useSWR(`/api/questions/imports/${batch.id}/solutions/`, fetcher, {
    refreshInterval: (latest) => (Object.values(latest?.jobs || {}).some(isPending) ? 4000 : 0),
  })
  const jobs = answers?.jobs

  // The check runs on the server: fetch the import again until it is done (the page then opens afresh).
  useEffect(() => {
    if (!checking) return undefined
    const timer = setInterval(() => { mutate() }, 5000)
    return () => clearInterval(timer)
  }, [checking, mutate])

  const retryAdvanced = useCallback(async () => {
    const data = await call(`/api/questions/papers/${batch.id}/advanced/`, {})
    await mutate(data, { revalidate: false })
  }, [batch.id, mutate])

  const onPick = useCallback((id, value) => setPicks((current) => ({ ...current, [id]: value })), [])
  const onDecide = useCallback((id, change) => setDecisions((current) => ({ ...current, [id]: { ...PAPER_DECISIONS, ...current[id], ...change } })), [])
  const onEdit = useCallback((id, changes) => { setTouched(true); return edit(id, changes) }, [edit])
  const onAnswered = useCallback(() => { setTouched(true); return refreshAnswers() }, [refreshAnswers])
  // The new questions start with the ticks and decisions of the question they came from.
  const onSplit = useCallback(async (questionId, groups) => {
    setTouched(true)
    const ids = (await reshape("split", { question_id: questionId, groups }))[questionId] || []
    const copy = (value) => (current) => (current[questionId] ? { ...current, ...Object.fromEntries(ids.map((id) => [id, value(current[questionId])])) } : current)
    setDecisions(copy((decided) => decided))
    setPicks(copy(() => true))
    await refreshAnswers()
  }, [reshape, refreshAnswers])
  const onJoin = useCallback(async (questionId) => {
    setTouched(true)
    await reshape("join", { question_id: questionId })
    await refreshAnswers()
  }, [reshape, refreshAnswers])

  const rows = useMemo(() => batch.questions.map((question) => {
    const result = results[question.id]
    const entry = result?.entry_id || question.entry_id
    const essay = result?.essay_id || question.essay_id
    const sent = entry || essay ? { entry, essay } : null
    return {
      question, sent, result, picked: Boolean(picks[question.id]) && !sent,
      state: paperState(question, decisions[question.id], sent),
      answer: isEssayRoute(question) ? null : answerState(decisions[question.id], jobs?.[question.id]),
    }
  }), [batch.questions, decisions, jobs, picks, results])

  const chosen = rows.filter((row) => row.picked && row.state === "ready")
  const essays = chosen.filter((row) => isEssayRoute(row.question))
  const questions = chosen.filter((row) => !isEssayRoute(row.question))
  const answered = questions.filter((row) => row.answer === "ready")
  const unwritten = jobs ? questions.filter((row) => ["missing", "failed", "outdated"].includes(row.answer)) : []
  const writing = questions.filter((row) => row.answer === "running").length
  const toReview = questions.filter((row) => ["needs_review", "mismatch"].includes(row.answer)).length
  const queue = [...essays, ...answered]
  const sentEssays = Object.values(results).filter((r) => r.status === "created" && r.essay_id).length
  const sentQuestions = Object.values(results).filter((r) => r.status === "created" && r.entry_id).length
  const failed = Object.values(results).filter((r) => r.status === "failed").length
  const finished = rows.length > 0 && rows.every((row) => row.sent)

  async function writeAnswers() {
    setStarting(true)
    setTouched(true)
    setStartError("")
    try {
      await settled()
      await generateAnswers(batch.id, unwritten.map(({ question }) => ({ question_id: question.id, decisions: decisions[question.id] || PAPER_DECISIONS })))
      await refreshAnswers()
    } catch (failure) {
      setStartError(failure.message)
    }
    setStarting(false)
  }

  async function send() {
    await settled()
    stopRef.current = false
    setTouched(true)
    setProgress({ done: 0, total: queue.length })
    for (let index = 0; index < queue.length && !stopRef.current; index += 1) {
      const { question } = queue[index]
      const result = await submitQuestion(batch.id, question, decisions[question.id])
      setResults((current) => ({ ...current, [question.id]: result }))
      setProgress({ done: index + 1, total: queue.length })
    }
    setProgress(null)
  }

  const current = snapshot(picks, decisions)
  const dirty = !finished && (listed ? current !== savedAs : touched || current !== snapshot({}, {}))

  async function saveNow() {
    setSaveState("saving")
    await settled()
    const problem = await saveScrape(batch.id, picks, decisions)
    setSaveProblem(problem)
    if (!problem) {
      setListed(true)
      setSavedAs(current)
      setTouched(false)
    }
    setSaveState(problem ? "failed" : "saved")
    return !problem
  }

  const { leave, dialog } = useLeaveGuard({ dirty, listed, onSave: saveNow })
  const locked = Boolean(progress) || finished || checking
  const sendLabel = [essays.length && `${plural(essays.length, "essay")} to the essay bank`, answered.length && `${answered.length} to moderation`].filter(Boolean).join(" and ")

  return (
    <div className="grid gap-8 pb-28">
      {dialog}
      {finished && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-ax-line bg-ax-surface px-5 py-4">
          <p className="flex items-center gap-2 text-[15px] font-medium text-ax-text"><Check className="size-4 text-ax-good" />Every question of this paper has been sent.</p>
          <Button className="h-10 rounded-[6px] bg-ax-text px-4 text-[13.5px] font-medium text-ax-page hover:bg-ax-text-max" type="button" onClick={() => leave(`/subjects/${slug}/essays`)}>Open the essay bank</Button>
        </div>
      )}
      <Summary batch={batch} locked={locked} mutate={mutate} onRevision={setRevision} />
      {!finished && <AdvancedPanel batch={batch} onRetry={retryAdvanced} />}

      {checking ? (
        <div>
          <Button className="h-10 rounded-[6px] border-ax-line-3/70 bg-transparent px-4 text-ax-text-2" type="button" variant="outline" onClick={() => leave(`/subjects/${slug}/scrape`)}>Back to scrapes</Button>
        </div>
      ) : (
        <>
          {batch.sections.map((section) => {
            const mine = rows.filter((row) => row.question.section_id === section.id)
            const open = mine.filter((row) => !row.sent && row.state !== "blocked")
            const all = open.length > 0 && open.every((row) => row.picked)
            return (
              <section className="grid gap-3" key={section.id}>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-[16.5px] font-semibold text-ax-text-a">{section.name}</h2>
                    <p className="mt-1 text-[13px] text-ax-muted">{plural(mine.length, "question")}{mine.some((row) => isEssayRoute(row.question)) ? ". Essays go to the essay bank." : ""}</p>
                  </div>
                  {open.length > 0 && (
                    <button className="h-9 text-[13px] text-ax-peri-soft underline-offset-4 hover:underline disabled:opacity-40" disabled={locked} type="button"
                      onClick={() => setPicks((current) => ({ ...current, ...Object.fromEntries(open.map((row) => [row.question.id, !all])) }))}>
                      {all ? "Deselect all" : "Select all"}
                    </button>
                  )}
                </div>
                {mine.map((row) => (
                  <PaperQuestion
                    answer={row.answer}
                    batchId={batch.id}
                    decisions={decisions[row.question.id]}
                    economics={Boolean(batch.economics)}
                    job={jobs?.[row.question.id]}
                    key={row.question.id}
                    locked={locked}
                    picked={row.picked}
                    question={row.question}
                    result={row.result}
                    saved={settled}
                    sent={row.sent}
                    slug={slug}
                    state={row.state}
                    onAnswered={onAnswered}
                    onDecide={onDecide}
                    onEdit={onEdit}
                    onJoin={onJoin}
                    onPick={onPick}
                    onSplit={onSplit}
                  />
                ))}
              </section>
            )
          })}

          <AiUsage usage={answers?.usage} />

          <div className="sticky bottom-3 z-20 rounded-[10px] border border-ax-line-3/70 bg-ax-surface px-4 py-3 shadow-2xl shadow-ax-shadow/50">
            {progress && (
              <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-ax-tint/[0.06]" role="progressbar" aria-label="Sending" aria-valuemax={progress.total} aria-valuemin={0} aria-valuenow={progress.done}>
                <div className="h-full rounded-full bg-ax-peri transition-[width]" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-ax-text-2" role="status">
                {progress
                  ? `Sending ${Math.min(progress.done + 1, progress.total)} of ${progress.total}`
                  : [
                      sentEssays && `${plural(sentEssays, "essay")} added to the essay bank`,
                      sentQuestions && `${plural(sentQuestions, "question")} sent to moderation`,
                      failed && `${failed} not sent`,
                      writing && `${plural(writing, "answer")} in progress`,
                      toReview && `${plural(toReview, "answer")} to review`,
                      unwritten.length && `${plural(unwritten.length, "selected question")} without answers`,
                      saving && "Saving changes",
                      startError,
                      saveState === "failed" && saveProblem,
                    ].filter(Boolean).join(". ") || (queue.length ? `Ready: ${sendLabel}` : "Select the questions you are happy with")}
              </p>
              <div className="flex flex-wrap gap-2">
                {progress ? (
                  <Button className="h-10 rounded-[6px] border-ax-line-3/70 bg-transparent px-4 text-ax-text-2" type="button" variant="outline" onClick={() => { stopRef.current = true }}>Stop</Button>
                ) : (
                  <>
                    <Button className="h-10 rounded-[6px] border-ax-line-3/70 bg-transparent px-4 text-ax-text-2" type="button" variant="outline" onClick={() => leave(`/subjects/${slug}/scrape`)}>Exit</Button>
                    {!finished && (
                      <Button className="h-10 rounded-[6px] border-ax-line-3/70 bg-transparent px-4 text-ax-text-2" disabled={saveState === "saving" || (listed && !dirty)} type="button" variant="outline" onClick={saveNow}>
                        {saveState === "saving" && <Loader2 className="size-4 animate-spin" />}
                        {listed && !dirty ? "Saved" : listed ? "Save progress" : "Save scrape"}
                      </Button>
                    )}
                    {unwritten.length > 0 && !finished && (
                      <Button className="h-10 rounded-[6px] border-ax-line-3/70 bg-transparent px-4 text-ax-peri-soft" disabled={starting} type="button" variant="outline" onClick={writeAnswers}>
                        Write {plural(unwritten.length, "answer")} with AI
                      </Button>
                    )}
                    <Button className="h-10 rounded-[6px] bg-ax-text px-5 font-semibold text-ax-on-strong hover:bg-ax-text" disabled={!queue.length || finished} type="button" onClick={send}>
                      Send {queue.length || ""}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
