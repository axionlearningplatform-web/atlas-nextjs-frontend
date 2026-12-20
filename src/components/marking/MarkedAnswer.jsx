"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Check, ChevronDown, Loader2, Minus } from "lucide-react"

import { NUMBER_COLOURS, PageViewer } from "@/components/marking/PageViewer"
import { ReadingCheck } from "@/components/marking/ReadingCheck"
import { Segments } from "@/components/marking/Segments"
import { TypedAnswer } from "@/components/marking/TypedAnswer"
import { CriterionDiagram } from "@/components/WorkedSolution"
import { criteriaGroups, formatMarks, KINDS, noteTitle, numberedNotes, pageNotices, regions, targetOfLine } from "@/lib/markedAnswer"
import { partLabel } from "@/lib/questionText"
import { cn } from "@/lib/utils"
import { decompressStrokeData } from "@/services/handwriting/stroke_compressor"

const CHIPS = {
  gap: "bg-[#d9776a]/16 text-[#eeb4aa]",
  slip: "bg-[#A1ABD5]/16 text-[#C4CCEC]",
  tip: "bg-white/[0.07] text-[#BEBAB2]",
  good: "bg-[#8fb489]/16 text-[#b9d6b3]",
}

/** Waiting for the marking. One request does everything, so no invented progress steps. */
export function MarkingProgress() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 12_000)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <div className="mt-5 flex items-center gap-4 rounded-2xl border border-[#2E2C26] bg-[#1F1D19] px-5 py-5" role="status">
      <Loader2 className="size-5 shrink-0 animate-spin text-[#A7B1D4]" />
      <div>
        <p className="text-[15px] text-[#ECE8DF]">Reading and marking your working</p>
        <p className="mt-0.5 text-[13px] text-[#8C877A]">{slow ? "Taking a little longer than usual. Your work is safe." : "This usually takes a few seconds."}</p>
      </div>
    </div>
  )
}

/** Nothing was marked. The answer stays open so the student can add to it. */
export function NotMarked({ refusal, onForce }) {
  const { verdict, message } = refusal.gate
  return (
    <div className="mt-5 rounded-2xl border border-[#2E2C26] bg-[#1F1D19] px-5 py-4" role="status">
      <p className="text-[15px] leading-relaxed text-[#E2DED6]">{message}</p>
      {verdict !== "blank" && onForce && (
        <button
          className="mt-3 inline-flex h-11 items-center gap-2 rounded-xl border border-[#433F37] px-4 text-[14px] text-[#ADA898] transition-colors hover:text-[#ECE8DF]"
          onClick={onForce}
          type="button"
        >
          Mark it anyway
        </button>
      )}
    </div>
  )
}

function Marks({ awarded, max, className }) {
  return <span className={cn("whitespace-nowrap tabular-nums", className)}>{formatMarks(awarded)}/{formatMarks(max)}</span>
}

function Note({ note, chosen, quote, onSelect }) {
  const kind = KINDS[note.kind] || KINDS.style
  const onPage = note.lines.length > 0
  const body = (
    <>
      <span className="flex flex-wrap items-center gap-2">
        {note.number && (
          <span aria-hidden="true" className={cn("flex size-[20px] items-center justify-center rounded-full text-[12px] font-semibold tabular-nums text-[#191610]", NUMBER_COLOURS[note.kind])}>{note.number}</span>
        )}
        <span className={cn("rounded-lg px-1.5 py-0.5 text-[12px] font-medium", CHIPS[kind.tone])}>{kind.label}</span>
        <span className="text-[14px] font-medium text-[#ECE8DF]"><Segments value={noteTitle(note.label)} /></span>
      </span>
      {note.why?.length > 0 && <span className="mt-1.5 block text-[14px] leading-relaxed text-[#B7B3AB]"><Segments value={note.why} /></span>}
      {note.fix?.length > 0 && (
        <span className="mt-2.5 grid gap-px overflow-hidden rounded-[6px] bg-white/[0.06] text-[14px] text-[#ECE8DF]">
          {quote?.length > 0 && note.kind !== "style" && (
            <span className="block bg-[#1F1D19] px-3 py-2">
              <span className="block text-[12px] text-[#98948C]">You wrote</span>
              <span className="block leading-loose"><Segments large value={quote} /></span>
            </span>
          )}
          <span className="block bg-[#151a14] px-3 py-2">
            <span className="block text-[12px] text-[#94a78f]">{note.kind === "style" ? "Try" : "Should be"}</span>
            <span className="block leading-loose"><Segments large value={note.fix} /></span>
          </span>
        </span>
      )}
    </>
  )
  const look = cn("block w-full rounded-xl px-3 py-3 text-left transition-colors", chosen ? "bg-[#8D9AC4]/12 shadow-[inset_2px_0_0_#A7B1D4]" : "bg-white/[0.025]")
  return onPage ? (
    <button aria-pressed={chosen} className={cn(look, "hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-[#A7B1D4]")} data-note={note.id} onClick={onSelect} type="button">{body}</button>
  ) : <div className={look} data-note={note.id}>{body}</div>
}

