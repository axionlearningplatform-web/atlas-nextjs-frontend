"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { Loader2, Undo2 } from "lucide-react"
import useSWR from "swr"

import { AiUsage } from "@/components/bookletImport/AiUsage"
import { ImportForm } from "@/components/bookletImport/ImportForm"
import { ImportQuestion } from "@/components/bookletImport/ImportQuestion"
import { ImportReport } from "@/components/bookletImport/ImportReport"
import { useLeaveGuard } from "@/components/bookletImport/LeaveGuard"
import { SavedScrapes } from "@/components/bookletImport/SavedScrapes"
import { generateAnswers, ScrapeSubject } from "@/components/bookletImport/SolutionPanel"
import { useArrange } from "@/components/bookletImport/useArrange"
import { PaperForm } from "@/components/paperImport/PaperForm"
import { PaperPreview } from "@/components/paperImport/PaperPreview"
import { Button } from "@/components/ui/button"
import { answerState, EMPTY_DECISIONS, isPending, plural, questionState } from "@/lib/bookletImport"
import fetcher from "@/lib/fetcher"
import { ACE_BOOKLET, PAPER_PDF, scraperFor } from "@/lib/scrapers"

async function submitQuestion(batchId, question, decisions) {
  try {
    const response = await fetch(`/api/questions/imports/${batchId}/submit/`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question_id: question.id, decisions }),
    })
    const data = await response.json().catch(() => ({}))
    if (response.ok && data.status) return data
    return { status: "failed", errors: [data.detail || `The server returned HTTP ${response.status}.`] }
  } catch {
    // It may have been saved: sending it again is safe, because each question is only created once.
    return { status: "failed", errors: ["The connection dropped. Send it again; it will not be created twice."] }
  }
}

function Summary({ batch }) {
  const { metadata, summary } = batch
  const facts = [
    metadata.subject,
    metadata.topic,
    metadata.term && `Term ${metadata.term}`,
    metadata.week && `Week ${metadata.week}`,
  ].filter(Boolean)
  const chosen = Object.fromEntries(Object.entries(summary.selected).map(([key, value]) => [key, value + (summary.other?.[key] || 0)]))
  const numbers = [
    ["Questions", chosen.questions],
    ["Parts", chosen.parts],
    ["Subparts", chosen.subparts],
    ["Multiple choice", chosen.mcq],
    ["Diagrams", chosen.diagrams],
    ["Missing marks", chosen.missing_marks],
    ["To check", chosen.needs_review + chosen.failed],
  ].filter(([label, value]) => value || ["Questions", "Parts", "Diagrams"].includes(label))
  return (
    <div>
      <p className="break-words text-[14px] text-ax-text-d">{batch.filename}</p>
      <p className="mt-1 text-[13px] text-ax-muted">{facts.length ? `${facts.join(" · ")} · ` : ""}Source: {batch.source}</p>
      <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-4">
        {numbers.map(([label, value]) => (
          <div key={label}>
            <dd className="text-[26px] font-medium leading-none text-ax-text-hi">{value}</dd>
            <dt className="mt-1.5 text-[12px] text-ax-muted">{label}</dt>
          </div>
        ))}
      </dl>
      <p className="mt-5 max-w-[70ch] text-[13px] text-ax-muted">
        {[
          summary.examples_skipped > 0 && `Left out ${plural(summary.examples_skipped, "worked example")}.`,
          summary.diagrams_not_imported > 0 && `Left out ${plural(summary.diagrams_not_imported, "diagram")} that ${summary.diagrams_not_imported === 1 ? "is" : "are"} not in a question.`,
          summary.empty_files.length > 0 && `No questions in ${summary.empty_files.join(" or ")}.`,
        ].filter(Boolean).join(" ")}
      </p>
    </div>
  )
}

