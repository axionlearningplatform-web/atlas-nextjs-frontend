"use client"

// Maths LaTeX workflow: upload an ACE booklet ZIP, have the AI write a worked solution for every
// part, and download the same ZIP with each solution in its own \begin{tnotes} block. Separate from
// the question bank: nothing here creates or changes questions in the app.

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { ChevronDown, Download, FileArchive, Loader2, Play, RotateCcw, Square, Trash2 } from "lucide-react"
import useSWR from "swr"

import { Button } from "@/components/ui/button"
import fetcher from "@/lib/fetcher"
import { hasBookletSolutions } from "@/lib/scrapers"
import { cn } from "@/lib/utils"

const MAX_MB = 25
const PANEL = "rounded-[8px] border border-[#2E2C26]/70 bg-[#1F1D19] px-5 py-4"
const PRIMARY = "h-10 rounded-[6px] bg-[#ECE8DF] px-5 text-[14px] font-semibold text-[#191711] hover:bg-[#ECE8DF]"
const SECONDARY = "h-10 rounded-[6px] border border-[#3A3731] bg-transparent px-4 text-[14px] text-[#ECE8DF] hover:bg-white/[0.04]"

const STATUS = {
  ready: "Ready to write",
  running: "Writing solutions…",
  done: "Finished",
  cancelled: "Stopped",
  interrupted: "Interrupted: the server restarted. Continue to pick up where it stopped.",
}
const STATE = {
  done: ["Written", "text-[#9FC9A8]"],
  failed: ["Needs another try", "text-[#E5A49B]"],
  waiting: ["Waiting", "text-[#8C877A]"],
  skipped: ["Left as it is", "text-[#8C877A]"],
}

const POLL_MS = 4000

/**
 * SWR data that refreshes every few seconds while live(data) is true. The timer calls mutate() itself
 * instead of using SWR's refreshInterval: that one pauses after a failed request and then backs off for
 * minutes, which left the page frozen on "Writing solutions…" until it was reloaded.
 */
function useLive(key, live) {
  const result = useSWR(key, fetcher, { revalidateOnFocus: false, shouldRetryOnError: false })
  const { data, mutate } = result
  const on = Boolean(key && data && live(data))
  useEffect(() => {
    if (!on) return undefined
    const timer = setInterval(() => mutate(), POLL_MS)
    return () => clearInterval(timer)
  }, [on, mutate])
  return result
}