const ROUTES = { alternative: "Another valid method", carried: "Right for your own value" }

function Criterion({ criterion, open, onToggle, chosen, children }) {
  const earned = criterion.state === "earned"
  const partial = criterion.state === "partial"
  const Icon = earned ? Check : Minus
  const hasMore = Boolean(children)
  return (
    <li className={cn("rounded-xl border transition-colors", chosen ? "border-[#8D9AC4]/45" : "border-transparent", earned ? "bg-[#8fb489]/[0.09]" : partial ? "bg-[#A1ABD5]/[0.08]" : "bg-white/[0.025]")} data-criterion={criterion.id}>
      <button aria-expanded={hasMore ? open : undefined} className="grid min-h-12 w-full grid-cols-[22px_minmax(0,1fr)_auto] items-start gap-3 rounded-xl px-3 py-3 text-left focus-visible:outline-2 focus-visible:outline-[#A7B1D4]" onClick={onToggle} type="button">
        <span aria-hidden="true" className={cn("mt-px flex size-[20px] items-center justify-center rounded-full", earned ? "bg-[#8fb489]/25 text-[#c3dfbd]" : partial ? "bg-[#A1ABD5]/25 text-[#C4CCEC]" : "bg-white/[0.07] text-[#8C877A]")}>
          <Icon className="size-3" strokeWidth={3} />
        </span>
        <span className={cn("text-[14px] leading-relaxed", earned || partial ? "text-[#ECE8DF]" : "text-[#98948D]")}>
          <Segments value={criterion.text} />
          {criterion.state === "unreadable" && <span className="mt-0.5 block text-[13px] text-[#BBC3E2]">This part could not be read clearly.</span>}
          {criterion.awarded > 0 && ROUTES[criterion.route] && <span className="mt-0.5 block text-[13px] text-[#a9c2a4]">{ROUTES[criterion.route]}</span>}
        </span>
        <span className="flex items-center gap-1.5 pt-px">
          <Marks awarded={criterion.awarded} className={cn("text-[14px] font-medium", criterion.awarded > 0 ? "text-[#ECE8DF]" : "text-[#8C877A]")} max={criterion.max} />
          <ChevronDown className={cn("size-4 text-[#8C877A] transition-transform", open && "rotate-180", !hasMore && "invisible")} />
        </span>
      </button>
      {open && hasMore && <div className="grid gap-2 px-3 pb-3">{children}</div>}
    </li>
  )
}

function usePages(result, strokeData) {
  const [ink, setInk] = useState(null)
  useEffect(() => {
    let current = true
    if (result.mode === "draw" && strokeData) decompressStrokeData(strokeData).then((data) => current && setInk(data)).catch(() => {})
    return () => { current = false }
  }, [result.mode, strokeData])
  return useMemo(() => {
    const places = regions(result)
    const onPage = (number) => places.filter((region) => region.page === number)
    if (result.mode === "draw") {
      return ink ? (result.pages?.marked || []).map((number) => ({
        number, width: Number(ink.width) || 820, height: Number(ink.height) || 1060, strokes: ink.pages?.[number - 1]?.strokes || [], regions: onPage(number),
      })) : []
    }
    return (result.images || []).map((image) => ({ number: image.page, width: image.width, height: image.height, src: image.src, regions: onPage(image.page) }))
  }, [ink, result])
}

