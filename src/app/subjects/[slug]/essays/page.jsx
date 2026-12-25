"use client"

import { useEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { ChevronDown, Eye, Loader2, Pencil, PenLine, ScrollText, Trash2, X } from "lucide-react"
import useSWR from "swr"

import { MarkdownMath } from "@/components/MarkdownMath"
import { draftOf, EssayEditMode, payloadOf, previewBlocks } from "@/components/essays/EssayEditMode"
import { EmptyState, Loading, NotAvailable, Page, sendJson } from "@/components/org/OrgUI"
import { Guidelines } from "@/components/paperImport/Guidelines"
import { DrawnSvg } from "@/components/paperImport/PaperVisual"
import { Input } from "@/components/ui/input"
import fetcher from "@/lib/fetcher"
import { groupEssays, hasGuide, readSource } from "@/lib/paperImport"
import { hasEssayBank } from "@/lib/scrapers"
import { cn } from "@/lib/utils"

const imageUrl = (essayId, key) => `/api/questions/essays/${essayId}/images/${encodeURIComponent(key)}`

/** The question itself: the first paragraph of the prompt, without the stimulus. */
function questionLine(prompt) {
  return String(prompt || "").split(/\n\s*\n/)[0].replace(/\s+/g, " ").trim()
}

function Preview({ essay }) {
  const preview = essay.preview
  if (preview?.kind === "svg") {
    return <DrawnSvg className="h-full items-center [&_svg]:max-h-[150px]" label={preview.alt} svg={preview.svg} />
  }
  if (preview?.kind === "image") {
    // eslint-disable-next-line @next/next/no-img-element -- served by our API
    return <img alt={preview.alt || "Stimulus"} className="mx-auto max-h-[150px] max-w-full rounded-[4px] bg-white object-contain" loading="lazy" src={imageUrl(essay.id, preview.key)} />
  }
  if (preview?.text) {
    return <p className="line-clamp-6 border-l border-ax-line-3 pl-3 text-left text-[11.5px] italic leading-[1.55] text-ax-muted">{preview.text.replace(/\\\$/g, "$").replace(/\\[a-z]+\{[^}]*\}|\\hline|&|\\\\/g, " ")}</p>
  }
  return (
    <span className="flex flex-col items-center gap-2 text-[11px] text-ax-faint">
      <ScrollText className="size-6 text-ax-line-3" strokeWidth={1.4} />
      No stimulus
    </span>
  )
}

/** A small page: what the essay asks, and the first diagram or picture of its stimulus. */
function EssayCard({ essay, showSource, onOpen }) {
  return (
    <button
      className="group flex aspect-[3/4] min-w-0 flex-col rounded-[10px] border border-ax-line bg-ax-surface p-4 text-left transition-colors hover:border-ax-peri/50 hover:bg-ax-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ax-peri"
      type="button"
      onClick={() => onOpen(essay.id)}
    >
      <span className="flex items-baseline justify-between gap-2 font-mono text-[11.5px] text-ax-muted">
        <span className="truncate">{showSource ? essay.source : `Question ${essay.number ?? ""}`}</span>
        <span className="shrink-0">{essay.marks} marks</span>
      </span>
      {showSource && essay.number && <span className="mt-0.5 font-mono text-[11.5px] text-ax-faint">Question {essay.number}</span>}
      <span className="mt-3 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-[6px] bg-ax-sidebar p-2">
        <Preview essay={essay} />
      </span>
      <span className="mt-3 line-clamp-4 text-[13.5px] leading-[1.5] text-ax-text-a group-hover:text-ax-text-hi">
        {questionLine(essay.prompt).replace(/\\\$/g, "$")}
      </span>
    </button>
  )
}

function YearGroup({ year, essays, showSource, onOpen }) {
  return (
    <section className="grid gap-4">
      <h3 className="font-mono text-[13px] text-ax-text-2">{year}</h3>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
        {essays.map((essay) => <EssayCard essay={essay} key={essay.id} showSource={showSource} onOpen={onOpen} />)}
      </div>
    </section>
  )
}

