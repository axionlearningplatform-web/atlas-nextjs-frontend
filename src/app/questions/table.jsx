"use client"

import { useAuth } from "@/components/authProvider"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import fetcher from "@/lib/fetcher"
import { cn } from "@/lib/utils"
import { useVirtualizer } from "@tanstack/react-virtual"
import { Check, ChevronDown } from "lucide-react"
import { useParams, useRouter } from "next/navigation"
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import ReactMarkdown from "react-markdown"
import rehypeKatex from "rehype-katex"
import remarkMath from "remark-math"

import { protectMathDollars, withoutDiagramLines } from "@/lib/questionText"
import useSWR from "swr"

const QUESTIONS_API_URL = "/api/questions/"
const TAGS_API_URL = "/api/questions/tags/"
const PAGE_SIZE = 75
const SEARCH_DEBOUNCE_MS = 260

const MODERATION_FILTER_OPTIONS = [
  { value: "", label: "Any status" },
  { value: "submitted,under_review", label: "Coordinator review" },
  { value: "needs_revision", label: "Needs changes" },
  { value: "published", label: "Published" },
  { value: "rejected", label: "Rejected" },
]

const QUESTION_TYPE_FILTER_OPTIONS = [
  { value: "", label: "Any type" },
  { value: "saq", label: "SAQ" },
  { value: "mcq", label: "MCQ" },
]

const LEVEL_FILTER_OPTIONS = [
  { value: "", label: "Any level" },
  { value: "foundational", label: "Foundational" },
  { value: "intermediate", label: "Intermediate" },
  { value: "exam_practice", label: "Exam Practice" },
  { value: "challenge", label: "Challenge" },
]

function questionTypeLabel(value) {
  return String(value || "saq").toLowerCase() === "mcq" ? "MCQ" : "SAQ"
}

function titleCase(value = "") {
  return value
    .replaceAll("-", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function InlineMathPreview({ children }) {
  function inlineMath(expr) {
    return expr
      .replace(/\\begin\{align\*?\}/g, "")
      .replace(/\\end\{align\*?\}/g, "")
      .replace(/\\\\/g, " ")
      .replace(/&/g, "")
      .replace(/\s+/g, " ")
      .trim()
  }

  const preview = String(children || "")
    .replace(/\$\$([\s\S]*?)\$\$/g, (_, expr) => `$${inlineMath(expr)}$`)
    .replace(/\\\[((?:.|\n)*?)\\\]/g, (_, expr) => `\\(${inlineMath(expr)}\\)`)
    .replace(/\s+/g, " ")
    .trim()

  return (
    <span className="block min-w-0 overflow-hidden whitespace-nowrap text-inherit [&_.katex-display]:my-0 [&_.katex-display]:inline-block [&_.katex]:text-inherit [&_p]:inline">
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          p: ({ children: nodeChildren }) => <span>{nodeChildren}</span>,
        }}
      >
        {protectMathDollars(preview)}
      </ReactMarkdown>
    </span>
  )
}