/** The marked answer: the mark, the student's own pages with the marked lines, and the criteria. */
export function MarkedAnswer({ result, question, strokeData = null, onReread = null }) {
  const typed = result.mode === "type"
  const pages = usePages(result, strokeData)
  const { groups, loose } = useMemo(() => criteriaGroups(result, question), [result, question])
  const notes = useMemo(() => numberedNotes(result), [result])
  const list = useRef(null)
  const [selection, setSelection] = useState(null)           // { type, id, criterion, lines }
  const [focus, setFocus] = useState(null)
  const [pageNumber, setPageNumber] = useState(null)
  const [toggled, setToggled] = useState({})
  const selected = selection?.lines || []
  const raw = new Map((result.blocks || []).map((block) => [block.id, block]))
  // Open from the start: criteria with something to learn or something done well.
  const isOpen = (c) => toggled[c.id] ?? (c.awarded < c.max || c.notes.length > 0)
  const full = result.marks.awarded >= result.marks.max
  const anyGiven = (result.criteria || []).some((c) => c.given)
  const notices = pageNotices(result)
  const chosenNote = selection?.type === "note" ? notes.find((n) => n.id === selection.id) : null

  function show(target) {
    setSelection(target)
    const line = target.lines[0]
    if (!line) return
    setPageNumber(Number(line.split(".")[0]))
    setFocus({ line })                        // a new object each time, so the same line can be shown twice
  }

  function pick(target) {
    if (selection?.type === target.type && selection.id === target.id) setSelection(null)
    else show(target)
  }

  // From the page to the list: open the matching criterion and bring its note into view.
  function pickLine(lineId) {
    const target = targetOfLine(result, lineId)
    if (selection?.type === target.type && selection.id === target.id) return setSelection(null)
    setSelection(target)
    if (target.criterion) setToggled({ ...toggled, [target.criterion]: true })
    requestAnimationFrame(() => {
      const row = list.current?.querySelector(target.type === "note" ? `[data-note="${target.id}"]` : `[data-criterion="${target.id}"]`)
      // Beside the page only: on a narrow screen the note is shown under the page instead of jumping away.
      if (row && list.current.offsetLeft > list.current.parentElement.offsetLeft + 50) row.scrollIntoView({ block: "nearest", behavior: "smooth" })
    })
  }

  const noteCard = (note) => {
    // With no exact quote, the whole line the note is about.
    const line = note.lines.length === 1 ? raw.get(note.lines[0]) : null
    return <Note chosen={selection?.type === "note" && selection.id === note.id} key={note.id} note={note} onSelect={() => pick({ type: "note", id: note.id, criterion: note.criterion, lines: note.lines })} quote={line?.text} />
  }

  return (
    <div className="@container mt-5 grid gap-4">
      <section aria-label="Your mark" className="rounded-2xl border border-[#2E2C26] bg-[#1F1D19] px-6 py-6">
        <div className="grid gap-x-7 gap-y-3 @xl:grid-cols-[auto_minmax(0,1fr)] @xl:items-center">
          <p aria-label={`${formatMarks(result.marks.awarded)} out of ${formatMarks(result.marks.max)} marks`} className="text-[#ECE8DF]">
            <span className="text-[52px] leading-none tabular-nums">{formatMarks(result.marks.awarded)}</span>
            <span className="text-[22px] text-[#8C877A]"> / {formatMarks(result.marks.max)}</span>
          </p>
          <div className="min-w-0 max-w-[70ch]">
            {result.overview?.length > 0 && <p className="text-[16px] leading-relaxed text-[#D8D4CC]"><Segments value={result.overview} /></p>}
            {!full && result.next_step?.length > 0 && <p className="mt-2 text-[14px] leading-relaxed text-[#A7B1D4]"><span className="font-medium">Next time: </span><Segments value={result.next_step} /></p>}
          </div>
        </div>
        {result.topics?.length > 0 && (
          <p className="mt-4 border-t border-[#2E2C26] pt-3 text-[13px] text-[#8C877A]">{full ? "You showed: " : "To revise: "}<span className="text-[#B7B3AB]">{result.topics.map((topic) => topic.name.replace(/\$/g, "")).join(", ")}</span></p>
        )}
        {(result.unsure || notices.length > 0) && (
          <div className="mt-3 grid gap-1 text-[13px] text-[#ACA8A0]">
            {result.unsure && <p>Parts of this answer were hard to mark with certainty. Check it against the worked solution.</p>}
            {notices.map((notice) => <p key={notice}>{notice}</p>)}
          </div>
        )}
      </section>

      {typed && (
        <div>
          <TypedAnswer onSelect={pickLine} result={result} selected={selected} />
          {chosenNote && <div className="mt-2 rounded-xl border border-[#8D9AC4]/30 bg-[#1B1A16] p-1">{noteCard(chosenNote)}</div>}
          <p className="mt-2 text-[13px] text-[#8C877A]">Tap a shaded line to see why, or tap a criterion to see where you earned it.</p>
        </div>
      )}

      <div className={cn("grid items-start gap-4", pages.length > 0 && "@3xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]")}>
        {pages.length > 0 && (
          <div className="min-w-0 @3xl:sticky @3xl:top-[84px]">
            <PageViewer focus={focus} onPage={setPageNumber} onSelect={pickLine} pageNumber={pageNumber ?? notes.find((n) => n.number && n.lines.length)?.lines[0].split(".")[0] * 1} pages={pages} selected={selected} />
            {chosenNote && <div className="mt-2 rounded-xl border border-[#8D9AC4]/30 bg-[#1B1A16] p-1 @3xl:hidden">{noteCard(chosenNote)}</div>}
            <p className="mt-2 text-[13px] text-[#8C877A]">Tap a shaded line to see why, or tap a criterion to see where you earned it.</p>
          </div>
        )}
        <section aria-label="Marking criteria" className="min-w-0 rounded-2xl border border-[#2E2C26] bg-[#1F1D19] p-5" ref={list}>
          <h2 className="text-[18px] font-semibold text-[#ECE8DF]">Marking criteria</h2>
          {!anyGiven && <p className="mt-1 text-[13px] text-[#8C877A]">This question has no written criteria, so the marker set out what each mark was for.</p>}
          <div className="mt-3 grid gap-5">
            {groups.map((group) => (
              <div key={group.key}>
                {group.label && groups.length > 1 && (
                  <h3 className="mb-2 flex items-baseline justify-between px-1 text-[15px] text-[#ECE8DF] font-semibold">Part {partLabel(group.label)}<Marks awarded={group.awarded} max={group.max} /></h3>
                )}
                <ul className="grid gap-2">
                  {group.criteria.map((criterion) => {
                    // A note already says it, and the marker's own points can repeat themselves: shown only when it adds something.
                    const remark = criterion.note?.length > 0 && JSON.stringify(criterion.note) !== JSON.stringify(criterion.text) && criterion.notes.length === 0
                    return (
                      <Criterion
                        chosen={selection?.criterion === criterion.id}
                        criterion={criterion}
                        key={criterion.id}
                        onToggle={() => {
                          const opening = !isOpen(criterion)
                          setToggled({ ...toggled, [criterion.id]: opening })
                          if (criterion.evidence.length && selection?.id !== criterion.id) show({ type: "criterion", id: criterion.id, criterion: criterion.id, lines: criterion.evidence })
                          else setSelection(null)
                        }}
                        open={isOpen(criterion)}
                      >
                        {(remark || criterion.notes.length > 0 || criterion.visual) ? (
                          <>
                            {remark && <p className="pl-[34px] text-[14px] leading-relaxed text-[#ADA898]"><Segments value={criterion.note} /></p>}
                            {criterion.notes.map(noteCard)}
                            {criterion.visual && <CriterionDiagram visual={criterion.visual} />}
                          </>
                        ) : null}
                      </Criterion>
                    )
                  })}
                </ul>
              </div>
            ))}
            {loose.length > 0 && (
              <div>
                <h3 className="mb-2 px-1 text-[15px] text-[#ECE8DF] font-semibold">Also worth knowing</h3>
                <div className="grid gap-2">{loose.map(noteCard)}</div>
              </div>
            )}
          </div>
        </section>
      </div>

      {!typed && <ReadingCheck onReread={onReread} result={result} />}
    </div>
  )
}