function Stimulus({ essay }) {
  return (
    <div className="grid gap-2">
      {(essay.stimulus || []).map((block, index) => {
        if (block.type === "visual") {
          const visual = block.visual || {}
          return visual.kind === "svg"
            ? <div className="my-4 rounded-[10px] border border-ax-line bg-ax-sidebar p-4" key={index}><DrawnSvg label={visual.alt} svg={visual.svg} /></div>
            : (
              <figure className="my-4 rounded-[10px] border border-ax-line bg-ax-sidebar p-4" key={index}>
                {/* eslint-disable-next-line @next/next/no-img-element -- served by our API */}
                <img alt={visual.alt || "Stimulus"} className="mx-auto max-h-[560px] max-w-full rounded-[4px] bg-white object-contain" src={visual.image || imageUrl(essay.id, visual.key)} />
              </figure>
            )
        }
        if (block.type === "quote") {
          return <blockquote className="my-3 border-l-2 border-ax-line-strong pl-5" key={index}><MarkdownMath className="text-[16px] leading-[1.75] text-ax-text-d">{block.text}</MarkdownMath></blockquote>
        }
        if (block.type === "source") return <p className="text-[12.5px] italic text-ax-muted" key={index}>{block.text.replace(/\\\$/g, "$")}</p>
        return <MarkdownMath className="text-[17px] leading-[1.75] text-ax-text" key={index}>{block.text}</MarkdownMath>
      })}
    </div>
  )
}