function FilterDropdown({ active = false, label, onChange, options, value }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    function closeOnOutsideClick(event) {
      if (ref.current && !ref.current.contains(event.target)) {
        setOpen(false)
      }
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", closeOnOutsideClick)
    document.addEventListener("keydown", closeOnEscape)
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick)
      document.removeEventListener("keydown", closeOnEscape)
    }
  }, [open])

  return (
    <div ref={ref} className="relative min-w-[160px]">
      <button
        type="button"
        aria-expanded={open}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-full border border-ax-line/55 bg-ax-surface px-4 text-[13px] text-ax-text-e transition-colors hover:border-ax-line-strong/70 hover:text-ax-text-a",
          active && "border-ax-line-strong/70 text-ax-peri-soft"
        )}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="truncate">{label}</span>
        <ChevronDown className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div
          role="listbox"
          className="absolute left-0 top-[calc(100%+8px)] z-30 min-w-full overflow-hidden rounded-2xl border border-ax-line/55 bg-ax-surface py-1 shadow-[0_12px_40px_color-mix(in_srgb,var(--ax-shadow)_55%,transparent)]"
        >
          {options.map((option) => {
            const selected = String(value) === String(option.value)
            return (
              <button
                key={option.value || "any"}
                type="button"
                role="option"
                aria-selected={selected}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px] text-ax-text-e transition-colors hover:bg-ax-raised hover:text-ax-text-a"
                onClick={() => {
                  onChange(option.value)
                  setOpen(false)
                }}
              >
                <span className="flex size-3 items-center justify-center text-ax-peri-soft">
                  {selected && <Check className="size-3" />}
                </span>
                <span className="whitespace-nowrap">{option.label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function TagFilterDropdown({
  active,
  label,
  layer1Id,
  layer1Options,
  layer2Id,
  onClear,
  onSelectLayer1,
  onSelectLayer2,
}) {
  const [open, setOpen] = useState(false)
  const [focusedLayer1Id, setFocusedLayer1Id] = useState(layer1Id || "")
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    function closeOnOutsideClick(event) {
      if (ref.current && !ref.current.contains(event.target)) {
        setOpen(false)
      }
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", closeOnOutsideClick)
    document.addEventListener("keydown", closeOnEscape)
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick)
      document.removeEventListener("keydown", closeOnEscape)
    }
  }, [open])

  const currentFocusedLayer1Id = focusedLayer1Id || layer1Id || layer1Options[0]?.id || ""
  const focusedLayer1 = layer1Options.find((tag) => String(tag.id) === String(currentFocusedLayer1Id))
  const focusedChildren = focusedLayer1?.children || []

  return (
    <div ref={ref} className="relative min-w-[160px]">
      <button
        type="button"
        aria-expanded={open}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-full border border-ax-line/55 bg-ax-surface px-4 text-[13px] text-ax-text-e transition-colors hover:border-ax-line-strong/70 hover:text-ax-text-a",
          active && "border-ax-line-strong/70 text-ax-peri-soft"
        )}
        onClick={() => {
          setFocusedLayer1Id(layer1Id || layer1Options[0]?.id || "")
          setOpen((value) => !value)
        }}
      >
        <span className="truncate">{label}</span>
        <ChevronDown className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div
          role="listbox"
          className="absolute right-0 top-[calc(100%+8px)] z-30 grid w-[min(560px,calc(100vw-48px))] grid-cols-[minmax(0,1fr)_minmax(0,1fr)] overflow-hidden rounded-2xl border border-ax-line/55 bg-ax-surface shadow-[0_12px_40px_color-mix(in_srgb,var(--ax-shadow)_55%,transparent)]"
        >
          <div className="border-r border-ax-line/55 py-1">
            <button
              type="button"
              role="option"
              aria-selected={!layer1Id && !layer2Id}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px] text-ax-text-e transition-colors hover:bg-ax-raised hover:text-ax-text-a"
              onClick={() => {
                onClear()
                setOpen(false)
              }}
            >
              <span className="flex size-3 items-center justify-center text-ax-peri-soft">
                {!layer1Id && !layer2Id && <Check className="size-3" />}
              </span>
              Any tag
            </button>
            {layer1Options.map((tag) => {
              const selected = String(layer1Id) === String(tag.id) && !layer2Id
              const focused = String(currentFocusedLayer1Id) === String(tag.id)
              const hasChildren = (tag.children || []).length > 0
              return (
                <button
                  key={tag.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={cn(
                    "flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px] text-ax-text-e transition-colors hover:bg-ax-raised hover:text-ax-text-a",
                    focused && "bg-ax-raised text-ax-text-a"
                  )}
                  onMouseEnter={() => setFocusedLayer1Id(tag.id)}
                  onFocus={() => setFocusedLayer1Id(tag.id)}
                  onClick={() => {
                    setFocusedLayer1Id(tag.id)
                    if (!hasChildren) {
                      onSelectLayer1(tag.id)
                      setOpen(false)
                    } else {
                      onSelectLayer1(tag.id)
                    }
                  }}
                >
                  <span className="flex size-3 items-center justify-center text-ax-peri-soft">
                    {selected && <Check className="size-3" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{tag.name}</span>
                  {hasChildren && <span className="text-ax-muted">›</span>}
                </button>
              )
            })}
          </div>
          <div className="py-1">
            {focusedLayer1 ? (
              focusedChildren.length > 0 ? (
                focusedChildren.map((tag) => {
                  const selected = String(layer2Id) === String(tag.id)
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px] text-ax-text-e transition-colors hover:bg-ax-raised hover:text-ax-text-a"
                      onClick={() => {
                        onSelectLayer2(focusedLayer1.id, tag.id)
                        setOpen(false)
                      }}
                    >
                      <span className="flex size-3 items-center justify-center text-ax-peri-soft">
                        {selected && <Check className="size-3" />}
                      </span>
                      <span className="min-w-0 truncate">{tag.name}</span>
                    </button>
                  )
                })
              ) : (
                <p className="px-4 py-3 text-[13px] text-ax-muted">No subtopics</p>
              )
            ) : (
              <p className="px-4 py-3 text-[13px] text-ax-muted">Choose a tag</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const MODERATION_LABELS = {
  published: ["Published", "bg-ax-good"],
  submitted: ["Coordinator review", "bg-ax-peri"],
  under_review: ["Coordinator review", "bg-ax-peri"],
  needs_revision: ["Needs changes", "bg-ax-mark"],
  rejected: ["Rejected", "bg-ax-bad"],
}

function ModerationLabel({ status }) {
  const known = MODERATION_LABELS[status]
  if (!known) return null
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className={`size-1.5 shrink-0 rounded-full ${known[1]}`} aria-hidden />
      {known[0]}
    </span>
  )
}

const QuestionRow = memo(function QuestionRow({ item, onRowClick }) {
  const preview = withoutDiagramLines(item.question_preview ?? item.question_text ?? "")
  const tags = item.tags || []

  return (
    <TableRow
      className="cursor-pointer border-0 border-t border-ax-line text-[14px] text-ax-text transition-colors hover:bg-ax-raised"
      onClick={() => onRowClick(item.id)}
    >
      <TableCell className="px-4 py-4 text-[13px] text-ax-text-2">
        <ModerationLabel status={item.moderation_status} />
      </TableCell>
      <TableCell className="px-4 font-mono text-[13px]">
        <span className="block text-ax-peri-soft">{item.id}</span>
        <span className="block text-[12px] text-ax-muted">{questionTypeLabel(item.question_type)}</span>
      </TableCell>
      <TableCell className="w-full min-w-[14rem] max-w-0 px-4">
        <div className="overflow-hidden whitespace-nowrap [mask-image:linear-gradient(to_right,black_70%,transparent_100%)]">
          <InlineMathPreview>{preview}</InlineMathPreview>
        </div>
      </TableCell>
      <TableCell className="w-36 min-w-36 px-4 text-[13px] text-ax-text-2">
        <div className="line-clamp-2 whitespace-normal break-words">
          {item.import_source || "Manual"}
        </div>
      </TableCell>
      <TableCell className="min-w-0 max-w-[11rem] px-4 py-3">
        <div className="flex min-w-0 flex-wrap content-start gap-1.5">
          {tags.slice(0, 3).map((tag) => (
            <span
              className="max-w-full truncate rounded-md border border-ax-line px-2 py-0.5 text-[12px] text-ax-text-2"
              key={tag.id}
              title={tag.name}
            >
              {tag.name}
            </span>
          ))}
          {tags.length > 3 && (
            <span className="shrink-0 px-1 py-0.5 text-[12px] text-ax-muted">
              +{tags.length - 3}
            </span>
          )}
          {tags.length === 0 && <span className="text-[12.5px] italic text-ax-muted">Untagged</span>}
        </div>
      </TableCell>
      <TableCell className="min-w-0 max-w-[9rem] px-4 text-[13px] text-ax-text-2">
        <div className="line-clamp-1 whitespace-normal break-words">
          {item.creator_name || "Unknown"}
        </div>
        <div className="font-mono text-[12px] text-ax-muted">{new Date(item.created_at).toLocaleDateString()}</div>
      </TableCell>
      <TableCell className="px-4 font-mono text-[13px] text-ax-text">{item.marks}</TableCell>
      <TableCell className="px-4">
        <span className="whitespace-nowrap text-[13px] text-ax-text-2">{titleCase(item.level || "exam_practice")}</span>
      </TableCell>
    </TableRow>
  )
})

export default function QuestionTable() {
  const router = useRouter()
  const params = useParams()
  const subjectSlug = params?.slug
  const [searchInput, setSearchInput] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [layer1Id, setLayer1Id] = useState("")
  const [layer2Id, setLayer2Id] = useState("")
  const [moderationFilter, setModerationFilter] = useState("")
  const [questionTypeFilter, setQuestionTypeFilter] = useState("")
  const [levelFilter, setLevelFilter] = useState("")
  // Separate from the other filters: only ACE's own questions (any source starting with "ACE").
  const [aceOnly, setAceOnly] = useState(false)
  const [page, setPage] = useState(0)

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(t)
  }, [searchInput])

  useEffect(() => {
    setPage(0)
  }, [debouncedSearch, layer1Id, layer2Id, moderationFilter, questionTypeFilter, levelFilter, aceOnly, subjectSlug])

  const {
    data: subjects = [],
    isLoading: subjectsLoading,
  } = useSWR("/api/subjects/", fetcher)
  const lockedSubject = subjects.find((subject) => subject.slug === subjectSlug)
  const tagsUrl = lockedSubject?.id
    ? `${TAGS_API_URL}?subject_id=${lockedSubject.id}&max_layer=3`
    : null
  const { data: filterTags = [] } = useSWR(tagsUrl, fetcher)

  const layer1Options = useMemo(
    () => filterTags.filter((t) => t.layer === 1 && t.tag_kind !== "microskill"),
    [filterTags]
  )
  const layer2Options = useMemo(() => {
    if (!layer1Id) return []
    return filterTags.filter(
      (t) => t.layer === 2 && String(t.parent_id) === String(layer1Id)
    )
  }, [filterTags, layer1Id])
  const layer1TagOptions = useMemo(
    () => layer1Options.map((tag) => ({
      ...tag,
      children: filterTags.filter(
        (child) => child.layer === 2 && String(child.parent_id) === String(tag.id)
      ),
    })),
    [filterTags, layer1Options]
  )
  const selectedLayer1 = useMemo(
    () => layer1Options.find((tag) => String(tag.id) === String(layer1Id)),
    [layer1Id, layer1Options]
  )
  const selectedLayer2 = useMemo(
    () => layer2Options.find((tag) => String(tag.id) === String(layer2Id)),
    [layer2Id, layer2Options]
  )
  const tagFilterLabel = selectedLayer1
    ? selectedLayer2
      ? `${selectedLayer1.name} › ${selectedLayer2.name}`
      : selectedLayer1.name
    : "Any tag"

  const questionsListUrl = useMemo(() => {
    const p = new URLSearchParams()
    if (lockedSubject?.id) p.set("subject_id", String(lockedSubject.id))
    else if (subjectSlug) p.set("subject_slug", String(subjectSlug))
    if (debouncedSearch) p.set("search", debouncedSearch)
    if (layer1Id) p.set("layer1_tag_id", String(layer1Id))
    if (layer2Id) p.set("layer2_tag_id", String(layer2Id))
    if (moderationFilter) p.set("moderation_status", moderationFilter)
    if (questionTypeFilter) p.set("question_type", questionTypeFilter)
    if (levelFilter) p.set("level", levelFilter)
    if (aceOnly) p.set("ace", "true")
    p.set("limit", String(PAGE_SIZE))
    p.set("offset", String(page * PAGE_SIZE))
    return `${QUESTIONS_API_URL}?${p.toString()}`
  }, [lockedSubject?.id, subjectSlug, debouncedSearch, layer1Id, layer2Id, moderationFilter, questionTypeFilter, levelFilter, aceOnly, page])

  const swrKey = questionsListUrl

  const { data: listPayload, error, isLoading, isValidating } = useSWR(swrKey, fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 60_000,
    keepPreviousData: true,
  })

  const rows = listPayload?.results ?? []
  const totalCount = listPayload?.count ?? 0
  const canGoNext = (page + 1) * PAGE_SIZE < totalCount
  const canGoPrev = page > 0

  const auth = useAuth()
  useEffect(() => {
    if (error?.status === 401) {
      auth.loginRequiredRedirect()
    }
  }, [auth, error])

  const scrollParentRef = useRef(null)
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => 88,
    overscan: 10,
  })

  useEffect(() => {
    scrollParentRef.current?.scrollTo({ top: 0 })
  }, [page, debouncedSearch, layer1Id, layer2Id, moderationFilter, questionTypeFilter, levelFilter, aceOnly, lockedSubject?.id])

  const virtualRows = rowVirtualizer.getVirtualItems()
  const paddingTop = virtualRows.length > 0 ? virtualRows[0].start : 0
  const paddingBottom =
    virtualRows.length > 0
      ? rowVirtualizer.getTotalSize() - virtualRows[virtualRows.length - 1].end
      : 0

  const onRowClick = useCallback(
    (id) => {
      router.push(
        lockedSubject
          ? `/subjects/${lockedSubject.slug}/questions/${id}`
          : `/questions/${id}`
      )
    },
    [lockedSubject, router]
  )

  if (error) return <div className="p-12 text-[15px] text-ax-bad">Could not load questions. Try again in a moment.</div>
  if (subjectSlug && !subjectsLoading && !lockedSubject) {
    return <div className="p-12 text-[15px] text-ax-text-2">This subject is not available to your account.</div>
  }
  if ((!subjectSlug && subjectsLoading) || (isLoading && !listPayload)) {
    return <div className="p-12 text-[15px] text-ax-muted">Loading questions…</div>
  }

  return (
    <div className="ax-rise mx-auto w-full max-w-[1600px] px-6 pb-20 pt-12 md:px-12 lg:px-16">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[12.5px] text-ax-muted">{lockedSubject?.name || "All subjects"}</p>
          <h1 className="mt-3 text-[clamp(1.85rem,2.8vw,2.4rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-ax-text">Question bank</h1>
        </div>
        <button
          className={cn(
            "inline-flex h-9 items-center gap-2 rounded-full border px-4 text-[13px] transition-colors",
            aceOnly ? "border-ax-peri bg-ax-peri/15 text-ax-text" : "border-ax-line text-ax-muted hover:border-ax-muted hover:text-ax-text",
          )}
          type="button"
          aria-pressed={aceOnly}
          title="Show only ACE questions: any source that starts with ACE"
          onClick={() => setAceOnly((value) => !value)}
        >
          <span className={cn("flex size-3.5 items-center justify-center rounded-sm border", aceOnly ? "border-ax-peri bg-ax-peri text-ax-page" : "border-ax-line")}>
            {aceOnly && <Check className="size-2.5" strokeWidth={3} />}
          </span>
          ACE questions only
        </button>
      </div>

      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <label className="mb-1.5 block text-[13px] text-ax-muted">
            Search
          </label>
          <input
            className="h-10 w-full rounded-xl border border-ax-line/55 bg-ax-tint/[0.035] px-4 text-sm text-ax-text outline-none focus:border-ax-peri-2/40"
            placeholder="Question ID or text..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
        <div className="min-w-[160px]">
          <label className="mb-1.5 block text-[13px] text-ax-muted">
            Type
          </label>
          <FilterDropdown
            active={Boolean(questionTypeFilter)}
            label={QUESTION_TYPE_FILTER_OPTIONS.find((opt) => opt.value === questionTypeFilter)?.label || "Any type"}
            onChange={setQuestionTypeFilter}
            options={QUESTION_TYPE_FILTER_OPTIONS}
            value={questionTypeFilter}
          />
        </div>
        <div className="min-w-[160px]">
          <label className="mb-1.5 block text-[13px] text-ax-muted">
            Status
          </label>
          <FilterDropdown
            active={Boolean(moderationFilter)}
            label={MODERATION_FILTER_OPTIONS.find((opt) => opt.value === moderationFilter)?.label || "Any status"}
            onChange={setModerationFilter}
            options={MODERATION_FILTER_OPTIONS}
            value={moderationFilter}
          />
        </div>
        <div className="min-w-[160px]">
          <label className="mb-1.5 block text-[13px] text-ax-muted">
            Level
          </label>
          <FilterDropdown
            active={Boolean(levelFilter)}
            label={LEVEL_FILTER_OPTIONS.find((opt) => opt.value === levelFilter)?.label || "Any level"}
            onChange={setLevelFilter}
            options={LEVEL_FILTER_OPTIONS.filter((opt) => !opt.value || !lockedSubject?.levels?.length || lockedSubject.levels.some((row) => row.value === opt.value))}
            value={levelFilter}
          />
        </div>
        {lockedSubject && (
          <div className="min-w-[160px]">
            <label className="mb-1.5 block text-[13px] text-ax-muted">
              Tags
            </label>
            <TagFilterDropdown
              active={Boolean(layer1Id || layer2Id)}
              label={tagFilterLabel}
              layer1Id={layer1Id}
              layer1Options={layer1TagOptions}
              layer2Id={layer2Id}
              onClear={() => {
                setLayer1Id("")
                setLayer2Id("")
              }}
              onSelectLayer1={(id) => {
                setLayer1Id(id)
                setLayer2Id("")
              }}
              onSelectLayer2={(parentId, id) => {
                setLayer1Id(parentId)
                setLayer2Id(id)
              }}
            />
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-ax-line bg-ax-surface px-2 pb-2 pt-1">
        <div ref={scrollParentRef} className="max-h-[min(70vh,720px)] overflow-auto">
          <Table className="w-full table-auto">
            <TableHeader className="sticky top-0 z-10 bg-ax-surface [&_tr]:border-0">
              <TableRow className="border-0 hover:bg-transparent">
                <TableHead className="w-32 px-4 text-[12.5px] font-normal text-ax-muted">
                  Status
                </TableHead>
                <TableHead className="w-16 px-4 text-[12.5px] font-normal text-ax-muted">
                  ID
                </TableHead>
                <TableHead className="w-full px-4 text-[12.5px] font-normal text-ax-muted">
                  Question
                </TableHead>
                <TableHead className="w-36 px-4 text-[12.5px] font-normal text-ax-muted">
                  Source
                </TableHead>
                <TableHead className="w-56 px-4 text-[12.5px] font-normal text-ax-muted">
                  Topics
                </TableHead>
                <TableHead className="w-32 px-4 text-[12.5px] font-normal text-ax-muted">
                  Created by
                </TableHead>
                <TableHead className="w-16 px-4 text-[12.5px] font-normal text-ax-muted">
                  Marks
                </TableHead>
                <TableHead className="w-36 px-4 text-[12.5px] font-normal text-ax-muted">
                  Level
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paddingTop > 0 && (
                <TableRow className="border-0 hover:bg-transparent">
                  <TableCell colSpan={8} className="p-0" style={{ height: `${paddingTop}px` }} />
                </TableRow>
              )}
              {virtualRows.map((virtualRow) => {
                const item = rows[virtualRow.index]
                if (!item) return null
                return (
                  <QuestionRow key={item.id} item={item} onRowClick={onRowClick} />
                )
              })}
              {paddingBottom > 0 && (
                <TableRow className="border-0 hover:bg-transparent">
                  <TableCell colSpan={8} className="p-0" style={{ height: `${paddingBottom}px` }} />
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {totalCount > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-ax-line/40 px-2 py-2 text-xs text-ax-muted-3">
            <span>
              {totalCount} question{totalCount === 1 ? "" : "s"}
              {isValidating ? " · updating…" : ""}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="rounded-lg border border-ax-line-strong px-3 py-1.5 text-ax-text-2 transition-colors hover:text-ax-text disabled:cursor-not-allowed disabled:opacity-35"
                disabled={!canGoPrev}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </button>
              <span className="tabular-nums text-ax-text-e">
                {page + 1} / {Math.max(1, Math.ceil(totalCount / PAGE_SIZE))}
              </span>
              <button
                type="button"
                className="rounded-lg border border-ax-line-strong px-3 py-1.5 text-ax-text-2 transition-colors hover:text-ax-text disabled:cursor-not-allowed disabled:opacity-35"
                disabled={!canGoNext}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}

        {rows.length === 0 && !isValidating && (
          <div className="px-4 py-10 text-center text-sm text-ax-muted-3">
            No questions in this subject yet.
          </div>
        )}
      </div>
    </div>
  )
}
