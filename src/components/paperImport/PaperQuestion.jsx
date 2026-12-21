"use client"

import { memo, useContext, useRef, useState } from "react"
import Link from "next/link"
import { BookOpen, Check, ChevronDown, ImagePlus, Pencil, Plus, Send, Shapes, X } from "lucide-react"

import { MarkdownMath } from "@/components/MarkdownMath"
import { ScrapeSubject, SolutionPanel } from "@/components/bookletImport/SolutionPanel"
import { Guidelines } from "@/components/paperImport/Guidelines"
import { PaperVisual } from "@/components/paperImport/PaperVisual"
import { answerLabel, isSettled, plural } from "@/lib/bookletImport"
import { hasGuide, isEssayRoute, PAPER_DECISIONS, pictureData, STARTER_SCENE } from "@/lib/paperImport"
import { cn } from "@/lib/utils"

const STATE = {
  needs_decision: ["Needs a decision", "text-[#E0D4B0]"],
  blocked: ["Fix before sending", "text-[#EDBDB5]"],
  imported: ["Sent", "text-[#8C877A]"],
}
const ANSWER_TONE = { missing: "text-[#ADA898]", running: "text-[#A7B1D4]", ready: "text-[#B5D0B0]/80", needs_review: "text-[#E0D4B0]", mismatch: "text-[#E0D4B0]", outdated: "text-[#E0D4B0]", failed: "text-[#EDBDB5]" }
const LINK = "min-h-8 text-[12.5px] text-[#A7B1D4] underline-offset-4 hover:underline disabled:opacity-40"
const FIELD = "w-full rounded-[6px] border border-[#2E2C26]/70 bg-white/[0.035] px-3 py-2 text-[14px] leading-relaxed text-[#ECE8DF] outline-none focus:border-[#B4BDDD]/40"

function Text({ value, className = "text-[15px]" }) {
  return value ? <MarkdownMath className={cn("leading-[1.7] text-[#E4E0D8]", className)}>{value}</MarkdownMath> : null
}