/** Full screen and view only, like the marking page without its tabs: the essay, then its guidelines. */
function EssayViewer({ essayId, subjectId, onClose, onChanged }) {
  const { data: essay, error, mutate } = useSWR(`/api/questions/essays/${essayId}/`, fetcher, { revalidateOnFocus: false })
  const [editing, setEditing] = useState(false)
  const [source, setSource] = useState("")
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  // Edit mode (coordinators): a copy of the essay, changed piece by piece and saved in one go.
  const [draft, setDraft] = useState(null)
  const [previewing, setPreviewing] = useState(false)
  const [changed, setChanged] = useState(false)
  const read = readSource(source)

  const changeDraft = (next) => { setDraft(next); setChanged(true) }
  const startEditing = () => { setDraft(draftOf(essay)); setChanged(false); setPreviewing(false); setEditing(false); setProblem("") }
  const leaveEditing = () => { setDraft(null); setPreviewing(false); setChanged(false); setProblem("") }
  const discardOk = () => !draft || !changed || window.confirm("Leave without saving your changes to this essay?")
  const close = () => { if (discardOk()) onClose() }

  async function saveDraft() {
    setBusy(true)
    setProblem("")
    try {
      await mutate(await sendJson(`/api/questions/essays/${essayId}/content`, "PUT", payloadOf(draft)), { revalidate: false })
      leaveEditing()
      await onChanged()
    } catch (failure) {
      setProblem(failure.message)
    }
    setBusy(false)
  }

  useEffect(() => {
    // Escape closes the essay only when nothing is being edited: in edit mode it would lose the changes.
    const onKey = (event) => { if (event.key === "Escape" && !draft) onClose() }
    window.addEventListener("keydown", onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose, draft])

  async function saveSource() {
    setBusy(true)
    setProblem("")
    try {
      await mutate(await sendJson(`/api/questions/essays/${essayId}/`, "PATCH", { source }), { revalidate: false })
      setEditing(false)
      await onChanged()
    } catch (failure) {
      setProblem(failure.message)
    }
    setBusy(false)
  }

  async function remove() {
    if (!window.confirm("Delete this essay from the essay bank? Its paper import can send it again.")) return
    setBusy(true)
    try {
      await sendJson(`/api/questions/essays/${essayId}/`, "DELETE", {})
      await onChanged()
      onClose()
    } catch (failure) {
      setProblem(failure.message)
      setBusy(false)
    }
  }

  // On the body: the page's entrance animation would otherwise keep it inside the page, beside the sidebar.
  return createPortal(
    <div aria-label="Essay" aria-modal="true" className="fixed inset-0 z-[60] overflow-y-auto bg-ax-page text-ax-text" role="dialog">
      <header className="sticky top-0 z-10 flex items-center gap-4 border-b border-ax-line bg-ax-page/95 px-6 py-3 backdrop-blur md:px-10">
        <p className="min-w-0 flex-1 truncate font-mono text-[13px] text-ax-text-2">
          {essay ? [draft && (previewing ? "Previewing your changes" : "Editing"), essay.source, essay.number && `Question ${essay.number}`, `${essay.marks} marks`].filter(Boolean).join(" · ") : "Essay"}
        </p>
        {draft ? (
          <>
            <button className={cn("inline-flex h-9 items-center gap-1.5 rounded-[6px] px-3 text-[13px] hover:text-ax-text", previewing ? "text-ax-text" : "text-ax-text-2")} type="button" onClick={() => setPreviewing(!previewing)}>
              {previewing ? <><PenLine className="size-3.5" />Back to editing</> : <><Eye className="size-3.5" />Preview</>}
            </button>
            <button className="h-9 rounded-[6px] border border-ax-line-3/70 px-3 text-[13px] text-ax-text-2 hover:text-ax-text" disabled={busy} type="button" onClick={() => { if (discardOk()) leaveEditing() }}>Cancel</button>
            <button className="h-9 rounded-[6px] bg-ax-text px-4 text-[13px] font-semibold text-ax-on-strong disabled:opacity-50" disabled={busy} type="button" onClick={saveDraft}>{busy ? "Saving" : "Save"}</button>
          </>
        ) : essay?.can_edit && !editing && (
          <>
            {essay.can_edit_content && (
              <button className="inline-flex h-9 items-center gap-1.5 rounded-[6px] px-3 text-[13px] text-ax-text-2 hover:text-ax-text" type="button" onClick={startEditing}><PenLine className="size-3.5" />Edit essay</button>
            )}
            <button className="inline-flex h-9 items-center gap-1.5 rounded-[6px] px-3 text-[13px] text-ax-text-2 hover:text-ax-text" type="button" onClick={() => { setSource(essay.source); setEditing(true) }}><Pencil className="size-3.5" />Source</button>
            <button className="inline-flex h-9 items-center gap-1.5 rounded-[6px] px-3 text-[13px] text-ax-text-2 hover:text-ax-bad-soft" disabled={busy} type="button" onClick={remove}><Trash2 className="size-3.5" />Delete</button>
          </>
        )}
        <button aria-label="Close" className="flex size-9 items-center justify-center rounded-[6px] text-ax-text-2 hover:bg-ax-raised hover:text-ax-text" type="button" onClick={close}><X className="size-5" /></button>
      </header>

      <article className="mx-auto w-full max-w-3xl px-6 pb-24 pt-10 md:px-0">
        {editing && (
          <div className="mb-8 grid gap-2 rounded-[10px] border border-ax-line p-4">
            <div className="flex flex-wrap gap-2">
              <Input aria-label="Source" className="h-10 w-64 rounded-[6px] border-ax-line/55 bg-ax-tint/[0.035] px-3 text-[14px]" maxLength={200} value={source} onChange={(event) => setSource(event.target.value)} />
              <button className="h-10 rounded-[6px] bg-ax-text px-4 text-[13px] font-semibold text-ax-on-strong disabled:opacity-50" disabled={busy || !source.trim()} type="button" onClick={saveSource}>Save</button>
              <button className="h-10 rounded-[6px] border border-ax-line-3/70 px-4 text-[13px] text-ax-text-2" type="button" onClick={() => setEditing(false)}>Cancel</button>
            </div>
            <p className={cn("text-[12px]", read.hint ? "text-ax-cream" : "text-ax-muted")}>{read.hint || (read.official ? `The official HSC paper, ${read.year}.` : `${read.name} trial, ${read.year}.`)}</p>
          </div>
        )}
        {problem && <p className="mb-6 text-[13px] text-ax-bad-soft" role="alert">{problem}</p>}
        {error && <p className="text-[14px] text-ax-text-2">This essay could not be opened.</p>}
        {!essay && !error && <Loader2 className="mx-auto size-6 animate-spin text-ax-muted" />}
        {essay && draft && !previewing && (
          <EssayEditMode draft={draft} essayId={essayId} imageUrl={(key) => imageUrl(essay.id, key)} subjectId={subjectId} onDraft={changeDraft} />
        )}
        {essay && (!draft || previewing) && (
          <>
            <Stimulus essay={draft ? { ...essay, stimulus: previewBlocks(draft) } : essay} />
            {hasGuide(essay.guidelines) && (
              <details className="group/guide mt-12 rounded-[10px] border border-ax-line bg-ax-surface px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-[14px] font-medium text-ax-text-c [&::-webkit-details-marker]:hidden">
                  Marking guidelines
                  <ChevronDown className="ml-auto size-4 text-ax-muted transition-transform group-open/guide:rotate-180" />
                </summary>
                <div className="pt-5"><Guidelines guide={essay.guidelines} /></div>
              </details>
            )}
          </>
        )}
      </article>
    </div>,
    document.body
  )
}

export default function EssaysPage() {
  const { slug } = useParams()
  const router = useRouter()
  const params = useSearchParams()
  const open = params.get("essay")
  const { data: subjects, isLoading: subjectsLoading } = useSWR("/api/subjects/", fetcher)
  const subject = subjects?.find((item) => item.slug === slug)
  const { data, error, mutate } = useSWR(subject ? `/api/questions/essays?subject_id=${subject.id}` : null, fetcher)
  const groups = useMemo(() => groupEssays(data?.essays || []), [data])

  const show = (id) => router.push(`/subjects/${slug}/essays${id ? `?essay=${id}` : ""}`, { scroll: false })

  if (!hasEssayBank(slug)) return <NotAvailable title="Essays">This subject has no essay bank.</NotAvailable>
  if (subjectsLoading || (subject && !data && !error)) return <Loading />
  if (!subject || error?.status === 403 || data?.detail) return <NotAvailable title="Essays" />

  const count = data?.essays.length || 0
  return (
    <Page
      eyebrow={subject.name}
      subtitle="Extended response questions from past HSC and trial papers. View only: essays are not marked in Atlas."
      title="Essays"
      wide
    >
      {count === 0 ? (
        <EmptyState icon={ScrollText} title="No essays yet">
          {data?.can_edit ? "Import a past paper in Scrape: its essays are added here." : "Your teachers have not added any essays yet."}
        </EmptyState>
      ) : (
        <div className="grid gap-14">
          {groups.hsc.length > 0 && (
            <section className="grid gap-8">
              <h2 className="text-[19px] font-semibold text-ax-text">HSC</h2>
              {groups.hsc.map((group) => <YearGroup essays={group.essays} key={group.year} year={group.year} onOpen={show} />)}
            </section>
          )}
          {groups.other.length > 0 && (
            <section className="grid gap-8">
              <h2 className="text-[19px] font-semibold text-ax-text">Trials and other papers</h2>
              {groups.other.map((group) => <YearGroup essays={group.essays} key={group.year} showSource year={group.year} onOpen={show} />)}
            </section>
          )}
        </div>
      )}
      {open && <EssayViewer essayId={open} subjectId={subject.id} onChanged={() => mutate()} onClose={() => show("")} />}
    </Page>
  )
}
