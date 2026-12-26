"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { Check, ChevronDown, Copy, Download, FileUp, Loader2, MessagesSquare } from "lucide-react"

import { cn } from "@/lib/utils"
import fetcher from "@/lib/fetcher"

import { FORMAT_NAMES, when } from "./shared"

const STATUS = {
  ready: { label: "Ready", tone: "text-ax-good" },
  refused: { label: "Needs fixing", tone: "text-ax-bad-soft" },
  imported: { label: "In moderation", tone: "text-ax-text-2" },
  imported_before: { label: "Already imported", tone: "text-ax-muted" },
}

function plural(count, one, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }))
  const link = Object.assign(document.createElement("a"), { href: url, download: name })
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

// The clipboard API needs a secure page; on plain http (an iPad on the local network) the older way still works.
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = Object.assign(document.createElement("textarea"), { value: text })
    area.style.position = "fixed"
    area.style.opacity = "0"
    document.body.appendChild(area)
    area.select()
    const done = document.execCommand("copy")
    area.remove()
    return done
  }
}

async function send(url, body) {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.detail || "Atlas could not do that. Try again.")
  return data
}

function CopyButton({ text, label, strong = false }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      disabled={!text}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] disabled:opacity-40",
        strong ? "bg-ax-text font-semibold text-ax-on-strong" : "border border-ax-line text-ax-text-2 hover:bg-ax-raised",
      )}
      onClick={async () => {
        if (await copyText(text)) {
          setCopied(true)
          setTimeout(() => setCopied(false), 1800)
        }
      }}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? "Copied" : label}
    </button>
  )
}