const isRunning = (job) => job?.status === "running"

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`
const money = (usd) => (usd < 0.01 && usd > 0 ? "< $0.01" : `$${usd.toFixed(2)}`)

async function send(url, options = {}) {
  try {
    const response = await fetch(url, { credentials: "include", ...options })
    const data = await response.json().catch(() => ({}))
    return response.ok ? { data } : { error: data.detail || `The server returned HTTP ${response.status}.` }
  } catch {
    return { error: "The request did not reach the server. Check your connection and try again." }
  }
}

function Alert({ children }) {
  return <p className="rounded-[6px] border border-[#E5A49B]/25 bg-[#E5A49B]/10 px-4 py-3 text-[13px] text-[#F2D3CE]" role="alert">{children}</p>
}

function Upload({ subject, list, onDone }) {
  const inputRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState("")
  const saved = (list?.jobs || []).filter((job) => job.status !== "running")
  const full = (list?.jobs || []).length >= (list?.keep || 10) ? saved[saved.length - 1] : null

  async function upload(file) {
    if (!file || busy) return
    if (!/\.zip$/i.test(file.name)) return setError("Choose the booklet’s ZIP file (the one Overleaf downloads).")
    if (file.size > MAX_MB * 1024 * 1024) return setError(`This ZIP is larger than ${MAX_MB} MB.`)
    setBusy(true)
    setError("")
    const body = new FormData()
    body.append("subject_id", String(subject.id))
    body.append("file", file)
    const { data, error: failed } = await send("/api/questions/booklet-solutions/", { method: "POST", body })
    setBusy(false)
    if (failed) setError(failed)
    else onDone(data.id)
  }

  return (
    <div className="grid gap-4">
      {full && (
        <p className="text-[12px] text-[#8C877A]">
          Uploading another booklet deletes the oldest saved one ({full.filename}).
        </p>
      )}
      <input
        accept=".zip,application/zip"
        className="sr-only"
        ref={inputRef}
        type="file"
        onChange={(event) => {
          upload(event.target.files?.[0])
          event.target.value = ""
        }}
      />
      <button
        className={cn(
          "flex w-full flex-col items-center gap-2 rounded-[8px] border border-dashed px-4 py-12 text-[14px] transition-colors",
          dragging ? "border-[#A7B1D4] bg-[#8D9AC4]/10 text-[#ECE8DF]" : "border-[#3A3731]/70 text-[#908C84] hover:border-[#A7B1D4]/60 hover:text-[#D4D0C8]"
        )}
        disabled={busy}
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragLeave={() => setDragging(false)}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          upload(event.dataTransfer.files?.[0])
        }}
      >
        {busy ? <Loader2 className="size-6 animate-spin" /> : <FileArchive className="size-6" />}
        {busy ? "Reading the booklet…" : "Drop the Overleaf ZIP here, or click to choose it"}
      </button>
      {error && <Alert>{error}</Alert>}
    </div>
  )
}

function Numbers({ job }) {
  const s = job.summary || {}
  const numbers = [
    ["Questions", s.questions],
    ["Standalone", s.standalone],
    ["Parts", s.parts],
    ["Subparts", s.subparts],
    ["Solutions to write", s.to_write],
    ["Old solutions replaced", s.existing_solutions],
    ["Macro fixes", s.corrections],
    ["Multiple choice (left alone)", s.multiple_choice_skipped],
    ["Questions left alone", s.unsupported_questions],
  ].filter(([label, value]) => value || ["Questions", "Solutions to write"].includes(label))
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-4">
      {numbers.map(([label, value]) => (
        <div key={label}>
          <dd className="text-[26px] font-medium leading-none text-[#F2EFE8]">{value ?? 0}</dd>
          <dt className="mt-1.5 text-[12px] text-[#8C877A]">{label}</dt>
        </div>
      ))}
    </dl>
  )
}

function FileReport({ file }) {
  const [open, setOpen] = useState(false)
  const notes = file.questions.filter((q) => q.issues.length || q.error || Object.keys(q.failed).length || Object.keys(q.ai_issues).length)
  const written = file.questions.filter((q) => q.state === "done").length
  const answerable = file.questions.filter((q) => q.state !== "skipped").length
  return (
    <div className={PANEL}>
      <button className="flex w-full items-center gap-3 text-left" type="button" onClick={() => setOpen(!open)}>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-mono text-[13px] text-[#ECE8DF]">{file.path}</span>
          <span className="mt-1 block text-[12px] text-[#8C877A]">
            {written}/{answerable} questions written · {plural(file.corrections.length, "macro fix")}
            {notes.length ? ` · ${plural(notes.length, "question")} to look at` : ""}
          </span>
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-[#8C877A] transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="mt-4 grid gap-4 border-t border-[#2E2C26] pt-4 text-[13px]">
          <ul className="grid gap-2">
            {file.questions.map((q) => {
              const [label, colour] = STATE[q.state] || STATE.waiting
              return (
                <li key={q.key}>
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <span className="text-[#ECE8DF]">Question {q.number}</span>
                    <span className="text-[#8C877A]">line {q.line} · {plural(q.components.length, "part")}</span>
                    <span className={colour}>{label}</span>
                  </div>
                  {(q.error || q.issues.length > 0 || Object.keys(q.failed).length > 0 || Object.keys(q.ai_issues).length > 0) && (
                    <ul className="mt-1 grid gap-1 pl-4 text-[12px] leading-relaxed">
                      {q.error && <li className="text-[#E5A49B]">{q.error}</li>}
                      {q.issues.map((issue) => <li className="text-[#D9C27E]" key={issue}>{issue}</li>)}
                      {Object.entries(q.failed).map(([id, problems]) => (
                        <li className="text-[#E5A49B]" key={id}>
                          {labelOf(q, id)}: not written. {problems.join(" ")}
                        </li>
                      ))}
                      {Object.entries(q.ai_issues).map(([id, issue]) => (
                        <li className="text-[#D9C27E]" key={id}>{labelOf(q, id)}: the AI noted “{issue}”</li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
          {file.corrections.length > 0 && (
            <div>
              <p className="mb-2 text-[12px] text-[#ADA898]">Macro fixes</p>
              <ul className="grid gap-1 font-mono text-[12px]">
                {file.corrections.map((c, index) => (
                  <li className="break-all text-[#CAC6BE]" key={`${c.line}-${index}`}>
                    <span className="text-[#8C877A]">line {c.line}: </span>
                    {c.before} <span className="text-[#8C877A]">→</span> {c.after}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function labelOf(question, id) {
  const part = question.components.find((c) => c.id === id)
  if (!part || part.kind === "standalone") return "The question"
  return `Part ${part.label}`
}

function Run({ id, onClose }) {
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  const { data: job, error: loadError, mutate } = useLive(`/api/questions/booklet-solutions/${id}/`, isRunning)

  async function act(action, body) {
    setBusy(action)
    setError("")
    const { data, error: failed } = await send(`/api/questions/booklet-solutions/${id}/${action}/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    })
    setBusy("")
    if (failed) setError(failed)
    else mutate(data, { revalidate: false })
  }

  async function remove() {
    if (!window.confirm("Delete this run and its ZIPs? Your own copy of the booklet is not affected.")) return
    setBusy("delete")
    const { error: failed } = await send(`/api/questions/booklet-solutions/${id}/`, { method: "DELETE" })
    setBusy("")
    if (failed) setError(failed)
    else onClose(true)
  }

  if (loadError?.status === 404) return <Alert>This booklet was deleted (each subject keeps its last 10).</Alert>
  if (loadError && !job) return <Alert>This booklet could not be loaded. Refresh to try again.</Alert>
  if (!job) return <Loader2 className="size-5 animate-spin text-[#8C877A]" />

  const { progress } = job
  const running = job.status === "running"
  const started = (job.files || []).some((f) => f.questions.some((q) => q.state !== "waiting" && q.state !== "skipped"))
  const missing = progress.questions - progress.questions_done
  const nothingToWrite = !progress.questions

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="break-words text-[15px] text-[#ECE8DF]">{job.filename}</p>
          <p className={cn("mt-1 text-[13px]", job.status === "interrupted" ? "text-[#D9C27E]" : "text-[#8C877A]")}>
            {STATUS[job.status] || job.status}
            {progress.questions > 0 && ` · ${progress.questions_done}/${progress.questions} questions, ${progress.solutions_written}/${progress.parts} solutions`}
            {job.cost_usd > 0 && ` · AI cost ${money(job.cost_usd)}`}
          </p>
          {loadError && <p className="mt-1 text-[12px] text-[#D9C27E]">Lost touch with the server for a moment; trying again…</p>}
        </div>
        <button className="text-[13px] text-[#A7B1D4] underline-offset-4 hover:underline" type="button" onClick={() => onClose(false)}>
          All saved booklets
        </button>
      </div>

      <Numbers job={job} />

      {running && progress.questions > 0 && (
        <div className="h-1.5 overflow-hidden rounded-full bg-[#2E2C26]">
          <div className="h-full bg-[#8D9AC4] transition-[width]" style={{ width: `${(100 * progress.questions_done) / progress.questions}%` }} />
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {running ? (
          <Button className={SECONDARY} disabled={!!busy} onClick={() => act("cancel")}>
            {busy === "cancel" ? <Loader2 className="size-4 animate-spin" /> : <Square className="size-4" />} Stop
          </Button>
        ) : (
          <>
            {!nothingToWrite && (missing > 0 || !job.has_output) && (
              <Button className={PRIMARY} disabled={!!busy} onClick={() => act("start")}>
                {busy === "start" ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
                {started ? `Continue (${plural(missing, "question")} left)` : `Write ${plural(job.summary?.to_write || 0, "solution")}`}
              </Button>
            )}
            {nothingToWrite && !job.has_output && (
              <Button className={PRIMARY} disabled={!!busy} onClick={() => act("start")}>
                {busy === "start" ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />} Apply the macro fixes
              </Button>
            )}
            {job.has_output && (
              <a
                className={cn(PRIMARY, "inline-flex items-center gap-2")}
                download
                href={`/api/questions/booklet-solutions/${id}/download/`}
              >
                <Download className="size-4" /> Download {job.filename.replace(/\.zip$/i, "")}_Solutions.zip
              </a>
            )}
            {started && !nothingToWrite && (
              <Button
                className={SECONDARY}
                disabled={!!busy}
                onClick={() => window.confirm("Write every solution again from scratch? This is charged again.") && act("start", { fresh: true })}
              >
                <RotateCcw className="size-4" /> Write all again
              </Button>
            )}
            <Button className={SECONDARY} disabled={!!busy} onClick={remove}>
              <Trash2 className="size-4" /> Delete
            </Button>
          </>
        )}
      </div>

      {error && <Alert>{error}</Alert>}
      {job.error && <Alert>{job.error}</Alert>}
      {job.summary?.validation?.length > 0 && (
        <Alert>
          The finished booklet did not pass every check. Look at these before using it:
          {job.summary.validation.map((problem) => <span className="mt-1 block" key={problem}>{problem}</span>)}
        </Alert>
      )}

      <div className="grid gap-3">
        {(job.files || []).map((file) => <FileReport file={file} key={file.path} />)}
      </div>

      {job.skipped_files?.length > 0 && (
        <p className="text-[12px] leading-relaxed text-[#8C877A]">
          Not touched: {job.skipped_files.join(", ")}
        </p>
      )}
    </div>
  )
}

const when = (iso) =>
  iso ? new Date(iso).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : ""

/** The subject's saved booklets (the last 10), refreshing while any is being written. */
function SavedBooklets({ list, onOpen }) {
  const jobs = list?.jobs || []
  if (!jobs.length) return null
  return (
    <div className="mt-10">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <p className="text-[13px] text-[#ADA898]">Saved booklets</p>
        <p className="text-[12px] text-[#8C877A]">
          This subject keeps its last {list.keep || 10}; uploading another deletes the oldest.
        </p>
      </div>
      <ul className="grid gap-2">
        {jobs.map((job) => {
          const { progress } = job
          const running = job.status === "running"
          return (
            <li className={cn(PANEL, "flex items-center gap-3 py-3")} key={job.id}>
              <button className="flex min-w-0 flex-1 items-center gap-3 text-left" type="button" onClick={() => onOpen(job.id)}>
                {running ? <Loader2 className="size-4 shrink-0 animate-spin text-[#A7B1D4]" /> : <FileArchive className="size-4 shrink-0 text-[#A7B1D4]" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] text-[#ECE8DF] hover:underline">{job.filename}</span>
                  <span className="mt-0.5 block truncate text-[12px] text-[#8C877A]">
                    {[job.uploaded_by, when(job.created_at)].filter(Boolean).join(" · ")}
                  </span>
                  {running && progress.questions > 0 && (
                    <span className="mt-2 block h-1 overflow-hidden rounded-full bg-[#2E2C26]">
                      <span className="block h-full bg-[#8D9AC4] transition-[width]" style={{ width: `${(100 * progress.questions_done) / progress.questions}%` }} />
                    </span>
                  )}
                </span>
                <span className={cn("shrink-0 text-right text-[12px]", job.status === "interrupted" ? "text-[#D9C27E]" : "text-[#8C877A]")}>
                  {(STATUS[job.status] || job.status).split(":")[0]}
                  {progress.questions > 0 && <span className="block">{progress.questions_done}/{progress.questions} questions</span>}
                </span>
              </button>
              {job.has_output && !running && (
                <a
                  aria-label={`Download ${job.filename}`}
                  className="flex size-9 shrink-0 items-center justify-center rounded-[6px] text-[#A7B1D4] hover:bg-white/[0.04]"
                  download
                  href={`/api/questions/booklet-solutions/${job.id}/download/`}
                  title="Download the ZIP with solutions"
                >
                  <Download className="size-4" />
                </a>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default function BookletSolutionsPage() {
  const { slug } = useParams()
  const router = useRouter()
  const runId = useSearchParams().get("run")
  const { data: subjects, isLoading } = useSWR("/api/subjects/", fetcher)
  const subject = subjects?.find((item) => item.slug === slug)
  const { data: list, mutate } = useLive(
    subject && !runId ? `/api/questions/booklet-solutions/?subject_id=${subject.id}` : null,
    (latest) => (latest.jobs || []).some(isRunning)
  )
  const open = (id) => router.push(`/subjects/${slug}/booklet-solutions${id ? `?run=${id}` : ""}`)

  return (
    <main className="ax-rise mx-auto w-full max-w-4xl px-6 pb-20 pt-12 text-[#ECE8DF] md:px-12">
      <h1 className="text-[clamp(1.85rem,2.8vw,2.4rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-[#ECE8DF]">Booklet solutions</h1>
      <p className="mb-8 mt-4 max-w-[65ch] text-[15px] leading-relaxed text-[#ADA898]">
        Upload an ACE booklet ZIP from Overleaf. Every question, part and subpart gets a worked solution in its own{" "}
        <code className="font-mono text-[13px] text-[#CAC6BE]">tnotes</code> block, the <code className="font-mono text-[13px] text-[#CAC6BE]">\qpart</code> and{" "}
        <code className="font-mono text-[13px] text-[#CAC6BE]">\qsubpart</code> options are fixed, and you download the same ZIP back.
        Nothing here changes the question bank.
      </p>

      {!hasBookletSolutions(slug) ? (
        <p className="text-[14px] text-[#8C877A]">
          Booklet solutions are only for maths subjects. <Link className="text-[#A7B1D4] hover:underline" href={`/subjects/${slug}`}>Back to the subject</Link>
        </p>
      ) : isLoading ? (
        <Loader2 className="size-5 animate-spin text-[#8C877A]" />
      ) : !subject ? (
        <p className="text-[14px] text-[#8C877A]">You need access to this subject to use booklet solutions.</p>
      ) : runId ? (
        <Run
          id={runId}
          key={runId}
          onClose={(deleted) => {
            if (deleted) mutate()
            open(null)
          }}
        />
      ) : (
        <>
          <Upload list={list} subject={subject} onDone={(id) => { mutate(); open(id) }} />
          <SavedBooklets list={list} onOpen={open} />
        </>
      )}
    </main>
  )
}