function OfficialGuide({ guide, title = "Marking guidelines from the paper" }) {
  if (!hasGuide(guide)) return null
  return (
    <details className="group/guide mt-2 rounded-[8px] border border-[#2E2C26]/55 bg-[#191814] px-3 py-2">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-[12.5px] text-[#ADA898] hover:text-[#ECE8DF] [&::-webkit-details-marker]:hidden">
        <BookOpen className="size-3.5" />{title}
        <ChevronDown className="ml-auto size-3.5 transition-transform group-open/guide:rotate-180" />
      </summary>
      <div className="pt-3"><Guidelines compact guide={guide} /></div>
    </details>
  )
}

/** Everything typed in one go: question text, parts and options. Marks and the answer change in place. */
const PART_LABELS = "abcdefgh"

/** The label after the last part: a, b, c ... */
function nextLabel(parts) {
  const used = new Set(parts.map((part) => part.label.split("(")[0]))
  return [...PART_LABELS].find((letter) => !used.has(letter)) || ""
}

function Editor({ question, essay, busy, onSave, onCancel }) {
  const [text, setText] = useState(question.stem.text)
  const [parts, setParts] = useState(question.parts.map((part) => ({ label: part.label, lead: part.lead || "", text: part.text, marks: part.marks ?? "" })))
  const [removed, setRemoved] = useState([])
  const [options, setOptions] = useState(question.options.map((option) => ({ letter: option.letter, text: option.text })))
  const [stimulus, setStimulus] = useState((question.blocks || []).find((block) => block.added)?.text || "")
  const canHaveParts = question.type !== "mcq" && !essay
  const hasParts = parts.length > 0 || removed.length > 0
  const label = nextLabel(parts)

  function save() {
    const changes = { text }
    if (hasParts) {
      changes.parts = [
        ...removed.map((partLabel) => ({ label: partLabel, remove: true })),
        ...parts.map(({ isNew, ...part }) => ({ ...part, ...(isNew ? { add: true } : {}), marks: part.marks === "" ? null : Number(part.marks) })),
      ]
    }
    if (question.type === "mcq") changes.options = options
    if (essay) changes.stimulus = stimulus
    onSave(changes)
  }

  function removePart(index) {
    const part = parts[index]
    if (!part.isNew) setRemoved([...removed, part.label])
    setParts(parts.filter((_, i) => i !== index))
  }

  return (
    <div className="grid gap-4">
      <label className="grid gap-1.5">
        <span className="text-[12.5px] text-[#ADA898]">{parts.length ? "Stimulus and question text" : "Question"}</span>
        <textarea className={cn(FIELD, "min-h-[140px]")} value={text} onChange={(event) => setText(event.target.value)} />
        <span className="text-[11.5px] text-[#8C877A]">LaTeX. Money is written \$, tables as \begin{"{tabular}"}.</span>
      </label>
      {parts.map((part, index) => (
        <div className="grid gap-1.5" key={part.label}>
          <div className="flex items-center gap-3">
            <span className="text-[12.5px] text-[#ADA898]">Part ({part.label})</span>
            <label className="ml-auto flex items-center gap-2 text-[12px] text-[#8C877A]">
              <input className={cn(FIELD, "h-8 w-16 py-0 text-center")} inputMode="numeric" min="1" type="number" value={part.marks} onChange={(event) => setParts(parts.map((p, i) => (i === index ? { ...p, marks: event.target.value } : p)))} />
              marks
            </label>
            <button aria-label={`Remove part (${part.label})`} className="flex size-8 items-center justify-center rounded-[6px] text-[#8C877A] hover:text-[#EDBDB5]" type="button" onClick={() => removePart(index)}><X className="size-4" /></button>
          </div>
          <textarea className={cn(FIELD, "min-h-[70px]")} value={part.text} onChange={(event) => setParts(parts.map((p, i) => (i === index ? { ...p, text: event.target.value } : p)))} />
        </div>
      ))}
      {canHaveParts && label && (
        <button className={cn(LINK, "inline-flex w-fit items-center gap-1")} type="button" onClick={() => setParts([...parts, { label, lead: "", text: "", marks: "", isNew: true }])}>
          <Plus className="size-3.5" />Add part ({label})
        </button>
      )}
      {essay && (
        <label className="grid gap-1.5">
          <span className="text-[12.5px] text-[#ADA898]">Stimulus text (optional)</span>
          <textarea className={cn(FIELD, "min-h-[100px]")} placeholder="An extract or data the essay refers to. Pictures and graphs: add a screenshot instead." value={stimulus} onChange={(event) => setStimulus(event.target.value)} />
        </label>
      )}
      {options.length > 0 && (
        <div className="grid gap-2">
          <span className="text-[12.5px] text-[#ADA898]">Options</span>
          {options.map((option, index) => (
            <label className="flex items-center gap-3" key={option.letter}>
              <span className="w-5 text-[14px] font-semibold text-[#CAC6BE]">{option.letter}</span>
              <input className={cn(FIELD, "h-10 py-0")} value={option.text} onChange={(event) => setOptions(options.map((o, i) => (i === index ? { ...o, text: event.target.value } : o)))} />
            </label>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <button className="h-10 rounded-[6px] bg-[#ECE8DF] px-4 text-[13px] font-semibold text-[#191711] disabled:opacity-50" disabled={busy} type="button" onClick={save}>{busy ? "Saving" : "Save"}</button>
        <button className="h-10 rounded-[6px] border border-[#3A3731]/70 px-4 text-[13px] text-[#ADA898]" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}

/** Add a screenshot (chosen or pasted) or a diagram to draw, to the stem or a part. */
function AddVisual({ where, disabled, onAdd }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")

  async function add(file) {
    setBusy(true)
    setProblem("")
    try {
      await onAdd({ add: where, image: await pictureData(file) })
    } catch (failure) {
      setProblem(failure.message)
    }
    setBusy(false)
  }

  function paste(event) {
    const file = [...(event.clipboardData?.files || [])].find((item) => item.type.startsWith("image/"))
    if (file) {
      event.preventDefault()
      add(file)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <input accept="image/*" className="hidden" ref={input} type="file" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) add(file) }} />
      <button className={cn(LINK, "inline-flex items-center gap-1")} disabled={disabled || busy} type="button" onClick={() => input.current?.click()}>
        <ImagePlus className="size-3.5" />{busy ? "Adding" : "Add a screenshot"}
      </button>
      <input aria-label="Paste a screenshot here" className="h-8 w-44 rounded-[6px] border border-dashed border-[#3A3731]/70 bg-transparent px-2 text-[12px] text-[#8C877A] outline-none placeholder:text-[#6E6A60] focus:border-[#A7B1D4]/50" disabled={disabled || busy} placeholder="or paste one here" readOnly value="" onPaste={paste} />
      <button className={cn(LINK, "inline-flex items-center gap-1")} disabled={disabled || busy} type="button" onClick={() => onAdd({ add: where, scene: STARTER_SCENE }).catch((failure) => setProblem(failure.message))}>
        <Shapes className="size-3.5" />Draw a diagram
      </button>
      {problem && <span className="text-[12px] text-[#EDBDB5]" role="alert">{problem}</span>}
    </div>
  )
}

function EssayBody({ question, batchId, subjectId, locked, onVisual }) {
  const visuals = new Map(question.stem.visuals.map((visual) => [visual.id, visual]))
  const blocks = question.blocks || []
  // An essay typed in by the teacher has its question only in the text, not in the paper's blocks.
  const typed = !blocks.some((block) => block.type === "text")
  return (
    <div className="grid gap-1">
      {typed && <Text value={question.stem.text} />}
      {blocks.map((block, index) => {
        if (block.type === "visual") {
          const visual = visuals.get(block.id)
          return visual ? <PaperVisual batchId={batchId} key={block.id} locked={locked} subjectId={subjectId} visual={visual} onChange={(change) => onVisual(visual.id, change)} /> : null
        }
        if (block.type === "quote") return <blockquote className="my-2 border-l-2 border-[#433F37] pl-4" key={index}><Text className="text-[14.5px] text-[#CAC6BE]" value={block.text} /></blockquote>
        if (block.type === "source") return <p className="text-[12px] italic text-[#8C877A]" key={index}>{block.text.replace(/\\\$/g, "$")}</p>
        return <Text key={index} value={block.text} />
      })}
    </div>
  )
}

function Options({ question, locked, onAnswer }) {
  const answer = question.answer?.letter
  return (
    <div className="mt-3 grid gap-1.5">
      {question.options.map((option) => {
        const right = option.letter === answer
        return (
          <div className={cn("flex items-start gap-3 rounded-[8px] border px-3 py-2", right ? "border-[#9DBF98]/40 bg-[#9DBF98]/[0.07]" : "border-[#2E2C26]/55")} key={option.letter}>
            <button
              aria-label={right ? `Option ${option.letter} is correct` : `Mark option ${option.letter} as correct`}
              aria-pressed={right}
              className={cn("mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold", right ? "border-[#9DBF98] bg-[#9DBF98] text-[#191711]" : "border-[#433F37] text-[#ADA898] hover:border-[#9DBF98]/70")}
              disabled={locked}
              type="button"
              onClick={() => onAnswer(right ? "" : option.letter)}
            >
              {right ? <Check className="size-3.5" /> : option.letter}
            </button>
            <Text className="text-[14.5px]" value={option.text} />
          </div>
        )
      })}
      <p className="text-[12px] text-[#8C877A]">
        {answer
          ? `Correct answer ${answer}, ${question.answer.how}.`
          : "The answers did not say which option is correct. Click the correct one, or let the AI work it out with the explanation."}
      </p>
    </div>
  )
}

function PaperQuestionCard({ batchId, question, decisions = PAPER_DECISIONS, picked, state, answer, job, sent, result, slug, locked, saved, onPick, onDecide, onEdit, onAnswered }) {
  const subjectId = useContext(ScrapeSubject)
  const [open, setOpen] = useState(state === "needs_decision" || state === "blocked")
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const essay = isEssayRoute(question)
  const [label, tone] = sent ? STATE.imported : STATE[state] || ["", ""]
  const checks = (question.needs || []).filter((need) => need.kind === "check")
  const blocked = (question.needs || []).filter((need) => need.kind === "blocked")

  async function change(changes) {
    setBusy(true)
    setProblem("")
    try {
      await onEdit(question.id, changes)
      setEditing(false)
    } catch (failure) {
      setProblem(failure.message)
    }
    setBusy(false)
  }

  const onVisual = (visualId, visualChange) => change({ visual: { id: visualId, ...visualChange } })
  const canAdd = !locked && !sent && !editing
  const addTo = (where) => canAdd && <AddVisual disabled={busy} where={where} onAdd={(visual) => onEdit(question.id, { visual })} />
  const empty = !question.stem.text.trim() && !question.stem.visuals.length && !question.parts.some((part) => part.text.trim() || part.visuals.length)
  const visualsFor = (items) => items.map((visual) => (
    <PaperVisual batchId={batchId} key={visual.id} locked={locked || Boolean(sent)} subjectId={subjectId} visual={visual} onChange={(c) => onVisual(visual.id, c)} />
  ))

  return (
    <article className={cn("overflow-hidden rounded-[10px] border bg-[#1B1A16]", picked ? "border-[#8D9AC4]/45" : "border-[#2E2C26]/70")}>
      <header className="flex items-center gap-3 px-4">
        <input
          aria-label={`Select question ${question.number}`}
          checked={picked}
          className="size-4 shrink-0 accent-[#8D9AC4]"
          disabled={locked || Boolean(sent) || state === "blocked"}
          type="checkbox"
          onChange={(event) => onPick(question.id, event.target.checked)}
        />
        <button aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left" type="button" onClick={() => setOpen(!open)}>
          <span className="shrink-0 text-[14.5px] font-semibold text-[#ECE8DF]">Question {question.number}</span>
          {question.paper_number && <span className="shrink-0 text-[12px] text-[#8C877A]">(question {question.paper_number} in the paper)</span>}
          <span className="shrink-0 text-[12px] text-[#8C877A]">{plural(question.marks || 0, "mark")}</span>
          {question.placeholder && empty && <span className="shrink-0 rounded-full border border-[#E0D4B0]/40 px-2 py-0.5 text-[11px] text-[#E0D4B0]">Not found: fill in</span>}
          <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-[11px]", essay ? "border-[#C9B98F]/35 text-[#E0D4B0]" : "border-[#3A3731] text-[#ADA898]")}>
            {essay ? "Essay bank" : "Moderation"}
          </span>
          {!open && <span className="min-w-0 flex-1 truncate text-[13px] text-[#8C877A]">{question.stem.text.replace(/\s+/g, " ").slice(0, 140) || question.parts[0]?.text}</span>}
          <span className={cn("ml-auto shrink-0 text-[12px]", tone)}>{label}</span>
          {!essay && !sent && answer && <span className={cn("hidden shrink-0 text-[11px] md:inline", ANSWER_TONE[answer])}>{answerLabel(question, answer)}</span>}
          <ChevronDown className={cn("size-4 shrink-0 text-[#8C877A] transition-transform", open && "rotate-180")} />
        </button>
      </header>

      {open && (
        <div className="grid gap-3 border-t border-[#2E2C26]/55 px-4 py-4 sm:px-6">
          {blocked.filter((need) => need.key !== "essay").map((need) => <p className="text-[13px] text-[#EDBDB5]" key={need.id}>{need.message}</p>)}
          {checks.map((need) => (
            <label className="flex items-start gap-2 text-[13px] text-[#E0D4B0]" key={need.id}>
              <input checked={isSettled(need, decisions)} className="mt-1 accent-[#C9B98F]" disabled={locked || Boolean(sent)} type="checkbox" onChange={(event) => onDecide(question.id, { acknowledged: event.target.checked ? [...(decisions.acknowledged || []), need.id] : (decisions.acknowledged || []).filter((id) => id !== need.id) })} />
              <span>{need.message} <span className="text-[#8C877A]">I checked this.</span></span>
            </label>
          ))}

          {question.placeholder && empty && !editing && !sent && (
            <div className="grid gap-2 rounded-[8px] border border-dashed border-[#E0D4B0]/30 px-4 py-3">
              <p className="text-[13px] text-[#E0D4B0]">{(question.checks || []).find((check) => check.id === "missing")?.message || "This question could not be read from the PDF, often because it is a picture. Type it in, or add a screenshot of it."}</p>
              <button className="h-9 w-fit rounded-[6px] bg-[#ECE8DF] px-3 text-[13px] font-semibold text-[#191711] disabled:opacity-50" disabled={locked || busy} type="button" onClick={() => setEditing(true)}>Type it in</button>
            </div>
          )}
          {editing ? (
            <Editor busy={busy} essay={essay} question={question} onCancel={() => { setEditing(false); setProblem("") }} onSave={change} />
          ) : essay ? (
            <>
              <EssayBody batchId={batchId} locked={locked || Boolean(sent)} question={question} subjectId={subjectId} onVisual={onVisual} />
              {addTo("stem")}
            </>
          ) : (
            <>
              <Text value={question.stem.text} />
              {visualsFor(question.stem.visuals)}
              {addTo("stem")}
              {question.type === "mcq" && <Options locked={locked || Boolean(sent) || busy} question={question} onAnswer={(letter) => change({ answer: letter })} />}
              {question.parts.map((part) => (
                <div className="grid gap-1 border-t border-[#2E2C26]/40 pt-3" key={part.label}>
                  {part.lead && <Text value={part.lead} />}
                  <div className="flex items-start gap-3">
                    <span className="pt-1 text-[14px] font-semibold text-[#CAC6BE]">({part.label})</span>
                    <div className="min-w-0 flex-1"><Text value={part.text} /></div>
                    <span className={cn("shrink-0 pt-1 text-[12px]", part.marks ? "text-[#8C877A]" : "text-[#E0D4B0]")}>
                      {part.marks ? `${plural(part.marks, "mark")}${part.marks_from ? " (from the guidelines)" : ""}` : "No marks: edit to add them"}
                    </span>
                  </div>
                  {visualsFor(part.visuals)}
                  {addTo(part.label)}
                  <OfficialGuide guide={part.official} />
                </div>
              ))}
            </>
          )}
          {!editing && <OfficialGuide guide={question.official} />}

          {problem && <p className="rounded-[6px] border border-[#E5A49B]/20 bg-[#E5A49B]/10 px-3 py-2 text-[13px] text-[#F2D3CE]" role="alert">{problem}</p>}
          {result?.status === "failed" && <p className="rounded-[6px] border border-[#E5A49B]/20 bg-[#E5A49B]/10 px-3 py-2 text-[13px] text-[#F2D3CE]" role="alert">Not sent: {(result.errors || []).join(" ")}</p>}
          {!result && question.last_error && <p className="text-[13px] text-[#EDBDB5]">Last time this could not be sent: {question.last_error}</p>}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {sent ? (
              sent.essay
                ? <Link className={LINK} href={`/subjects/${slug}/essays?essay=${sent.essay}`}>Open in the essay bank</Link>
                : <span className="text-[12.5px] text-[#8C877A]">In moderation.</span>
            ) : (
              <>
                {!editing && <button className={cn(LINK, "inline-flex items-center gap-1")} disabled={locked || busy} type="button" onClick={() => setEditing(true)}><Pencil className="size-3" />Edit question</button>}
                <button className={cn(LINK, "inline-flex items-center gap-1")} disabled={locked || busy} type="button" onClick={() => change({ route: essay ? "moderation" : "essay" })}>
                  <Send className="size-3" />{essay ? "Send to moderation instead (it is really a short answer question)" : "Send to the essay bank instead"}
                </button>
              </>
            )}
          </div>
          {essay && !sent && <p className="text-[12px] text-[#8C877A]">Essays go to the essay bank, not to moderation or the question bank. They are never marked.</p>}
        </div>
      )}

      {open && !essay && !sent && (
        <SolutionPanel
          batchId={batchId}
          decisions={decisions}
          job={job}
          locked={locked}
          question={question}
          saved={saved}
          onAnswered={onAnswered}
          onDecide={(change) => onDecide(question.id, change)}
        />
      )}
    </article>
  )
}

export const PaperQuestion = memo(PaperQuestionCard)