function Brief({ brief, subjectId, onProblem }) {
  const [fetching, setFetching] = useState(false)
  const done = brief.imported >= brief.count

  async function again() {
    setFetching(true)
    try {
      const response = await fetch(`/api/automation/${subjectId}/claude/briefs/${brief.code}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.detail || "The brief could not be made.")
      download(data.name, data.text)
    } catch (error) {
      onProblem(error.message)
    } finally {
      setFetching(false)
    }
  }

  return (
    <div className="rounded-xl border border-ax-line bg-ax-page/40 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <p className="text-[13.5px] text-ax-text">
          <span className="font-mono font-semibold">{brief.code}</span>
          <span className="ml-3 tabular-nums text-ax-text-2">{brief.imported} of {brief.count} imported</span>
          <span className="ml-3 text-[12px] text-ax-muted">{when(brief.created_at)}{brief.created_by ? ` · ${brief.created_by}` : ""}</span>
        </p>
        <button type="button" className="inline-flex items-center gap-1.5 text-[12.5px] text-ax-peri-soft disabled:opacity-50" disabled={fetching} onClick={again}>
          {fetching ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}Download the brief
        </button>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ax-line">
        <div className="h-full rounded-full bg-ax-peri" style={{ width: `${Math.min(100, (100 * brief.imported) / Math.max(1, brief.count))}%` }} />
      </div>
      {done ? (
        <p className="mt-3 text-[12.5px] text-ax-muted">Every question of this brief is imported.</p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {brief.imported === 0 && <CopyButton strong text={brief.prompts.kickoff} label="Copy the first message" />}
          <CopyButton text={brief.prompts.continue} label={'Copy "continue"'} />
          {brief.next && <CopyButton text={brief.prompts.new_chat} label={`Copy a new chat message (from ${brief.next})`} />}
        </div>
      )}
    </div>
  )
}

function Report({ upload, importing, onImport }) {
  const [filter, setFilter] = useState(upload.counts.refused ? "refused" : "all")
  const [open, setOpen] = useState(() => new Set())
  const items = (upload.items || []).filter((row) => filter === "all" || row.status === filter)
  const counts = upload.counts

  function toggle(key) {
    setOpen((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <div className="rounded-xl border border-ax-line bg-ax-page/40">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-semibold text-ax-text">{upload.name || "Pasted text"}</p>
          <p className="mt-0.5 text-[12.5px] tabular-nums text-ax-muted">
            {[
              counts.ready && `${counts.ready} ready`,
              counts.refused && `${counts.refused} need fixing`,
              counts.imported && `${counts.imported} in moderation`,
              counts.imported_before && `${counts.imported_before} already imported`,
              upload.warnings && `${upload.warnings} with notes`,
            ].filter(Boolean).join(" · ") || "No questions"}
          </p>
          {(upload.notes || []).map((note) => <p key={note} className="mt-1 text-[12.5px] text-ax-cream">{note}</p>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {upload.fix_request && <CopyButton text={upload.fix_request} label={`Copy a fix request for ${plural(counts.refused, "question")}`} />}
          {counts.ready > 0 && (
            <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-ax-text px-3 text-[12.5px] font-semibold text-ax-on-strong disabled:opacity-50"
              disabled={importing} onClick={() => onImport(upload.id)}>
              {importing && <Loader2 className="size-3.5 animate-spin" />}
              {importing ? `Importing, ${counts.ready} left` : `Import ${plural(counts.ready, "question")}`}
            </button>
          )}
        </div>
      </div>
      {upload.items?.length > 0 && (
        <div className="border-t border-ax-line px-4 py-3">
          <div className="mb-2 flex flex-wrap gap-1.5 text-[12px]">
            {[["all", "All"], ["refused", "Needs fixing"], ["ready", "Ready"], ["imported", "In moderation"]].map(([value, label]) => (
              <button key={value} type="button" onClick={() => setFilter(value)}
                className={cn("rounded-md px-2 py-1", filter === value ? "bg-ax-raised text-ax-text" : "text-ax-muted hover:text-ax-text-2")}>
                {label}
              </button>
            ))}
          </div>
          <ul className="max-h-[420px] divide-y divide-ax-line/60 overflow-y-auto pr-1">
            {items.map((row, index) => {
              const key = `${row.id}-${row.line}-${index}`
              const notes = row.status === "refused" ? row.errors : row.warnings
              const shown = row.status === "refused" || open.has(key)
              return (
                <li key={key} className="py-2">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[12.5px]">
                    <span className="font-mono text-ax-text-2">{row.id || `line ${row.line}`}</span>
                    <span className="min-w-0 flex-1 truncate text-ax-text">{row.title || "Untitled"}</span>
                    {row.kind && <span className="text-ax-muted">{FORMAT_NAMES[row.kind]}{row.marks ? `, ${plural(row.marks, "mark")}` : ""}</span>}
                    {row.question_id ? (
                      <Link href={`/questions/${row.question_id}`} className="text-ax-peri-soft underline-offset-4 hover:underline">In moderation</Link>
                    ) : (
                      <span className={STATUS[row.status]?.tone}>{STATUS[row.status]?.label || row.status}</span>
                    )}
                    {row.status !== "refused" && notes.length > 0 && (
                      <button type="button" className="inline-flex items-center gap-1 text-ax-cream" onClick={() => toggle(key)} aria-expanded={shown}>
                        {plural(notes.length, "note")}<ChevronDown className={cn("size-3 transition-transform", shown && "rotate-180")} />
                      </button>
                    )}
                  </div>
                  {shown && notes.length > 0 && (
                    <ul className={cn("mt-1 space-y-0.5 pl-4 text-[12px] leading-relaxed", row.status === "refused" ? "text-ax-bad-soft" : "text-ax-muted")}>
                      {notes.map((note) => <li key={note} className="list-disc">{note}</li>)}
                    </ul>
                  )}
                </li>
              )
            })}
            {items.length === 0 && <li className="py-2 text-[12.5px] text-ax-muted">None here.</li>}
          </ul>
        </div>
      )}
    </div>
  )
}

/**
 * Write many ACE questions in Claude on the web, then bring them in. The brief tells Claude everything (the standards,
 * the format, the syllabus and a plan); each file Claude returns is checked here for free, and the questions that pass
 * go to moderation labelled ACE ECO, where the usual AI tagging and the difficulty standard finish them.
 */
export function ClaudePanel({ subjectId }) {
  const url = subjectId ? `/api/automation/${subjectId}/claude` : null
  const [expanded, setExpanded] = useState(false)
  const [count, setCount] = useState("")
  const [making, setMaking] = useState(false)
  const [newBrief, setNewBrief] = useState(false)
  const [checking, setChecking] = useState("")
  const [pasted, setPasted] = useState("")
  const [pasting, setPasting] = useState(false)
  const [uploads, setUploads] = useState([])
  const [importing, setImporting] = useState("")
  const [problem, setProblem] = useState("")
  const fileInput = useRef(null)
  const { data, mutate } = useSWR(url, fetcher, {
    refreshInterval: (latest) => (latest?.waiting?.running || importing ? 5000 : 0),
  })

  if (!data) return null
  const limits = data.limits || { min: 20, max: 1000, default: 500 }
  const briefs = data.briefs || []
  const waiting = data.waiting || {}
  const shownIds = new Set(uploads.map((upload) => upload.id))
  const earlier = (data.uploads || []).filter((upload) => !shownIds.has(upload.id))

  function replace(upload) {
    setUploads((current) => {
      const at = current.findIndex((item) => item.id === upload.id)
      if (at < 0) return [upload, ...current]
      const next = [...current]
      next[at] = upload
      return next
    })
  }

  async function makeBrief() {
    setMaking(true)
    setProblem("")
    try {
      const body = await send(`${url}/briefs`, { count: Number(count || limits.default) })
      download(body.name, body.text)
      setNewBrief(false)
      await mutate()
    } catch (error) {
      setProblem(error.message)
    } finally {
      setMaking(false)
    }
  }

  async function check(name, text) {
    setChecking(name || "pasted text")
    setProblem("")
    try {
      replace(await send(`${url}/uploads`, { name, text }))
      return true
    } catch (error) {
      setProblem(`${name || "The pasted text"}: ${error.message}`)
      return false
    } finally {
      setChecking("")
    }
  }

  async function checkFiles(files) {
    for (const file of files) await check(file.name, await file.text())
    if (fileInput.current) fileInput.current.value = ""
    await mutate()
  }

  async function checkPasted() {
    if (await check("", pasted)) {
      setPasted("")
      setPasting(false)
    }
    await mutate()
  }

  async function importUpload(uploadId) {
    setImporting(uploadId)
    setProblem("")
    try {
      for (;;) {
        const body = await send(`${url}/uploads/${uploadId}/import`)
        replace(body)
        if (!body.left) break
      }
    } catch (error) {
      setProblem(`${error.message} The questions imported so far are in moderation; importing again carries on.`)
    } finally {
      setImporting("")
      await mutate()
    }
  }

  async function open(uploadId) {
    try {
      const response = await fetch(`${url}/uploads/${uploadId}`)
      if (response.ok) replace(await response.json())
    } catch {
      setProblem("That upload could not be opened.")
    }
  }

  async function followUp() {
    setProblem("")
    try {
      await send(`${url}/follow-up`)
    } catch (error) {
      setProblem(error.message)
    }
    await mutate()
  }

  const latest = briefs[0]
  const waitingCount = Math.max(waiting.tags || 0, waiting.levels || 0)

  return (
    <section aria-label="Write with Claude" className="rounded-2xl border border-ax-line bg-ax-surface px-5 py-4">
      <button type="button" className="flex w-full items-start justify-between gap-6 text-left" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-ax-text"><MessagesSquare className="size-4 text-ax-peri-soft" />Write with Claude</p>
          <p className="mt-1 max-w-[80ch] text-[12.5px] leading-relaxed text-ax-muted">
            Write hundreds of ACE questions in Claude on the web, then import them here. Atlas checks every question for free and sends the ones that pass to moderation, labelled ACE ECO.
            {latest ? ` Brief ${latest.code}: ${latest.imported} of ${latest.count} imported.` : ""}
          </p>
        </div>
        <ChevronDown className={cn("mt-1 size-4 shrink-0 text-ax-muted transition-transform", expanded && "rotate-180")} />
      </button>

      {expanded && (
        <div className="mt-4 grid gap-5 border-t border-ax-line pt-4">
          {problem && <p className="text-[12.5px] text-ax-bad-soft" role="alert">{problem}</p>}

          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ax-muted">1 · The brief</h3>
            <p className="mt-1 max-w-[85ch] text-[12.5px] leading-relaxed text-ax-muted">
              One text file with everything Claude needs: what Atlas is, ACE&apos;s standards for questions, worked answers and criteria, the diagram format, examples, the live syllabus and a plan of numbered questions over every concept. Start a chat in Claude, attach the file and paste the first message. Claude writes {latest?.batch || 20} questions at a time; reply &quot;continue&quot; for the next. Start a new chat with the brief every 100 questions or so, using the new chat message.
            </p>
            <div className="mt-3 grid gap-2">
              {briefs.slice(0, newBrief ? 0 : 2).map((brief) => <Brief key={brief.code} brief={brief} subjectId={subjectId} onProblem={setProblem} />)}
            </div>
            {!briefs.length || newBrief ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="text-[12.5px] text-ax-text-2" htmlFor="claude-count">Questions in the plan</label>
                <input id="claude-count" type="number" inputMode="numeric" min={limits.min} max={limits.max} placeholder={String(limits.default)}
                  value={count} onChange={(event) => setCount(event.target.value)}
                  className="h-9 w-24 rounded-lg border border-ax-line bg-ax-page px-2.5 text-[13px] tabular-nums text-ax-text" />
                <button type="button" className="inline-flex h-9 items-center gap-2 rounded-lg bg-ax-text px-4 text-[13px] font-semibold text-ax-on-strong disabled:opacity-50"
                  disabled={making} onClick={makeBrief}>
                  {making ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                  {making ? "Making the brief" : "Make and download the brief"}
                </button>
                {newBrief && <button type="button" className="text-[12.5px] text-ax-muted hover:text-ax-text-2" onClick={() => setNewBrief(false)}>Cancel</button>}
                <span className="text-[12px] text-ax-muted">{limits.min} to {limits.max}</span>
              </div>
            ) : (
              <button type="button" className="mt-2 text-[12.5px] text-ax-peri-soft" onClick={() => setNewBrief(true)}>Make a new brief</button>
            )}
          </div>

          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ax-muted">2 · Claude&apos;s files</h3>
            <p className="mt-1 max-w-[85ch] text-[12.5px] leading-relaxed text-ax-muted">
              Upload each file Claude gives you, or paste a reply. Nothing is saved until you import. A question that needs fixing goes back to Claude with the fix request; upload its answer like any other file. A question is never imported twice.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input ref={fileInput} type="file" accept=".txt,.md,text/plain" multiple className="hidden" onChange={(event) => checkFiles([...event.target.files])} />
              <button type="button" className="inline-flex h-9 items-center gap-2 rounded-lg border border-ax-line px-3.5 text-[13px] text-ax-text hover:bg-ax-raised disabled:opacity-50"
                disabled={Boolean(checking) || !briefs.length} onClick={() => fileInput.current?.click()}>
                {checking ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}
                {checking ? `Checking ${checking}` : "Upload files"}
              </button>
              <button type="button" className="text-[12.5px] text-ax-peri-soft disabled:opacity-50" disabled={!briefs.length} onClick={() => setPasting(!pasting)}>
                {pasting ? "Close" : "Paste instead"}
              </button>
              {!briefs.length && <span className="text-[12px] text-ax-muted">Make a brief first.</span>}
            </div>
            {pasting && (
              <div className="mt-3 grid gap-2">
                <textarea value={pasted} onChange={(event) => setPasted(event.target.value)} rows={8} spellCheck={false}
                  placeholder="@@@ QUESTION ..." className="w-full rounded-lg border border-ax-line bg-ax-page px-3 py-2 font-mono text-[12px] text-ax-text" />
                <div>
                  <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-ax-text px-3 text-[12.5px] font-semibold text-ax-on-strong disabled:opacity-50"
                    disabled={!pasted.trim() || Boolean(checking)} onClick={checkPasted}>Check</button>
                </div>
              </div>
            )}
            <div className="mt-3 grid gap-3">
              {uploads.map((upload) => (
                <Report key={upload.id} upload={upload} importing={importing === upload.id} onImport={importUpload} />
              ))}
            </div>
            {earlier.length > 0 && (
              <div className="mt-3">
                <p className="text-[12px] text-ax-muted">Earlier uploads</p>
                <ul className="mt-1 grid gap-1 text-[12.5px]">
                  {earlier.slice(0, 8).map((upload) => (
                    <li key={upload.id} className="flex flex-wrap items-baseline gap-x-3">
                      <button type="button" className="truncate text-ax-peri-soft underline-offset-4 hover:underline" onClick={() => open(upload.id)}>{upload.name || "Pasted text"}</button>
                      <span className="tabular-nums text-ax-muted">
                        {when(upload.created_at)} · {upload.counts.imported} imported{upload.counts.ready ? `, ${upload.counts.ready} ready` : ""}{upload.counts.refused ? `, ${upload.counts.refused} need fixing` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ax-muted">3 · Tags and levels</h3>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <p className="max-w-[85ch] text-[12.5px] leading-relaxed text-ax-muted">
                {waitingCount
                  ? `${plural(waiting.tags || 0, "imported question")} waiting for tags and ${waiting.levels || 0} for a level. ${waiting.running ? "Working on them now." : ""}`
                  : "Imported questions get the usual AI tags and their level from the course standard straight after each import, then wait for one moderator to approve them."}
                {` About $${data.follow_up_cost} a question.`}
              </p>
              {waitingCount > 0 && !waiting.running && (
                <button type="button" className="inline-flex h-8 items-center rounded-lg border border-ax-line px-3 text-[12.5px] text-ax-text-2 hover:bg-ax-raised" onClick={followUp}>
                  Tag and level the rest
                </button>
              )}
              {waiting.running && <Loader2 className="size-4 animate-spin text-ax-muted" />}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