// "" when saved; otherwise a sentence saying what went wrong.
async function saveScrape(batchId, picks, decisions) {
  try {
    const response = await fetch(`/api/questions/imports/${batchId}/save/`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ picks, decisions }),
    })
    if (response.ok) return ""
    if (response.status === 401) return "The scrape could not be saved: you are signed out. Sign in again in a new tab, then save"
    const data = await response.json().catch(() => ({}))
    return `The scrape could not be saved${typeof data?.detail === "string" ? `: ${data.detail.replace(/\.$/, "")}` : ""}`
  } catch {
    return "The scrape could not be saved: the server could not be reached"
  }
}

const snapshot = (picks, decisions) => JSON.stringify({ picks, decisions })
const NOTHING = snapshot({}, {})

const shorten = (text) => text.replace(/\s+/g, " ").trim().slice(0, 70)

function Preview({ batch, slug, mutate }) {
  // A saved scrape opens where it was saved; otherwise nothing is chosen until a teacher has looked at it.
  const kept = batch.saved ? batch.progress || {} : {}
  const [picks, setPicks] = useState(kept.picks || {}) // question id -> bool
  const [decisions, setDecisions] = useState(kept.decisions || {})
  // Saving keeps the scrape on the list. Splits and answers are stored as they happen; what saving
  // adds is the ticks and decisions, so for a saved scrape only those can be unsaved.
  const [listed, setListed] = useState(Boolean(batch.saved))
  const [savedAs, setSavedAs] = useState(() => (batch.saved ? snapshot(kept.picks || {}, kept.decisions || {}) : NOTHING))
  const [touched, setTouched] = useState(false) // an unsaved scrape had splits, answers or sends
  const [saveState, setSaveState] = useState("") // "" | "saving" | "saved" | "failed"
  const [saveProblem, setSaveProblem] = useState("")
  const [editing, setEditing] = useState(null) // id of the question being changed
  const [fresh, setFresh] = useState(() => new Set()) // made by a split just now, so shown open
  const [history, setHistory] = useState([]) // what undo goes back to
  const [notice, setNotice] = useState(null) // {message, without}
  const [results, setResults] = useState({})
  const [progress, setProgress] = useState(null) // {done, total}
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState("")
  const stopRef = useRef(false)
  // Answers are written in the background; only their states are fetched again, while any is being written.
  const { data: answers, error: answersError, mutate: refreshAnswers } = useSWR(`/api/questions/imports/${batch.id}/solutions/`, fetcher, {
    refreshInterval: (latest) => (Object.values(latest?.jobs || {}).some(isPending) ? 4000 : 0),
  })
  const jobs = answers?.jobs

  const onFailed = useCallback(() => {
    setHistory([])
    setNotice(null)
    setEditing(null)
  }, [])
  const { change, restore, saving, error: saveError, settled: saved } = useArrange(batch, mutate, onFailed)
  const questionsRef = useRef(batch.questions)
  const decisionsRef = useRef(decisions)
  useEffect(() => {
    questionsRef.current = batch.questions
    decisionsRef.current = decisions
  })

  const forget = useCallback((ids, back = {}) => {
    setDecisions((current) => ({ ...Object.fromEntries(Object.entries(current).filter(([id]) => !ids.includes(id))), ...back }))
  }, [])

  // Answers of changed questions may no longer count: ask for their states once the change is saved.
  const refreshAfter = useCallback((job) => { job.then((data) => data && refreshAnswers()) }, [refreshAnswers])

  const onArrange = useCallback((operation) => {
    const { replace, next, message, without } = operation
    const before = questionsRef.current.filter((question) => replace.includes(question.id))
    const typed = Object.fromEntries(replace.filter((id) => decisionsRef.current[id]).map((id) => [id, decisionsRef.current[id]]))
    const made = next.filter((question) => !replace.includes(question.id)).map((question) => question.id)
    setHistory((current) => [...current.slice(-49), { before, typed, after: next.map((question) => question.id) }])
    setNotice({ message, without })
    setFresh((current) => new Set([...current, ...made]))
    setTouched(true)
    if (next.length > 2) setEditing(null) // split completely: there is nothing left to take apart
    forget(replace)
    refreshAfter(change(replace, next))
  }, [change, forget, refreshAfter])

  function undo() {
    const last = history[history.length - 1]
    if (!last) return
    setHistory(history.slice(0, -1))
    setTouched(true)
    setNotice(history.length > 1 ? { message: "Undone." } : null)
    forget(last.after, last.typed)
    refreshAfter(change(last.after, last.before.map((question) => ({ ...question, from: last.after }))))
  }

  /** The same split, without the copies of the shared stem. Undo still goes back to before the split. */
  function leaveStemOut() {
    const last = history[history.length - 1]
    const { next } = notice.without
    setHistory([...history.slice(0, -1), { ...last, after: next.map((question) => question.id) }])
    setFresh((current) => new Set([...current, ...next.map((question) => question.id)]))
    setNotice({ message: notice.without.message })
    refreshAfter(change(last.after, next.map((question) => ({ ...question, from: last.after }))))
  }

  const onRestore = useCallback((id) => {
    setEditing(null)
    setTouched(true)
    const job = restore(id)
    job.then((data) => {
      if (!data) return
      // Undo would put back questions that share content with these, so the history ends here.
      setHistory([])
      setNotice({ message: `Back to how the booklet had ${data.questions.length === 1 ? "it" : "them"}.` })
      forget(data.removed)
    })
    refreshAfter(job)
  }, [forget, refreshAfter, restore])

  const onPick = useCallback((id, value) => setPicks((current) => ({ ...current, [id]: value })), [])
  const onDecide = useCallback((id, change) => {
    setDecisions((current) => ({ ...current, [id]: { ...EMPTY_DECISIONS, ...current[id], ...change } }))
  }, [])

  const rows = useMemo(() => batch.questions.map((question) => {
    const entryId = results[question.id]?.entry_id || question.entry_id
    return {
      question,
      entryId,
      picked: picks[question.id] ?? false,
      state: questionState(question, decisions[question.id], entryId),
      answer: answerState(decisions[question.id], jobs?.[question.id]),
    }
  }), [batch.questions, decisions, jobs, picks, results])

  const settled = rows.filter((row) => row.picked && row.state === "ready" && row.question.id !== editing)
  const queue = settled.filter((row) => row.answer === "ready")
  const writing = settled.filter((row) => row.answer === "running").length
  const toReview = settled.filter((row) => row.answer === "needs_review" || row.answer === "mismatch").length
  const unwritten = jobs ? settled.filter((row) => ["missing", "failed", "outdated"].includes(row.answer)) : []
  const waiting = rows.filter((row) => row.picked && row.state === "needs_decision").length
  const created = Object.values(results).filter((result) => result.status === "created").length
  const failed = Object.values(results).filter((result) => result.status === "failed").length

  const open = editing ? rows.find((row) => row.question.id === editing) : null
  // Where a part of the question being changed can go, and the question it can be joined with.
  const others = useMemo(() => (!open || open.question.type !== "saq" ? [] : rows
    .filter((row) => row !== open && row.question.type === "saq" && !row.entryId && !isPending(jobs?.[row.question.id]))
    .map((row) => ({
      question: row.question,
      decisions: decisions[row.question.id],
      label: `${row.question.title.replace(/, question [\d.]+$/, "")}, ${row.question.number}: ${shorten(row.question.stem.text || row.question.parts[0]?.text || row.question.parts[0]?.subparts[0]?.text || "Diagram only")}`,
    }))), [decisions, jobs, open, rows])
  const following = open && rows[rows.indexOf(open) + 1]
  const nextOne = following?.question.section_id === open?.question.section_id ? others.find((item) => item.question === following?.question) : undefined

  const onAnswered = useCallback(() => {
    setTouched(true)
    return refreshAnswers()
  }, [refreshAnswers])

  async function writeAnswers() {
    setStarting(true)
    setTouched(true)
    setStartError("")
    try {
      if (saving && !await saved()) throw new Error("A change was not saved. Check the questions and try again.")
      const items = unwritten.map(({ question }) => ({ question_id: question.id, decisions: decisions[question.id] || EMPTY_DECISIONS }))
      await generateAnswers(batch.id, items)
      await refreshAnswers()
    } catch (failure) {
      setStartError(failure.message)
    }
    setStarting(false)
  }

  async function send() {
    if (saving && !await saved()) return
    stopRef.current = false
    setTouched(true)
    setProgress({ done: 0, total: queue.length })
    for (let index = 0; index < queue.length && !stopRef.current; index += 1) {
      const { question } = queue[index]
      const result = await submitQuestion(batch.id, question, decisions[question.id] || EMPTY_DECISIONS)
      setResults((current) => ({ ...current, [question.id]: result }))
      setProgress({ done: index + 1, total: queue.length })
    }
    setProgress(null)
  }

  const current = snapshot(picks, decisions)
  const finished = rows.length > 0 && rows.every((row) => row.entryId)
  const dirty = !finished && (listed ? current !== savedAs : touched || current !== NOTHING)

  async function saveNow() {
    setSaveState("saving")
    if (saving && !await saved()) {
      setSaveState("failed")
      return false
    }
    const problem = await saveScrape(batch.id, picks, decisions)
    const ok = !problem
    setSaveProblem(problem)
    if (ok) {
      setListed(true)
      setSavedAs(current)
      setTouched(false)
    }
    setSaveState(ok ? "saved" : "failed")
    return ok
  }

  const { leave, dialog } = useLeaveGuard({ dirty, listed, onSave: saveNow })
  const exit = () => leave(`/subjects/${slug}/scrape`)

  return (
    <div className="grid gap-8 pb-28">
      {dialog}
      {finished && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-ax-line bg-ax-surface px-5 py-4">
          <div>
            <p className="flex items-center gap-2 text-[15px] font-medium text-ax-text"><span className="size-1.5 rounded-full bg-ax-good" aria-hidden />Every question from this booklet is in moderation.</p>
            <p className="mt-1 text-[13px] text-ax-muted">This scrape is closed. Make further changes in moderation.</p>
          </div>
          <Button className="h-10 rounded-xl border-ax-text bg-ax-text px-4 text-[13.5px] font-medium text-ax-page hover:bg-ax-text-max" type="button" onClick={exit}>
            Back to scrapes
          </Button>
        </div>
      )}
      <Summary batch={batch} />
      <ImportReport batch={batch} />

      {batch.sections.map((section) => {
        const mine = rows.filter((row) => row.question.section_id === section.id)
        const open = mine.filter((row) => row.state === "ready" || row.state === "needs_decision")
        const parts = mine.reduce((sum, row) => sum + row.question.parts_in_source, 0)
        const all = open.length > 0 && open.every((row) => row.picked)
        return (
          <section className="grid gap-3" key={section.id}>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-[16.5px] text-ax-text-a font-semibold">{section.name}</h2>
                <p className="mt-1 text-[13px] text-ax-muted">
                  {mine.length ? `${plural(mine.length, "question")}, ${plural(parts, "part")}` : "No questions in this file"}
                </p>
                {mine[0]?.question.context.length > 0 && (
                  <p className="mt-1 text-[12px] text-ax-muted">Topic: {mine[0].question.context.join(", ")}</p>
                )}
              </div>
              {open.length > 0 && (
                <button
                  className="h-9 text-[13px] text-ax-peri-soft underline-offset-4 hover:underline disabled:opacity-40"
                  disabled={Boolean(progress) || finished}
                  type="button"
                  onClick={() => setPicks((current) => ({ ...current, ...Object.fromEntries(open.map((row) => [row.question.id, !all])) }))}
                >
                  {all ? "Deselect all" : "Select all"}
                </button>
              )}
            </div>
            {mine.map(({ question, entryId, picked }) => (
              <ImportQuestion
                batchId={batch.id}
                decisions={decisions[question.id]}
                editing={editing === question.id}
                entryId={entryId}
                fresh={fresh.has(question.id)}
                next={editing === question.id ? nextOne : undefined}
                targets={editing === question.id ? others : undefined}
                job={jobs?.[question.id]}
                key={question.id}
                locked={Boolean(progress) || finished}
                picked={picked}
                question={question}
                result={results[question.id]}
                slug={slug}
                onAnswered={onAnswered}
                onArrange={onArrange}
                onEdit={setEditing}
                onRestore={onRestore}
                saved={saved}
                onDecide={onDecide}
                onPick={onPick}
              />
            ))}
          </section>
        )
      })}

      <AiUsage usage={answers?.usage} />

      <div className="sticky bottom-3 z-20 rounded-[10px] border border-ax-line-3/70 bg-ax-surface px-4 py-3 shadow-2xl shadow-ax-shadow/50">
        {progress && (
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-ax-tint/[0.06]" role="progressbar" aria-label="Sending questions" aria-valuemax={progress.total} aria-valuemin={0} aria-valuenow={progress.done}>
            <div className="h-full rounded-full bg-ax-peri transition-[width]" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
        )}
        {!progress && (saveError || notice) && (
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-ax-line/55 pb-3 text-[13px]">
            <p className={saveError ? "text-ax-bad-soft" : "text-ax-text-c"} role={saveError ? "alert" : "status"}>{saveError || notice.message}</p>
            {!saveError && notice.without && (
              <button className="min-h-9 text-ax-peri-soft underline-offset-4 hover:underline" type="button" onClick={leaveStemOut}>Leave the stem out</button>
            )}
            {!saveError && history.length > 0 && (
              <button className="flex min-h-9 items-center gap-1.5 text-ax-peri-soft underline-offset-4 hover:underline" type="button" onClick={undo}><Undo2 className="size-3.5" />Undo</button>
            )}
            <span className="ml-auto text-[12px] text-ax-muted">{saving ? "Saving" : saveError ? "" : "Saved"}</span>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-ax-text-2" role="status">
            {progress
              ? `Sending ${Math.min(progress.done + 1, progress.total)} of ${progress.total}`
              : [
                  created && `${plural(created, "question")} sent to moderation`,
                  failed && `${failed} not created`,
                  waiting && `${plural(waiting, "selected question")} ${waiting === 1 ? "needs" : "need"} a decision first`,
                  writing && `${plural(writing, "answer")} in progress`,
                  toReview && `${plural(toReview, "answer")} to review`,
                  unwritten.length && `${plural(unwritten.length, "answer")} not written`,
                  startError,
                  saveState === "failed" && (saveProblem || "The scrape could not be saved"),
                  answersError && !answers && "The state of the answers could not be loaded",
                ].filter(Boolean).join(". ") || (queue.length ? `${plural(queue.length, "question")} ready to send` : "Select the questions you are happy with")}
          </p>
          <div className="flex flex-wrap gap-2">
            {progress ? (
              <Button className="h-10 rounded-[6px] border-ax-line-3/70 bg-transparent px-4 text-ax-text-2" type="button" variant="outline" onClick={() => { stopRef.current = true }}>
                Stop
              </Button>
            ) : (
              <>
                <Button className="h-10 rounded-[6px] border-ax-line-3/70 bg-transparent px-4 text-ax-text-2" type="button" variant="outline" onClick={exit}>
                  Exit
                </Button>
                {!finished && (
                  <Button
                    className="h-10 rounded-[6px] border-ax-line-3/70 bg-transparent px-4 text-ax-text-2"
                    disabled={saveState === "saving" || (listed && !dirty)}
                    type="button"
                    variant="outline"
                    onClick={saveNow}
                  >
                    {saveState === "saving" ? <Loader2 className="size-4 animate-spin" /> : null}
                    {listed && !dirty ? "Saved" : listed ? "Save progress" : "Save scrape"}
                  </Button>
                )}
                {unwritten.length > 0 && !finished && (
                  <Button className="h-10 rounded-[6px] border-ax-line-3/70 bg-transparent px-4 text-ax-peri-soft" disabled={starting} type="button" variant="outline" onClick={writeAnswers}>
                    Write {plural(unwritten.length, "answer")} with AI
                  </Button>
                )}
                <Button className="h-10 rounded-[6px] bg-ax-text px-5 font-semibold text-ax-on-strong hover:bg-ax-text" disabled={!queue.length || finished} type="button" onClick={send}>
                  Send {queue.length} to moderation
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Each subject's own scraping workflow: ACE booklets for maths, past papers for economics. */
export default function ScrapePage() {
  const { slug } = useParams()
  if (scraperFor(slug) === ACE_BOOKLET) return <BookletImport slug={slug} />
  if (scraperFor(slug) === PAPER_PDF) return <BookletImport paper slug={slug} />
  return (
    <main className="ax-rise mx-auto w-full max-w-4xl px-6 pb-20 pt-12 text-ax-text md:px-12">
      <h1 className="text-[clamp(1.85rem,2.8vw,2.4rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-ax-text">Scrape</h1>
      <p className="mb-6 mt-4 max-w-[65ch] text-[15px] leading-relaxed text-ax-text-2">Scraping is not available for this subject yet. You can write questions in the Creator.</p>
      <Link className="text-[14px] text-ax-peri-soft underline-offset-4 hover:underline" href={`/subjects/${slug}/create`}>Open the Creator</Link>
    </main>
  )
}

/** `paper`: a past paper (PDF) instead of an ACE booklet. Both keep their imports on the same saved list. */
function BookletImport({ slug, paper = false }) {
  const router = useRouter()
  const importId = useSearchParams().get("import")
  const { data: subjects, isLoading: subjectsLoading } = useSWR("/api/subjects/", fetcher)
  const subject = subjects?.find((item) => item.slug === slug)
  const key = importId ? `/api/questions/imports/${encodeURIComponent(importId)}/` : null
  const { data: batch, error, mutate } = useSWR(key, fetcher, { revalidateOnFocus: false, revalidateOnReconnect: false })

  function show(id) {
    router.push(`/subjects/${slug}/scrape${id ? `?import=${id}` : ""}`)
  }

  return (
    <main className="ax-rise mx-auto w-full max-w-4xl px-6 pb-20 pt-12 text-ax-text md:px-12">
      <h1 className="text-[clamp(1.85rem,2.8vw,2.4rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-ax-text">{paper ? "Import a past paper" : "Import a booklet"}</h1>
      <p className="mb-8 mt-4 max-w-[65ch] text-[15px] leading-relaxed text-ax-text-2">
        {batch
          ? paper
            ? "Check each question, then select the ones to send. Essays go to the essay bank; the rest go to moderation with their answers."
            : "Select the questions to keep. Answers are only drafted for selected questions, when you ask."
          : paper
            ? "Upload an HSC or trial paper as a PDF, with its answers if you have them."
            : "Upload an ACE Maths LaTeX booklet."}
      </p>
      {!importId && (subject ? (
        <>
          {paper ? <PaperForm subject={subject} onDone={(data) => show(data.id)} /> : <ImportForm subject={subject} onDone={(data) => show(data.id)} />}
          <SavedScrapes subject={subject} onOpen={show} />
        </>
      ) : !subjectsLoading && (
        <p className="text-[14px] text-ax-muted">You need access to this subject to import questions.</p>
      ))}
      {importId && !batch && !error && (
        <p className="flex items-center gap-2 text-[14px] text-ax-muted"><Loader2 className="size-4 animate-spin" /> Loading the import</p>
      )}
      {importId && error && !batch && (
        <div className="grid justify-items-start gap-3 text-[14px] text-ax-text-2">
          <p>This import could not be opened.</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => mutate()}>Try again</Button>
            <Button type="button" variant="outline" onClick={() => show("")}>Back to scrapes</Button>
          </div>
        </div>
      )}
      {importId && batch && (
        <ScrapeSubject.Provider value={subject?.id ?? null}>
          {batch.format === "paper"
            ? <PaperPreview batch={batch} key={`${batch.id}-${batch.advanced?.status || ""}`} mutate={mutate} slug={slug} />
            : <Preview batch={batch} key={batch.id} mutate={mutate} slug={slug} />}
        </ScrapeSubject.Provider>
      )}
    </main>
  )
}
