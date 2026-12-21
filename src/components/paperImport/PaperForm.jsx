"use client"

import { useRef, useState } from "react"
import { FileText, Loader2, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { readSource } from "@/lib/paperImport"
import { cn } from "@/lib/utils"

const MAX_MB = 40

const ANSWER_MODES = [
  ["separate", "In a separate PDF", "Marking guidelines or a solutions document. Attach it below."],
  ["included", "At the end of this paper", "The answer pages, marking criteria or highlighted copy come after the questions."],
  ["none", "No answers", "Multiple choice answers can be chosen by hand; worked answers can be written with AI later."],
]

function FilePick({ id, label, file, busy, onChoose, onClear }) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  return (
    <div>
      <p className="mb-2 text-[13px] text-[#ADA898]">{label}</p>
      <input
        accept=".pdf,application/pdf"
        className="sr-only"
        id={id}
        ref={inputRef}
        type="file"
        onChange={(event) => {
          onChoose(event.target.files?.[0])
          event.target.value = ""
        }}
      />
      {file ? (
        <div className="flex items-center gap-3 rounded-[8px] border border-[#2E2C26]/55 bg-[#1F1D19] px-4 py-3">
          <FileText className="size-5 shrink-0 text-[#A7B1D4]" />
          <span className="min-w-0 flex-1 truncate text-[14px] text-[#ECE8DF]">{file.name}</span>
          <button aria-label={`Remove ${file.name}`} className="flex size-9 items-center justify-center rounded-[6px] text-[#8C877A] hover:text-[#ECE8DF]" disabled={busy} type="button" onClick={onClear}>
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <button
          className={cn(
            "flex w-full flex-col items-center gap-2 rounded-[8px] border border-dashed px-4 py-10 text-[14px] transition-colors",
            dragging ? "border-[#A7B1D4] bg-[#8D9AC4]/10 text-[#ECE8DF]" : "border-[#3A3731]/70 text-[#908C84] hover:border-[#A7B1D4]/60 hover:text-[#D4D0C8]"
          )}
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragLeave={() => setDragging(false)}
          onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
          onDrop={(event) => { event.preventDefault(); setDragging(false); onChoose(event.dataTransfer.files?.[0]) }}
        >
          <FileText className="size-6" />
          Drop the PDF here, or click to choose it
        </button>
      )}
    </div>
  )
}

/** Upload a past paper: its source ("HSC 2025"), the PDF, and where its answers are. */
export function PaperForm({ subject, onDone }) {
  const [paper, setPaper] = useState(null)
  const [answersFile, setAnswersFile] = useState(null)
  const [answers, setAnswers] = useState("separate")
  const [source, setSource] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const read = readSource(source)

  function chooser(set) {
    return (next) => {
      if (!next) return
      if (!/\.pdf$/i.test(next.name)) return setError("Choose a PDF.")
      if (next.size > MAX_MB * 1024 * 1024) return setError(`${next.name} is larger than ${MAX_MB} MB.`)
      setError("")
      set(next)
    }
  }

  const ready = paper && read.label && (answers !== "separate" || answersFile)

  async function submit(event) {
    event.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError("")
    const body = new FormData()
    body.append("subject_id", String(subject.id))
    body.append("source", read.label)
    body.append("answers", answers)
    body.append("file", paper)
    if (answers === "separate") body.append("answers_file", answersFile)
    try {
      const response = await fetch("/api/questions/papers/", { method: "POST", body, credentials: "include" })
      const data = await response.json().catch(() => ({}))
      if (response.ok) onDone(data)
      else setError(data.detail || "This paper could not be read.")
    } catch {
      setError("The upload did not reach the server. Check your connection and try again.")
    }
    setBusy(false)
  }

  return (
    <form className="grid gap-7" onSubmit={submit}>
      <label className="block">
        <span className="mb-2 block text-[13px] text-[#ADA898]">Source</span>
        <Input
          className="h-11 rounded-[6px] border-[#2E2C26]/55 bg-white/[0.035] px-4 text-[14px] text-[#ECE8DF]"
          disabled={busy}
          maxLength={200}
          placeholder="HSC 2025, or Abbotsleigh 2024"
          value={source}
          onChange={(event) => setSource(event.target.value)}
        />
        <span className="mt-2 block text-[12px] text-[#8C877A]" aria-live="polite">
          {!read.label
            ? "The name of the paper, then its year. \"HSC\" means the official HSC paper."
            : read.hint
              ? <span className="text-[#E0D4B0]">{read.hint}</span>
              : read.official
                ? `The official HSC paper, ${read.year}. Its essays come first in the essay bank.`
                : `${read.name} trial, ${read.year}.`}
        </span>
      </label>

      <FilePick busy={busy} file={paper} id="paper-pdf" label="Paper" onChoose={chooser(setPaper)} onClear={() => setPaper(null)} />

      <fieldset>
        <legend className="mb-3 text-[13px] text-[#ADA898]">Where are the answers?</legend>
        <div className="grid gap-2">
          {ANSWER_MODES.map(([value, title, detail]) => (
            <label
              className="flex cursor-pointer items-start gap-3 rounded-[8px] border border-[#2E2C26]/55 px-4 py-3 transition-colors has-checked:border-[#8D9AC4]/55 has-checked:bg-[#8D9AC4]/[0.07]"
              key={value}
            >
              <input checked={answers === value} className="mt-1 accent-[#8D9AC4]" disabled={busy} name="answers" type="radio" value={value} onChange={() => setAnswers(value)} />
              <span>
                <span className="block text-[14px] text-[#ECE8DF]">{title}</span>
                <span className="mt-0.5 block text-[12.5px] text-[#8C877A]">{detail}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {answers === "separate" && (
        <FilePick busy={busy} file={answersFile} id="answers-pdf" label="Answers or marking guidelines" onChoose={chooser(setAnswersFile)} onClear={() => setAnswersFile(null)} />
      )}

      {error && <p className="rounded-[6px] border border-[#E5A49B]/25 bg-[#E5A49B]/10 px-4 py-3 text-[13px] text-[#F2D3CE]" role="alert">{error}</p>}

      <Button className="h-11 w-fit rounded-[6px] bg-[#ECE8DF] px-6 text-[14px] font-semibold text-[#191711] hover:bg-[#ECE8DF]" disabled={!ready || busy} type="submit">
        {busy && <Loader2 className="size-4 animate-spin" />}
        {busy ? "Reading the paper…" : "Read paper"}
      </Button>
      <p className="-mt-3 text-[12px] text-[#8C877A]">Free: the paper is read without AI. Nothing is created until you send it.</p>
    </form>
  )
}
