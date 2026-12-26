"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useParams, useSearchParams } from "next/navigation"
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FilePenLine,
  Search,
  Trash2,
  X,
} from "lucide-react"
import useSWR from "swr"

import { PreviewExpandButton, PreviewPanel } from "@/components/questionEditor/previewPanel"
import { MarkdownMath } from "@/components/MarkdownMath"
import { AnswerPreview } from "@/components/WorkedSolution"
import { QuestionEditor } from "@/components/question-editor"
import { DifficultyPanel } from "@/components/questionEditor/DifficultyPanel"
import { BulkTaggingPanel } from "@/components/questionEditor/BulkTaggingPanel"
import { PublishAllPanel } from "@/components/questionEditor/PublishAllPanel"
import { useAuth } from "@/components/authProvider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import fetcher from "@/lib/fetcher"
import { errorLines } from "@/lib/formErrors"
import { answersMissing } from "@/lib/solutions"
import { cn } from "@/lib/utils"
import { withoutDiagramLines } from "@/lib/questionText"

const QUESTIONS_API_URL = "/api/questions/"
const SUBJECTS_API_URL = "/api/subjects/"

const STATUS_LABEL = {
  submitted: "Submitted",
  under_review: "In review",
  needs_revision: "Needs changes",
  published: "Accepted",
  rejected: "Rejected",
}

const STATUS_DOTS = {
  submitted: "bg-ax-peri",
  under_review: "bg-ax-peri",
  needs_revision: "bg-ax-mark",
  published: "bg-ax-good",
  rejected: "bg-ax-bad",
}

const ACTIONABLE_MODERATION = new Set(["submitted", "under_review", "needs_revision"])

const AI_TAGGING_LABEL = {
  pending: "AI tags: not run",
  processing: "AI tags: running",
  ready: "AI tags suggested",
  needs_review: "AI tags: review",
  failed: "Manual tagging",
}

function flattenSaveErrors(data) {
  return errorLines(data).join(" ") || "Could not save. Check the required fields and tags."
}

function hasLayer3Tag(tagIds = [], tags = []) {
  const ids = new Set(tagIds || [])
  return (tags || []).some((tag) => ids.has(tag.id) && tag.layer === 3 && tag.tag_kind !== "microskill")
}

function publishReadinessMessage(draft, tags) {
  if (!draft) return ""
  const missing = answersMissing(draft)
  if (missing || draft.question_type === "mcq") return missing
  const parts = draft.parts || []
  if (parts.length) {
    const missing = parts.find((part) => !hasLayer3Tag(part.tag_ids || [], tags))
    if (missing) return `Add at least one Layer 3 concept tag to part ${missing.label || "?"}.`
    return ""
  }
  if (!hasLayer3Tag(draft.tag_ids || [], tags)) {
    return "Add at least one Layer 3 concept tag before publishing."
  }
  return ""
}

const MODERATION_QUEUE_SEARCH_DEBOUNCE_MS = 260

