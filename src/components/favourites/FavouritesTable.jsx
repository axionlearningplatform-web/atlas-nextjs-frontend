"use client"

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
import { Check, ChevronDown, Loader2, Pencil, Trash2 } from "lucide-react"
import { useParams, useRouter } from "next/navigation"
import { Fragment, useEffect, useMemo, useRef, useState } from "react"
import ReactMarkdown from "react-markdown"
import rehypeKatex from "rehype-katex"
import remarkMath from "remark-math"

import { protectMathDollars, withoutDiagramLines } from "@/lib/questionText"
import useSWR from "swr"

import SaveQuestionModal from "@/components/favourites/SaveQuestionModal"

const FAVOURITES_API_URL = "/api/questions/favourites/"
const FAVOURITE_RESPONSES_API_URL = "/api/questions/favourites/responses/"
const TAGS_API_URL = "/api/questions/tags/"
const SEARCH_DEBOUNCE_MS = 260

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

function formatAttemptDate(value) {
  if (!value) return "Unknown date"
  return new Date(value).toLocaleString()
}

function responseIsMarked(response) {
  return response?.marks_awarded !== null && response?.marks_awarded !== undefined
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
      if (ref.current && !ref.current.contains(event.target)) setOpen(false)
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
      if (ref.current && !ref.current.contains(event.target)) setOpen(false)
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

export default function FavouritesTable({ subject }) {
  const router = useRouter()
  const params = useParams()
  const subjectSlug = subject?.slug || params?.slug
  const subjectId = subject?.id
  const [searchInput, setSearchInput] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [layer1Id, setLayer1Id] = useState("")
  const [layer2Id, setLayer2Id] = useState("")
  const [questionTypeFilter, setQuestionTypeFilter] = useState("")
  const [levelFilter, setLevelFilter] = useState("")
  const [editingFavourite, setEditingFavourite] = useState(null)
  const [editingResponseId, setEditingResponseId] = useState(null)
  const [editNoteValue, setEditNoteValue] = useState("")
  const [savingNote, setSavingNote] = useState(false)
  const [deletingQuestionId, setDeletingQuestionId] = useState(null)
  const [deletingResponseId, setDeletingResponseId] = useState(null)
  const [expandedIds, setExpandedIds] = useState(new Set())

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(t)
  }, [searchInput])

  const tagsUrl = subjectId ? `${TAGS_API_URL}?subject_id=${subjectId}&max_layer=3` : null
  const { data: filterTags = [] } = useSWR(tagsUrl, fetcher)
  const layer1Options = useMemo(
    () => filterTags.filter((tag) => tag.layer === 1 && tag.tag_kind !== "microskill"),
    [filterTags]
  )
  const layer2Options = useMemo(() => {
    if (!layer1Id) return []
    return filterTags.filter((tag) => tag.layer === 2 && String(tag.parent_id) === String(layer1Id))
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
  const selectedLayer1 = layer1Options.find((tag) => String(tag.id) === String(layer1Id))
  const selectedLayer2 = layer2Options.find((tag) => String(tag.id) === String(layer2Id))
  const tagFilterLabel = selectedLayer1
    ? selectedLayer2
      ? `${selectedLayer1.name} › ${selectedLayer2.name}`
      : selectedLayer1.name
    : "Any tag"

  const favouritesUrl = useMemo(() => {
    const query = new URLSearchParams()
    if (subjectId) query.set("subject_id", String(subjectId))
    else if (subjectSlug) query.set("subject_slug", String(subjectSlug))
    if (debouncedSearch) query.set("search", debouncedSearch)
    if (layer1Id) query.set("layer1_tag_id", String(layer1Id))
    if (layer2Id) query.set("layer2_tag_id", String(layer2Id))
    if (questionTypeFilter) query.set("question_type", questionTypeFilter)
    if (levelFilter) query.set("level", levelFilter)
    return `${FAVOURITES_API_URL}?${query.toString()}`
  }, [debouncedSearch, layer1Id, layer2Id, levelFilter, questionTypeFilter, subjectId, subjectSlug])

  const {
    data: favourites = [],
    error,
    isLoading,
    isValidating,
    mutate,
  } = useSWR(favouritesUrl, fetcher, {
    revalidateOnFocus: false,
    keepPreviousData: true,
  })

  async function saveNote(note) {
    if (!editingFavourite?.question?.id) return
    setSavingNote(true)
    try {
      const response = await fetch(FAVOURITES_API_URL, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          question_id: editingFavourite.question.id,
          note,
        }),
      })
      if (!response.ok) throw new Error("Could not update note.")
      await mutate()
      setEditingFavourite(null)
    } finally {
      setSavingNote(false)
    }
  }

  async function deleteFavourite(questionId) {
    setDeletingQuestionId(questionId)
    try {
      const response = await fetch(`${FAVOURITES_API_URL}${questionId}/`, {
        method: "DELETE",
        credentials: "include",
        headers: {
          Accept: "application/json",
        },
      })
      if (!response.ok) throw new Error("Could not remove favourite.")
      await mutate()
    } finally {
      setDeletingQuestionId(null)
    }
  }

  function toggleExpanded(favouriteId) {
    setExpandedIds((current) => {
      const next = new Set(current)
      if (next.has(favouriteId)) next.delete(favouriteId)
      else next.add(favouriteId)
      return next
    })
  }

  function startEditingResponse(response) {
    setEditingResponseId(response.id)
    setEditNoteValue(response.note || "")
  }

  async function saveResponseNote(responseId) {
    const response = await fetch(`${FAVOURITE_RESPONSES_API_URL}${responseId}/`, {
      method: "PATCH",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ note: editNoteValue }),
    })
    if (!response.ok) throw new Error("Could not update response note.")
    await mutate()
    setEditingResponseId(null)
    setEditNoteValue("")
  }

  async function deleteResponse(responseId) {
    if (deletingResponseId !== responseId) {
      setDeletingResponseId(responseId)
      window.setTimeout(() => {
        setDeletingResponseId((current) => (current === responseId ? null : current))
      }, 3000)
      return
    }
    const response = await fetch(`${FAVOURITE_RESPONSES_API_URL}${responseId}/`, {
      method: "DELETE",
      credentials: "include",
      headers: {
        Accept: "application/json",
      },
    })
    if (!response.ok) throw new Error("Could not delete response.")
    setDeletingResponseId(null)
    await mutate()
  }

  if (error) return <div className="p-10 text-ax-bad">Failed to load favourites</div>
  if (isLoading && !favourites.length) return <div className="p-10 text-ax-text-e">Loading favourites...</div>

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <label className="mb-1 block text-[12px] font-medium text-ax-muted-3">
            Search
          </label>
          <input
            className="h-10 w-full rounded-xl border border-ax-line/55 bg-ax-tint/[0.035] px-4 text-sm text-ax-text outline-none focus:border-ax-peri-2/40"
            placeholder="Search question text..."
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
        </div>
        <div className="min-w-[160px]">
          <label className="mb-1 block text-[12px] font-medium text-ax-muted-3">
            Question Type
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
          <label className="mb-1 block text-[12px] font-medium text-ax-muted-3">
            Level
          </label>
          <FilterDropdown
            active={Boolean(levelFilter)}
            label={LEVEL_FILTER_OPTIONS.find((opt) => opt.value === levelFilter)?.label || "Any level"}
            onChange={setLevelFilter}
            options={LEVEL_FILTER_OPTIONS}
            value={levelFilter}
          />
        </div>
        {subject && (
          <div className="min-w-[160px]">
            <label className="mb-1 block text-[12px] font-medium text-ax-muted-3">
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

      <div className="rounded-2xl border border-ax-line/55 bg-ax-surface/90 p-4">
        {favourites.length === 0 && !isValidating ? (
          <div className="flex min-h-[320px] items-center justify-center px-6 text-center text-lg text-ax-muted">
            No saved questions yet. Start practising and save questions as you go.
          </div>
        ) : (
          <div className="max-h-[min(70vh,720px)] overflow-auto">
            <Table className="w-full table-auto border-separate border-spacing-y-2">
              <TableHeader className="sticky top-0 z-10 bg-ax-surface/95 backdrop-blur-sm [&_tr]:border-0">
                <TableRow className="border-0 hover:bg-transparent">
                  <TableHead className="w-10 px-2" />
                  <TableHead className="w-20 px-4 text-xs font-medium text-ax-muted-3">
                    Type
                  </TableHead>
                  <TableHead className="max-w-[520px] px-4 text-xs font-medium text-ax-muted-3">
                    Question Preview
                  </TableHead>
                  <TableHead className="w-36 px-4 text-xs font-medium text-ax-muted-3">
                    Level
                  </TableHead>
                  <TableHead className="w-64 px-4 text-xs font-medium text-ax-muted-3">
                    Topics/Tags
                  </TableHead>
                  <TableHead className="w-28 px-4 text-right text-xs font-medium text-ax-muted-3">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {favourites.map((favourite) => {
                  const item = favourite.question || {}
                  const preview = withoutDiagramLines(item.question_preview ?? item.question_text ?? "")
                  const tags = item.tags || []
                  const responses = favourite.responses || []
                  const isExpanded = expandedIds.has(favourite.id)
                  return (
                    <Fragment key={favourite.id}>
                      <TableRow
                        className="cursor-pointer border-0 bg-ax-surface text-ax-text shadow-sm transition-colors hover:bg-ax-raised [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl"
                        onClick={() => router.push(`/subjects/${subjectSlug}/progress/favourites/${item.id}`)}
                      >
                        <TableCell className="px-2">
                          {responses.length > 0 && (
                            <button
                              type="button"
                              aria-label={isExpanded ? "Hide saved responses" : "Show saved responses"}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-ax-line/55 text-ax-muted transition-colors hover:border-ax-peri/55 hover:text-ax-peri-soft"
                              onClick={(event) => {
                                event.stopPropagation()
                                toggleExpanded(favourite.id)
                              }}
                            >
                              <ChevronDown className={cn("size-4 transition-transform", isExpanded && "rotate-180")} />
                            </button>
                          )}
                        </TableCell>
                        <TableCell className="px-4">
                          <span className="rounded-full border border-ax-line-strong/45 bg-ax-peri/10 px-2 py-1 text-[11.5px] font-semibold text-ax-peri-soft">
                            {questionTypeLabel(item.question_type)}
                          </span>
                        </TableCell>
                        <TableCell className="max-w-[520px] px-4">
                          <div className="flex min-w-0 items-center gap-2">
                            <div className="min-w-0 flex-1 overflow-hidden whitespace-nowrap [mask-image:linear-gradient(to_right,black_70%,transparent_100%)]">
                              <InlineMathPreview>{preview}</InlineMathPreview>
                            </div>
                            {responses.length > 0 && (
                              <span className="shrink-0 rounded-full border border-ax-line px-2 py-0.5 text-[11.5px] text-ax-dim-2">
                                {responses.length} response{responses.length > 1 ? "s" : ""}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="px-4">
                          <span className="rounded-lg border border-ax-line-strong/70 bg-ax-peri/10 px-3 py-2 text-[12px] font-medium text-ax-peri">
                            {titleCase(item.level || "exam_practice")}
                          </span>
                        </TableCell>
                        <TableCell className="min-w-0 max-w-[16rem] px-4 align-top">
                          <div className="flex min-w-0 flex-wrap content-start gap-1.5">
                            {tags.slice(0, 4).map((tag) => (
                              <span
                                className="max-w-full truncate rounded-full border border-ax-line/60 bg-ax-raised px-2 py-1 text-[12px] text-ax-text-e"
                                key={tag.id}
                                title={tag.name}
                              >
                                {tag.name}
                              </span>
                            ))}
                            {tags.length > 4 && (
                              <span className="shrink-0 rounded-full border border-ax-line/55 bg-ax-tint/[0.035] px-2 py-1 text-[12px] text-ax-muted-3">
                                +{tags.length - 4}
                              </span>
                            )}
                            {tags.length === 0 && <span className="text-xs text-ax-muted">Untagged</span>}
                          </div>
                        </TableCell>
                        <TableCell className="px-4">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              aria-label="Edit favourite note"
                              className="inline-flex size-9 items-center justify-center rounded-lg border border-ax-line-strong/45 text-ax-peri-soft transition-colors hover:border-ax-peri/70 hover:bg-ax-peri/10"
                              onClick={(event) => {
                                event.stopPropagation()
                                setEditingFavourite(favourite)
                              }}
                            >
                              <Pencil className="size-4" />
                            </button>
                            <button
                              type="button"
                              aria-label="Remove from favourites"
                              disabled={deletingQuestionId === item.id}
                              className="inline-flex size-9 items-center justify-center rounded-lg border border-ax-line-strong/35 text-ax-muted-2 transition-colors hover:border-ax-peri/55 hover:bg-ax-peri/8 hover:text-ax-peri-soft disabled:cursor-not-allowed disabled:opacity-55"
                              onClick={(event) => {
                                event.stopPropagation()
                                deleteFavourite(item.id)
                              }}
                            >
                              {deletingQuestionId === item.id ? (
                                <Loader2 className="size-4 animate-spin" />
                              ) : (
                                <Trash2 className="size-4" />
                              )}
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                      {isExpanded && responses.length > 0 && (
                        <TableRow className="border-0 bg-transparent hover:bg-transparent">
                          <TableCell colSpan={6} className="px-4 pb-4 pt-0">
                            <div className="ml-10 overflow-hidden rounded-2xl border border-ax-line/55 bg-ax-surface/95">
                              {responses.map((savedResponse, index) => (
                                <div
                                  key={savedResponse.id}
                                  className="cursor-pointer border-b border-ax-line px-4 py-3 transition-colors last:border-b-0 hover:bg-ax-raised"
                                  onClick={() => router.push(`/subjects/${subjectSlug}/progress/favourites/${item.id}/responses/${savedResponse.id}`)}
                                >
                                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                                    <p className="text-[12px] font-semibold text-ax-muted-3">Response {index + 1}</p>
                                    <span
                                      className={cn(
                                        "rounded-full border px-2 py-0.5 text-[12px] font-medium",
                                        responseIsMarked(savedResponse)
                                          ? "border-ax-good-deep/35 bg-ax-good-deep/10 text-ax-good"
                                          : "border-ax-bad-deep/35 bg-ax-bad-deep/10 text-ax-bad-2"
                                      )}
                                    >
                                      {responseIsMarked(savedResponse) ? "Marked" : "Unmarked"}
                                    </span>
                                    <p className="text-[12px] text-ax-peri-soft">
                                      {responseIsMarked(savedResponse)
                                        ? `${savedResponse.marks_awarded}/${savedResponse.marks_possible ?? "?"} marks`
                                        : <span className="text-ax-dim-2">-</span>}
                                    </p>
                                    <p className="text-[12px] text-ax-dim-2">{formatAttemptDate(savedResponse.created_at)}</p>
                                    <div className="ml-auto flex items-center gap-2">
                                      <button
                                        type="button"
                                        aria-label="Edit response note"
                                        className="inline-flex size-8 items-center justify-center rounded-lg border border-ax-line-strong/35 text-ax-muted transition-colors hover:border-ax-peri/60 hover:text-ax-peri-soft"
                                        onClick={(event) => {
                                          event.stopPropagation()
                                          startEditingResponse(savedResponse)
                                        }}
                                      >
                                        <Pencil className="size-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label="Delete response"
                                        className={cn(
                                          "inline-flex size-8 items-center justify-center rounded-lg border transition-colors",
                                          deletingResponseId === savedResponse.id
                                            ? "border-ax-peri/60 bg-ax-peri/8 text-ax-peri"
                                            : "border-ax-line-strong/25 text-ax-faint hover:border-ax-peri/55 hover:text-ax-peri-soft"
                                        )}
                                        onClick={(event) => {
                                          event.stopPropagation()
                                          deleteResponse(savedResponse.id)
                                        }}
                                      >
                                        <Trash2 className="size-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                  {editingResponseId === savedResponse.id ? (
                                    <div
                                      className="mt-2 flex gap-2"
                                      onClick={(event) => event.stopPropagation()}
                                    >
                                      <input
                                        value={editNoteValue}
                                        onChange={(event) => setEditNoteValue(event.target.value)}
                                        className="h-9 min-w-0 flex-1 rounded-lg border border-ax-line bg-ax-surface px-3 text-[12px] text-ax-text-2 outline-none focus:border-ax-line-strong/55"
                                        placeholder="Response note"
                                      />
                                      <button
                                        type="button"
                                        className="h-9 rounded-lg border border-ax-peri/50 px-3 text-[12px] font-semibold text-ax-peri-soft hover:bg-ax-peri/10"
                                        onClick={() => saveResponseNote(savedResponse.id)}
                                      >
                                        Save
                                      </button>
                                      <button
                                        type="button"
                                        className="h-9 rounded-lg border border-ax-line px-3 text-[12px] font-semibold text-ax-faint hover:text-ax-muted-2"
                                        onClick={() => {
                                          setEditingResponseId(null)
                                          setEditNoteValue("")
                                        }}
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : savedResponse.note ? (
                                    <p className="mt-0.5 max-w-[420px] truncate text-[12px] text-ax-muted">
                                      {savedResponse.note}
                                    </p>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
      {editingFavourite && (
        <SaveQuestionModal
          existingNote={editingFavourite.note || ""}
          favourited
          loading={savingNote}
          onClose={() => setEditingFavourite(null)}
          onSave={saveNote}
        />
      )}
    </>
  )
}