export default function SubjectModerationPage() {
  const params = useParams()
  const auth = useAuth()
  const { data: subjects = [], isLoading: subjectsLoading } = useSWR(SUBJECTS_API_URL, fetcher)
  const lockedSubject = subjects.find((s) => s.slug === params?.slug)
  const subjectId = lockedSubject?.id

  const [searchInput, setSearchInput] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, MODERATION_QUEUE_SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(t)
  }, [searchInput])

  const moderationQuestionsUrl = useMemo(() => {
    if (!subjectId) return null
    const p = new URLSearchParams({
      subject_id: String(subjectId),
      moderation_status: "submitted,under_review,needs_revision",
      include_status_totals: "true",
      limit: "500",
      offset: "0",
    })
    if (debouncedSearch) p.set("search", debouncedSearch)
    return `${QUESTIONS_API_URL}?${p.toString()}`
  }, [subjectId, debouncedSearch])

  const canModerate = useMemo(
    () =>
      auth.subjectMemberships?.some(
        (m) => m.subject.slug === params?.slug && m.role === "head_coordinator"
      ),
    [auth.subjectMemberships, params?.slug]
  )

  const {
    data: questionsPayload,
    mutate: mutateQuestions,
    isLoading: questionsLoading,
  } = useSWR(moderationQuestionsUrl, fetcher, {
    dedupingInterval: 60_000,
    keepPreviousData: true,
  })

  const { data: allTags = [] } = useSWR(
    subjectId ? `/api/questions/tags/?subject_id=${subjectId}` : null,
    fetcher
  )

  const queue = useMemo(() => {
    const raw = questionsPayload?.results ?? []
    return raw.filter((item) => ACTIONABLE_MODERATION.has(item.moderation_status))
  }, [questionsPayload])

  // ?question=ID (from the Automation page) opens that question first.
  const searchParams = useSearchParams()
  const [selectedId, setActiveId] = useState(() => Number(searchParams.get("question")) || null)
  // Default to the first item in the queue without an extra render.
  const activeId = selectedId ?? queue[0]?.id ?? null
  const [editorData, setEditorData] = useState(null)
  // The editor's current payload, tagged with the question it belongs to (never applied to another).
  const [draftState, setDraftState] = useState(null)
  const [status, setStatus] = useState("idle")
  const [saveError, setSaveError] = useState("")
  const [previewExpanded, setPreviewExpanded] = useState(false)

  const draft = draftState && draftState.id === activeId ? draftState.payload : null
  const setDraft = (payload) => setDraftState(payload ? { id: activeId, payload } : null)

  const activeIndex = useMemo(
    () => queue.findIndex((item) => item.id === activeId),
    [queue, activeId]
  )
  const activeSummary = activeIndex >= 0 ? queue[activeIndex] : null

  const loadDetail = useCallback(async (id) => {
    if (!id) {
      setEditorData(null)
      setDraftState(null)
      return
    }
    const detail = await fetcher(`${QUESTIONS_API_URL}${id}/`)
    setEditorData(detail)
    setDraftState(null)
  }, [])

  useEffect(() => {
    if (!activeId) return
    let cancelled = false
    fetcher(`${QUESTIONS_API_URL}${activeId}/`).then((detail) => {
      if (cancelled) return
      setEditorData(detail)
      setDraftState(null)
    }).catch(() => {})
    return () => {
      cancelled = true
    }
  }, [activeId])

  async function patchQuestion(id, body) {
    const response = await fetch(`${QUESTIONS_API_URL}${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      return { ok: false, data }
    }
    await mutateQuestions()
    await loadDetail(id)
    return { ok: true, data }
  }

  async function persistQuestion(payload) {
    const body = payload || draft
    if (!activeId || !body) return
    setStatus("saving")
    setSaveError("")
    const result = await patchQuestion(activeId, body)
    setStatus("idle")
    if (!result.ok) {
      setSaveError(flattenSaveErrors(result.data))
    }
  }

  async function publishQuestion() {
    if (!activeId) return
    const body = draft
    if (!body) return
    const readinessMessage = publishReadinessMessage(body, allTags)
    if (readinessMessage) {
      setSaveError(readinessMessage)
      return
    }
    setStatus("saving")
    setSaveError("")
    const result = await patchQuestion(activeId, {
      ...body,
      moderation_status: "published",
    })
    setStatus("idle")
    if (!result.ok) {
      setSaveError(flattenSaveErrors(result.data))
      return
    }
    const next = queue.find((item) => item.id !== activeId)
    setActiveId(next?.id || null)
  }

  async function rejectQuestion() {
    if (!activeId) return
    const body = draft
    if (!body) return
    if (!window.confirm("Reject this question? Analysts can still edit it in the database, but it will stay rejected until a head coordinator publishes it.")) {
      return
    }
    setStatus("saving")
    setSaveError("")
    const result = await patchQuestion(activeId, {
      ...body,
      moderation_status: "rejected",
    })
    setStatus("idle")
    if (!result.ok) {
      setSaveError(flattenSaveErrors(result.data))
      return
    }
    const next = queue.find((item) => item.id !== activeId)
    setActiveId(next?.id || null)
  }

  async function requestRevisionQuestion() {
    if (!activeId) return
    const body = draft
    if (!body) return
    if (
      !window.confirm(
        "Send this question back for analyst edits? It leaves this queue until they save changes in the database — then it returns as submitted."
      )
    ) {
      return
    }
    setStatus("saving")
    setSaveError("")
    const result = await patchQuestion(activeId, {
      ...body,
      moderation_status: "needs_revision",
    })
    setStatus("idle")
    if (!result.ok) {
      setSaveError(flattenSaveErrors(result.data))
      return
    }
    const next = queue.find((item) => item.id !== activeId)
    setActiveId(next?.id || null)
  }

  async function deleteQuestion() {
    if (!activeId) return
    if (
      !window.confirm(
        "Permanently delete this question from the database? This cannot be undone. Student history tied to this row may be affected."
      )
    ) {
      return
    }
    setStatus("saving")
    setSaveError("")
    try {
      const response = await fetch(`${QUESTIONS_API_URL}${activeId}/`, {
        method: "DELETE",
        credentials: "include",
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setSaveError(data.detail || "Could not delete this question.")
        return
      }
      await mutateQuestions()
      setActiveId(null)
      setEditorData(null)
      setDraftState(null)
    } finally {
      setStatus("idle")
    }
  }

  // The question open in the editor may have been published with the rest: close it, as publishing one does.
  const afterPublishAll = useCallback(async (publishedIds) => {
    await mutateQuestions()
    if (activeId != null && publishedIds.has(activeId)) {
      setActiveId(null)
      setEditorData(null)
      setDraftState(null)
    }
  }, [activeId, mutateQuestions])

  const previewTags = useMemo(() => {
    const ids = new Set(draft?.tag_ids || editorData?.tag_ids || [])
    return (allTags || []).filter((t) => ids.has(t.id))
  }, [draft, editorData, allTags])

  const counts = useMemo(() => {
    const totals = questionsPayload?.status_totals
    if (totals && typeof totals === "object") {
      return {
        pending: (totals.submitted || 0) + (totals.under_review || 0),
        needsChanges: totals.needs_revision || 0,
        accepted: totals.published || 0,
        rejected: totals.rejected || 0,
      }
    }
    const c = { pending: 0, needsChanges: 0, accepted: 0, rejected: 0 }
    for (const item of queue || []) {
      if (item.moderation_status === "published") c.accepted += 1
      else if (item.moderation_status === "rejected") c.rejected += 1
      else if (item.moderation_status === "needs_revision") c.needsChanges += 1
      else c.pending += 1
    }
    return c
  }, [questionsPayload, queue])

  if (subjectsLoading) {
    return <div className="p-10 text-ax-text-e">Loading moderation…</div>
  }

  if (!lockedSubject) {
    return <div className="p-10 text-ax-bad">Subject not available.</div>
  }

  if (!canModerate) {
    return (
      <main className="min-h-[calc(100vh-64px)] bg-ax-page px-6 py-16 text-ax-text-e">
        <p className="mx-auto max-w-lg text-center text-lg text-ax-text font-semibold">
          Moderation is available to head coordinators only.
        </p>
      </main>
    )
  }

  return (
    <main className="min-h-[calc(100vh-64px)] overflow-x-hidden bg-ax-page px-6 pb-20 pt-12 md:px-12 lg:px-16">
      <div className="ax-rise mx-auto flex w-full max-w-[1680px] flex-col gap-8">
        <div>
          <p className="font-mono text-[12.5px] text-ax-muted">
            {lockedSubject.name} · Question bank
          </p>
          <h1 className="mt-3 text-[clamp(1.85rem,2.8vw,2.4rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-ax-text">Moderation</h1>
        </div>

        {lockedSubject.difficulty_standard && <DifficultyPanel subjectId={subjectId} />}
        <BulkTaggingPanel subjectId={subjectId} onFinished={mutateQuestions} />
        <PublishAllPanel subjectId={subjectId} waiting={counts.pending} onOpen={setActiveId} onPublished={afterPublishAll} />

        {questionsLoading && (
          <p className="text-sm text-ax-muted-3">Loading questions…</p>
        )}

        {!questionsLoading && queue.length === 0 && !debouncedSearch && (
          <div className="rounded-2xl border border-ax-line bg-ax-surface p-8">
            <p className="text-[17px] font-semibold text-ax-text">The queue is clear.</p>
            <p className="mt-1.5 text-[14px] text-ax-muted">Submitted questions will appear here.</p>
          </div>
        )}

        {(queue.length > 0 || debouncedSearch) && (
          <section aria-label="Review queue" className="min-w-0 rounded-2xl border border-ax-line bg-ax-surface">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-ax-line px-5 py-4">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-ax-text">Review queue</p>
                <p className="mt-0.5 text-[12.5px] text-ax-muted">
                  {counts.pending} to review · {counts.needsChanges} awaiting changes · {counts.accepted} published · {counts.rejected} rejected
                </p>
              </div>
              <div className="relative ml-auto w-full min-w-0 sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ax-muted" />
                <Input
                  className="h-9 rounded-lg border-ax-line bg-ax-page pl-9 text-[13px] text-ax-text focus-visible:border-ax-line-strong focus-visible:ring-0"
                  placeholder="Search question text"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                />
              </div>
            </div>
            {queue.length === 0 ? (
              <p className="px-5 py-5 text-[13.5px] text-ax-muted">No questions match that search.</p>
            ) : (
              <div className="flex gap-2 overflow-x-auto overscroll-x-contain p-3 [scrollbar-width:thin]">
                {queue.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={item.id === activeId ? "true" : undefined}
                    className={cn(
                      "flex w-[248px] shrink-0 flex-col rounded-xl border px-3.5 py-3 text-left transition-colors duration-100",
                      item.id === activeId
                        ? "border-ax-peri/45 bg-ax-peri/[0.07]"
                        : "border-ax-line hover:border-ax-line-strong hover:bg-ax-raised"
                    )}
                    onClick={() => setActiveId(item.id)}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 font-mono text-[12.5px] text-ax-text-2">
                        <span className={cn("size-1.5 rounded-full", STATUS_DOTS[item.moderation_status] || "bg-ax-peri")} />
                        #{item.id}
                      </span>
                      <span className="text-[12px] text-ax-muted">
                        {STATUS_LABEL[item.moderation_status] || item.moderation_status}
                      </span>
                    </span>
                    <MarkdownMath className="mt-2 max-h-[2.9em] overflow-hidden text-[13px] leading-[1.45] text-ax-text-2 [&_.katex-display]:my-0 [&_.katex-display]:inline [&_p]:my-0 [&_p]:inline">
                      {withoutDiagramLines(item.question_preview || item.question_text || "").replace(/^Q\)\.\s*/i, "").slice(0, 200)}
                    </MarkdownMath>
                    {AI_TAGGING_LABEL[item.ai_tagging_status] && (
                      <span
                        className={cn(
                          "mt-2 text-[12px]",
                          item.ai_tagging_status === "failed" ? "text-ax-bad/80"
                            : item.ai_tagging_status === "needs_review" ? "text-ax-cream/80"
                              : "text-ax-peri-soft/70"
                        )}
                      >
                        {AI_TAGGING_LABEL[item.ai_tagging_status]}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {queue.length > 0 && (
          <div className="flex min-w-0 flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ax-line bg-ax-surface px-5 py-3">
              <div>
                <p className="text-[16px] font-semibold text-ax-text">
                  {activeSummary ? <>Question <span className="font-mono text-[15px] font-normal text-ax-peri-soft">#{activeSummary.id}</span></> : "Select a question"}
                </p>
                {saveError && (
                  <p className="mt-2 max-w-2xl rounded-lg border border-ax-bad/20 bg-ax-well px-3 py-2 text-[12px] text-ax-bad">
                    {saveError}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-lg border-ax-line-strong bg-transparent text-[13px] text-ax-text-2 hover:border-ax-line-5 hover:bg-transparent hover:text-ax-text"
                  disabled={activeIndex <= 0}
                  onClick={() => {
                    const prev = queue[activeIndex - 1]
                    if (prev) setActiveId(prev.id)
                  }}
                >
                  <ChevronLeft className="size-4" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-lg border-ax-line-strong bg-transparent text-[13px] text-ax-text-2 hover:border-ax-line-5 hover:bg-transparent hover:text-ax-text"
                  disabled={activeIndex < 0 || activeIndex >= queue.length - 1}
                  onClick={() => {
                    const next = queue[activeIndex + 1]
                    if (next) setActiveId(next.id)
                  }}
                >
                  Next
                  <ChevronRight className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  className="rounded-lg border border-ax-bad/30 bg-transparent text-[13px] text-ax-bad-soft hover:bg-ax-bad/10"
                  disabled={!draft || status === "saving"}
                  onClick={rejectQuestion}
                >
                  <X className="size-4" />
                  Reject
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-lg border-ax-line-strong bg-transparent text-[13px] text-ax-text-2 hover:border-ax-line-5 hover:bg-transparent hover:text-ax-text"
                  disabled={!draft || status === "saving"}
                  onClick={requestRevisionQuestion}
                >
                  <FilePenLine className="size-4" />
                  Request changes
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-lg border-ax-line-strong bg-transparent text-[13px] text-ax-text-2 hover:border-ax-line-5 hover:bg-transparent hover:text-ax-text"
                  disabled={!draft || status === "saving"}
                  onClick={() => persistQuestion(draft)}
                >
                  {status === "saving" ? "Saving…" : "Save progress"}
                </Button>
                <Button
                  type="button"
                  className="rounded-lg border border-ax-text bg-ax-text text-[13px] font-medium text-ax-page hover:bg-ax-text-max"
                  disabled={!draft || status === "saving"}
                  onClick={publishQuestion}
                >
                  <Check className="size-4" />
                  Approve and publish
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-lg border-transparent bg-transparent text-[13px] text-ax-bad/75 hover:border-ax-bad/30 hover:bg-transparent hover:text-ax-bad"
                  disabled={status === "saving"}
                  onClick={deleteQuestion}
                >
                  <Trash2 className="size-4" />
                  Delete
                </Button>
              </div>
            </div>

            {/* Only once the active question's own data has loaded: never edit/publish it with the
                previous question's content while switching. */}
            {editorData && editorData.id === activeId && editorData.incomplete?.length > 0 && (
              <div className="rounded-xl border border-ax-line bg-ax-raised px-5 py-3 text-[13px] text-ax-text-2">
                <p className="flex items-center gap-2 font-medium text-ax-text"><span className="size-1.5 rounded-full bg-ax-mark" aria-hidden />This question cannot be published yet.</p>
                <ul className="mt-1 list-inside list-disc pl-3.5">
                  {editorData.incomplete.map((message) => <li key={message}>{message}</li>)}
                </ul>
              </div>
            )}

            <div className={cn("grid min-w-0 items-start gap-6", !previewExpanded && "xl:grid-cols-2")}>
              {/* Hidden, not removed, while the preview is widened: the draft lives in the editor. */}
              <div className={cn("min-w-0", previewExpanded && "hidden")}>
                {editorData && editorData.id === activeId && (
                  <QuestionEditor
                    key={activeId}
                    initialData={editorData}
                    lockedSubject={lockedSubject}
                    taggingMode="full"
                    submitLabel="Save progress"
                    statusLabels={{
                      loading: "Saving…",
                      success: "Saved",
                      error: "Save failed",
                    }}
                    onSubmit={persistQuestion}
                    errors={{}}
                    status={status === "saving" ? "loading" : "idle"}
                    onClearErrors={() => setSaveError("")}
                    hidePreview
                    onDraftChange={setDraft}
                  />
                )}
              </div>

              <div className="grid min-w-0 gap-6">
                <PreviewPanel
                  subject={draft?.subject || lockedSubject.name}
                  marks={draft?.marks || editorData?.marks || 1}
                  questionText={draft?.question_text || editorData?.question_text || ""}
                  hints={[]}
                  parts={draft?.parts || editorData?.parts || []}
                  attachments={draft?.attachments || editorData?.attachments || []}
                  importSource={draft?.import_source || editorData?.import_source || ""}
                  tags={previewTags}
                  diagramSvg={draft?.diagram_svg || editorData?.diagram_svg || ""}
                  tikzCode={draft?.tikz_code || editorData?.tikz_code || ""}
                  tikzVisuals={draft?.stem_tikz_visuals || draft?.tikz_visuals || editorData?.stem_tikz_visuals || editorData?.tikz_visuals || []}
                  stemTikzVisuals={draft?.stem_tikz_visuals || draft?.tikz_visuals || editorData?.stem_tikz_visuals || editorData?.tikz_visuals || []}
                  questionType={draft?.question_type || editorData?.question_type || "saq"}
                  mcqOptions={draft?.mcq_options || editorData?.mcq_options || []}
                  mcqColumns={draft?.mcq_columns || editorData?.mcq_columns || []}
                  correctOption={draft?.correct_option || editorData?.correct_option || ""}
                  headerAction={<PreviewExpandButton expanded={previewExpanded} onToggle={() => setPreviewExpanded((expanded) => !expanded)} />}
                />
                <AnswerPreview getQuestion={() => draft || (editorData?.id === activeId ? editorData : null)} key={activeId} />
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
