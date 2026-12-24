"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { useParams } from "next/navigation"
import useSWR, { preload } from "swr"
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Crop,
  Keyboard,
  Lightbulb,
  Loader2,
  Mic,
  PenLine,
  RotateCcw,
  ScanLine,
  Sigma,
  Trash2,
  Type,
  Upload,
  X,
} from "lucide-react"

import { MarkdownMath } from "@/components/MarkdownMath"
import { TopicPicker, topicTree } from "@/components/TopicPicker"
import { CriteriaList, WorkedSolution } from "@/components/WorkedSolution"
import HandwritingCanvas from "@/components/answering/HandwritingCanvas"
import { useAuth } from "@/components/authProvider"
import { MarkedAnswer, MarkingProgress, NotMarked } from "@/components/marking/MarkedAnswer"
import { MarkingCost } from "@/components/marking/MarkingCost"
import SaveAttemptModal from "@/components/favourites/SaveAttemptModal"
import fetcher from "@/lib/fetcher"
import { forStorage, isMarkedAnswer, isRefusal } from "@/lib/markedAnswer"
import { cn, createId as createUploadId } from "@/lib/utils"
import { optionColumns, optionsGridClass, partLabel, partVisuals, unplacedVisuals } from "@/lib/questionText"
import { McqOptionDiagrams } from "@/components/McqOptionDiagrams"
import { McqTable, PlacedText } from "@/components/QuestionContent"
import { uniqueSvgIds } from "@/lib/svgIds"
import { themedSvg, useDarkTheme } from "@/lib/theme"
import { diagramsFor, isBlankSolution, relabelOptions } from "@/lib/solutions"
import { exportStrokeDataForStorage } from "@/services/handwriting/answer_export"
import { pagesToPdf } from "@/services/scanner/imageIO"

// The scanner (camera, edge detection, image processing) loads only when opened.
const DocumentScanner = dynamic(() => import("@/components/scanner/DocumentScanner"), { ssr: false })
// Browser-only (speech recognition / WebRTC support is detected on the client).
const VoiceTutor = dynamic(() => import("@/components/voice/VoiceTutor"), { ssr: false })

const QUESTIONS_API_URL = "/api/questions/"
const TAGS_API_URL = "/api/questions/tags/"
const STORAGE_PREFIX = "axon-daily-practice"
const AMBER = "var(--ax-peri)"

// Photo tab limits (the backend enforces the same): scanned pages + uploaded files.
const MAX_ANSWER_PAGES = 15
const ANSWER_TAB_ICONS = { type: Type, draw: PenLine, photo: Camera, voice: Mic }
const UPLOAD_MAX_BYTES = 15 * 1024 * 1024
const UPLOAD_ACCEPT = "image/*,.pdf,application/pdf"

function ScanAction({ label, icon: Icon, onClick, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="flex h-9 flex-1 items-center justify-center rounded-lg text-ax-muted-2 transition-colors hover:bg-ax-tint/[0.05] hover:text-ax-peri-3 disabled:pointer-events-none disabled:opacity-30"
    >
      <Icon className="size-4" />
    </button>
  )
}

/** Full-screen view of the scanned pages, with previous/next. */
function ScanPreview({ pages, index, onIndex, onClose }) {
  const page = pages[index]
  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-black/90" role="dialog" aria-modal="true" aria-label="Scanned page preview">
      <div className="flex h-14 shrink-0 items-center justify-between px-4 text-ax-text">
        <p className="text-[13px] font-semibold">
          Page {index + 1} of {pages.length}
        </p>
        <button type="button" onClick={onClose} className="flex size-10 items-center justify-center rounded-full hover:bg-ax-tint/[0.08]" aria-label="Close preview">
          <X className="size-5" />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={page.resultUrl} alt={`Scanned page ${index + 1}`} className="max-h-full max-w-full bg-white object-contain" />
        {index > 0 && (
          <button
            type="button"
            onClick={() => onIndex(index - 1)}
            className="absolute left-3 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white"
            aria-label="Previous page"
          >
            <ChevronLeft className="size-6" />
          </button>
        )}
        {index < pages.length - 1 && (
          <button
            type="button"
            onClick={() => onIndex(index + 1)}
            className="absolute right-3 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white"
            aria-label="Next page"
          >
            <ChevronRight className="size-6" />
          </button>
        )}
      </div>
    </div>
  )
}

function formatBytes(bytes) {
  return bytes >= 1024 * 1024 ? (bytes / (1024 * 1024)).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB"
}

const levelOptions = ["Foundational", "Intermediate", "Exam Practice", "Challenge"]
const typeOptions = ["SAQ", "MCQ"]

function titleCase(value = "") {
  return value
    .replaceAll("-", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function levelValue(label = "") {
  return label.toLowerCase().replaceAll(" ", "_")
}

function levelLabel(value = "") {
  return titleCase(value || "exam_practice")
}

function shuffledOptions(options = []) {
  const next = [...options]
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const temp = next[i]
    next[i] = next[j]
    next[j] = temp
  }
  return next
}

function optionsForPracticeDisplay(options = [], shouldShuffle = false) {
  const ordered = shouldShuffle ? shuffledOptions(options) : [...options]
  return ordered.map((option, index) => {
    const originalLetter = option.answer_letter || option.letter || String.fromCharCode(65 + index)
    return {
      ...option,
      answer_letter: originalLetter,
      display_letter: String.fromCharCode(65 + index),
    }
  })
}

function storageKey(slug) {
  return `${STORAGE_PREFIX}:${slug || "subject"}`
}

function greetingForNow() {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}

function normalize(value = "") {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
}

function tagLooksLike(tag, words) {
  const haystack = normalize(`${tag.name} ${tag.slug}`)
  return words.some((word) => haystack.includes(word))
}

function splitTags(tags = []) {
  const year = []
  const difficulty = []
  const type = []
  const topics = []

  tags.forEach((tag) => {
    if (tag.tag_kind === "microskill") return
    if (tag.layer && tag.layer > 2) return
    if (tagLooksLike(tag, ["year 11", "year11", "yr 11", "yr11"])) {
      year.push(tag)
      return
    }
    if (tagLooksLike(tag, ["year 12", "year12", "yr 12", "yr12"])) {
      year.push(tag)
      return
    }
    if (tagLooksLike(tag, ["foundation", "intermediate", "advanced", "easy", "hard"])) {
      difficulty.push(tag)
      return
    }
    if (tagLooksLike(tag, ["saq", "mcq", "short answer", "extended response"])) {
      type.push(tag)
      return
    }
    topics.push(tag)
  })

  return {
    year,
    difficulty,
    type,
    topics: topics.sort((a, b) => {
      if ((a.layer || 1) !== (b.layer || 1)) return (a.layer || 1) - (b.layer || 1)
      return a.name.localeCompare(b.name)
    }),
  }
}

// The course decides the year: Year 11 and Year 12 of a subject are separate courses.
function courseYear(subject) {
  return subject?.year_level ? `Year ${subject.year_level}` : "Year 12"
}

function defaultConfig(subject) {
  return {
    year: courseYear(subject),
    course: subject?.name || "Mathematical Methods",
    topicIds: [],
    topicNames: [],
    level: "",
    type: "",
  }
}

function configTagIds(config, buckets) {
  const selectedTopicIds = new Set(config.topicIds || [])
  const selectedTopicNames = new Set((config.topicNames || []).map(normalize))

  return buckets.topics
    .filter((tag) => selectedTopicIds.has(tag.id) || selectedTopicNames.has(normalize(tag.name)))
    .map((tag) => tag.id)
}

function questionMatchesConfig(question, config, buckets) {
  if (config.type) {
    const questionType = question.question_type?.toUpperCase()
    if (questionType !== config.type.toUpperCase()) return false
  }

  if (config.level) {
    const questionLevel = question.level || "exam_practice"
    if (questionLevel !== levelValue(config.level)) return false
  }

  const selectedTagIds = new Set(configTagIds(config, buckets))
  if (!selectedTagIds.size) return true

  const questionTagIds = new Set((question.tags || []).map((tag) => tag.id))
  return [...selectedTagIds].every((id) => questionTagIds.has(id))
}

function randomItem(items) {
  if (!items.length) return null
  return items[Math.floor(Math.random() * items.length)]
}

function unwrapQuestions(data) {
  if (Array.isArray(data)) return data
  return data?.results || []
}

function formatTimer(seconds) {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${minutes}:${String(remainder).padStart(2, "0")}`
}

async function parseJsonResponse(response) {
  const text = await response.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return {
      detail:
        "Server returned a non-JSON response (often HTML from a gateway timeout or crash). Check API logs and payload size.",
      message: "non-json",
      raw: text.slice(0, 800),
      status: response.status,
    }
  }
}

function SelectionChip({ children, onRemove, muted = false, subtle = false }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      disabled={muted}
      className={cn(
        // A long topic name wraps inside the card instead of running past its edge.
        "inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-[16px] border px-3 py-1 text-left text-[13px] leading-snug transition-colors",
        muted
          ? "cursor-default border-dashed border-ax-line text-ax-muted"
          : subtle
            ? "min-h-7 border-ax-line text-ax-text-2 hover:border-ax-peri/50 hover:text-ax-text"
            : "border-ax-peri/40 bg-ax-peri/10 text-ax-peri-4 hover:border-ax-peri/70"
      )}
    >
      <span className="min-w-0 break-words">{children}</span>
      {!muted && <X className={cn("size-3.5 shrink-0", subtle ? "text-ax-muted" : "text-ax-peri")} />}
    </button>
  )
}

function OptionButton({ children, active, disabled, onClick }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "min-h-9 rounded-full border px-4 text-[14px] transition-colors",
        active
          ? "border-ax-peri/55 bg-ax-peri/12 text-ax-peri-5"
          : "border-ax-line text-ax-text-2 hover:border-ax-line-strong hover:text-ax-text",
        disabled && "cursor-not-allowed border-ax-line text-ax-muted hover:border-ax-line hover:text-ax-muted"
      )}
    >
      {children}
    </button>
  )
}

function FilterGroup({ label, hint, children }) {
  return (
    <div className="border-t border-ax-line px-7 py-6 first:border-t-0">
      <div className={`${children ? "mb-3.5 " : ""}flex items-baseline justify-between gap-4`}>
        <p className="text-[14px] font-medium text-ax-text">{label}</p>
        {hint && <p className="text-[12.5px] text-ax-muted">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

// One setup page: what to practise on the left, how many questions are available on the right.
// Questions are drawn at random from those, as before.
function PracticeHome({ buckets, config, dataLoading, matches, onChange, onGenerate, subject, userName, testing = false }) {
  const topicById = new Map(buckets.topics.map((tag) => [tag.id, tag]))
  const selectedTopicTags = config.topicIds.map((id) => topicById.get(id)).filter(Boolean)
  // Chosen topics, each with its chosen subtopics, in the picker's order.
  const chosenIds = new Set(config.topicIds)
  const topicGroups = topicTree(buckets.topics)
    .map(({ topic, subtopics }) => ({ topic, subtopics: subtopics.filter((tag) => chosenIds.has(tag.id)) }))
    .filter((group) => chosenIds.has(group.topic.id) || group.subtopics.length)
  const chosenTopicCount = topicGroups.filter((group) => chosenIds.has(group.topic.id)).length
  const chosenSubtopicCount = selectedTopicTags.length - chosenTopicCount
  const chips = [
    config.level && { key: "level", label: config.level, type: "level" },
    config.type && { key: "type", label: config.type, type: "type" },
  ].filter(Boolean)
  const canGenerate = Boolean(config.year && config.course && !dataLoading)
  const greeting = greetingForNow()
  const displayName = String(userName || "there").trim() || "there"

  function setTopics(nextTopicIds) {
    onChange({
      ...config,
      topicIds: nextTopicIds,
      topicNames: nextTopicIds.map((id) => topicById.get(id)?.name).filter(Boolean),
    })
  }

  function toggleTopic(tag) {
    const selected = config.topicIds.includes(tag.id)
    const childIds = tag.layer === 1 ? buckets.topics.filter((item) => item.parent_id === tag.id).map((item) => item.id) : []
    const removeIds = new Set([tag.id, ...childIds])
    setTopics(selected ? config.topicIds.filter((id) => !removeIds.has(id)) : [...config.topicIds, tag.id])
  }

  function removeChip(chip) {
    if (chip.type === "level") onChange({ ...config, level: "" })
    else if (chip.type === "type") onChange({ ...config, type: "" })
  }

  return (
    <main className="min-h-[calc(100vh-64px)] bg-ax-page px-6 pb-20 pt-12 text-ax-text md:px-12 lg:px-16">
      <section className="ax-rise mx-auto w-full max-w-6xl">
        <p className="font-mono text-[12.5px] text-ax-muted">
          {testing ? "Testing · answers here are for checking questions" : `${config.year || courseYear(subject)} · ${subject?.name || config.course}`}
        </p>
        <h1 className="mt-3 text-[clamp(1.9rem,3vw,2.6rem)] font-semibold leading-[1.1] tracking-[-0.025em]" suppressHydrationWarning>
          {testing ? "Practice" : greeting} {!testing && <span className="text-ax-peri-soft">{displayName}.</span>}
        </h1>

        <div className="mt-12 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="overflow-hidden rounded-2xl border border-ax-line bg-ax-surface">
            <FilterGroup label="Course" hint={testing ? "This course" : "Set by your class"}>
              <div className="flex flex-wrap gap-2">
                <OptionButton active={config.year === courseYear(subject)} onClick={() => onChange({ ...config, year: courseYear(subject) })}>
                  {courseYear(subject)}
                </OptionButton>
                <OptionButton active onClick={() => onChange({ ...config, course: subject?.name || config.course })}>
                  {subject?.name || config.course}
                </OptionButton>
              </div>
            </FilterGroup>

            <FilterGroup
              label="Topics"
              hint={
                chosenTopicCount || chosenSubtopicCount
                  ? [
                      chosenTopicCount && `${chosenTopicCount} ${chosenTopicCount === 1 ? "topic" : "topics"}`,
                      chosenSubtopicCount > 0 && `${chosenSubtopicCount} ${chosenSubtopicCount === 1 ? "subtopic" : "subtopics"}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : "Any topic"
              }
            >
              {buckets.topics.length ? (
                <TopicPicker topics={buckets.topics} selectedIds={config.topicIds} onToggle={toggleTopic} />
              ) : (
                <p className="text-[15.5px] text-ax-muted">No topic tags have been added yet.</p>
              )}
            </FilterGroup>

            <FilterGroup label="Dot points" hint="Coming soon" />

            <FilterGroup label="Level" hint={config.level ? null : "Any level"}>
              <div className="flex flex-wrap gap-2">
                {(subject?.levels?.length ? subject.levels.map((row) => row.label) : levelOptions).map((option) => (
                  <OptionButton key={option} active={config.level === option} onClick={() => onChange({ ...config, level: config.level === option ? "" : option })}>
                    {option}
                  </OptionButton>
                ))}
              </div>
            </FilterGroup>

            <FilterGroup label="Type" hint={config.type ? null : "Short answer and multiple choice"}>
              <div className="flex flex-wrap gap-2">
                {typeOptions.map((option) => (
                  <OptionButton key={option} active={config.type === option} onClick={() => onChange({ ...config, type: config.type === option ? "" : option })}>
                    {option === "SAQ" ? "Short answer" : option === "MCQ" ? "Multiple choice" : option}
                  </OptionButton>
                ))}
              </div>
            </FilterGroup>
          </div>

          <aside className="min-w-0 rounded-2xl border border-ax-line bg-ax-surface p-7 lg:sticky lg:top-[88px]">
            <p className="text-[13.5px] text-ax-muted">Available questions</p>
            <p className="mt-1.5 text-[34px] leading-none tracking-[-0.01em] text-ax-text font-semibold">
              {dataLoading ? <Loader2 className="my-1.5 size-7 animate-spin text-ax-muted" /> : matches.length}
            </p>
            <div className="mt-5 space-y-2.5">
              {topicGroups.map(({ topic, subtopics }) => (
                <div key={topic.id} className="flex flex-wrap items-center gap-1.5">
                  {chosenIds.has(topic.id) && (
                    <SelectionChip onRemove={() => toggleTopic(topic)}>{topic.name}</SelectionChip>
                  )}
                  {subtopics.map((tag) => (
                    <SelectionChip key={tag.id} subtle onRemove={() => toggleTopic(tag)}>
                      {tag.name}
                    </SelectionChip>
                  ))}
                </div>
              ))}
              {chips.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {chips.map((chip) => (
                    <SelectionChip key={chip.key} onRemove={() => removeChip(chip)}>
                      {chip.label}
                    </SelectionChip>
                  ))}
                </div>
              )}
              {!chips.length && !topicGroups.length && (
                <div className="flex flex-wrap gap-2">
                  <SelectionChip muted>Every topic, level and type</SelectionChip>
                </div>
              )}
            </div>

            {!dataLoading && !matches.length && (
              <p className="mt-6 text-[14px] leading-relaxed text-ax-muted">None available. Remove a filter to widen it.</p>
            )}

            <button
              type="button"
              onClick={() => onGenerate("home")}
              disabled={!canGenerate}
              title={canGenerate ? "Begin practice" : dataLoading ? "Loading question data" : "Choose a year and course first"}
              className="mt-7 inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-ax-text text-[15px] font-medium text-ax-page transition-colors hover:bg-ax-text-max disabled:cursor-not-allowed disabled:opacity-45"
            >
              {dataLoading ? <Loader2 className="size-4 animate-spin" /> : null}
              {dataLoading ? "Loading questions" : "Begin practice"}
              {!dataLoading && <ArrowRight className="size-4" />}
            </button>
          </aside>
        </div>
      </section>
    </main>
  )
}

export function Attachment({ attachment }) {
  if (!attachment?.data_url || !attachment?.mime_type?.startsWith("image/")) return null

  return (
    <figure className="mx-auto my-8 max-w-3xl overflow-hidden rounded-[6px] border border-ax-line bg-ax-page">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={attachment.data_url}
        alt={attachment.caption || attachment.name || "Question image"}
        className="mx-auto max-h-[420px] w-full object-contain"
      />
      {(attachment.caption || attachment.name) && (
        <figcaption className="border-t border-ax-line px-4 py-2 text-xs text-ax-muted">
          {attachment.caption || attachment.name}
        </figcaption>
      )}
    </figure>
  )
}

export function DiagramSvg({ svg }) {
  const dark = useDarkTheme()
  if (!svg) return null

  return (
    <figure className="mx-auto my-8 flex w-full max-w-3xl justify-center overflow-x-auto">
      <div
        className="flex w-full min-w-0 justify-center text-center [&_svg]:!mx-auto [&_svg]:!block [&_svg]:h-auto [&_svg]:max-h-[420px] [&_svg]:max-w-full [&_svg]:shrink-0"
        dangerouslySetInnerHTML={{ __html: uniqueSvgIds(themedSvg(svg, dark)) }}
      />
    </figure>
  )
}

function preferredSolution(solutions = []) {
  return solutions.find((solution) => solution.is_preferred) || solutions[0] || null
}

function solutionForMatch(solutions = [], matchedName = "") {
  const normalized = String(matchedName || "").trim().toLowerCase()
  if (normalized) {
    const matched = solutions.find(
      (solution) => String(solution.name || "").trim().toLowerCase() === normalized
    )
    if (matched) return matched
  }
  return preferredSolution(solutions)
}

/** Text of (a) itself when (a) is split into (i), (ii), ...: shown above its first subpart. */
export function PartLead({ part }) {
  const diagrams = partVisuals(part).lead
  if (!part.lead_text && !diagrams.length) return null
  return (
    <div className="mb-5">
      {part.lead_text && (
        <PlacedText
          renderText={(text) => <MarkdownMath className="text-[16px] leading-[1.7] md:text-[16px]">{text}</MarkdownMath>}
          renderVisual={(visual) => <DiagramSvg svg={visual.svg} />}
          text={part.lead_text}
          visuals={part.tikz_visuals}
        />
      )}
      {diagrams.map((visual, index) => (
        <DiagramSvg svg={visual.svg} key={visual.id || index} />
      ))}
    </div>
  )
}

function sampleAnswersForQuestion(question, markingResult = null) {
  function answer(source, matched, label) {
    const solution = solutionForMatch(source?.solutions || [], matched)
    const content = String(solution?.sample_solution || source?.sample_solution || "").trim()
    const visuals = diagramsFor(content, source?.solution_visuals, !solution || solution.is_preferred || source.solutions.length === 1)
    return { content, visuals, label: label(solution?.name) }
  }
  const written = (item) => !isBlankSolution(item.content) || item.visuals.some((visual) => visual.svg)

  const partAnswers = (question?.parts || [])
    .map((part, index) => {
      const resultPart = (markingResult?.parts || []).find(
        (item) => String(item.label || "").trim().toLowerCase() === String(part.label || "").trim().toLowerCase()
      )
      const title = `Part ${partLabel(part.label, index)}`
      return answer(part, resultPart?.matched_solution, (name) => (name && name !== "Main Solution" ? `${title}: ${name}` : title))
    })
    .filter(written)
  if (partAnswers.length) return partAnswers

  return [
    answer(question, markingResult?.parts?.[0]?.matched_solution || markingResult?.matched_solution, (name) => (name && name !== "Main Solution" ? name : "")),
  ].filter(written)
}

export function SampleAnswers({ markingResult = null, question }) {
  if (question?.question_type === "mcq") {
    return question.correct_option ? <McqAnswer correctOption={question.correct_option} explanation={question.explanation} visuals={question.solution_visuals} /> : null
  }
  const sampleAnswers = sampleAnswersForQuestion(question, markingResult)
  if (!sampleAnswers.length) return null

  return (
    <section className="mt-8 overflow-hidden rounded-2xl border border-ax-line bg-ax-surface">
      <h2 className="border-b border-ax-line px-7 py-5 text-[18px] text-ax-text font-semibold">Worked solution</h2>
      <div className="divide-y divide-ax-line">
        {sampleAnswers.map((answer, index) => (
          <article key={`${index}-${answer.label}`} className="min-w-0 px-7 py-6">
            {answer.label && <h3 className="mb-3 text-[15px] text-ax-text-2">{answer.label}</h3>}
            <WorkedSolution text={answer.content} visuals={answer.visuals} />
          </article>
        ))}
      </div>
    </section>
  )
}

/** Short answer questions only: what each mark was for. */
export function MarkingCriteriaSummary({ question }) {
  if (!question || question.question_type === "mcq") return null
  const written = (group) => group.rows.some((row) => String(row.text || "").trim())
  const partRows = (question.parts || [])
    .map((part, index) => ({ label: `Part ${partLabel(part.label, index)}`, rows: part.marking_criteria || [] }))
    .filter(written)
  const groups = partRows.length ? partRows : [{ label: "", rows: question.marking_criteria || [] }].filter(written)
  if (!groups.length) return null

  return (
    <section className="mt-4 overflow-hidden rounded-2xl border border-ax-line bg-ax-surface">
      <h2 className="border-b border-ax-line px-7 py-5 text-[18px] text-ax-text font-semibold">Marking criteria</h2>
      <div className="divide-y divide-ax-line">
        {groups.map((group, index) => (
          <article key={`${index}-${group.label}`} className="min-w-0 px-7 py-6">
            {group.label && <h3 className="mb-3 text-[15px] text-ax-text-2">{group.label}</h3>}
            <CriteriaList rows={group.rows} />
          </article>
        ))}
      </div>
    </section>
  )
}

function McqAnswer({ correctOption, explanation, visuals }) {
  return (
    <section className="mt-8 min-w-0 rounded-2xl border border-ax-line bg-ax-surface px-7 py-6">
      <h2 className="mb-3 text-[18px] text-ax-text font-semibold">Correct answer: <span className="text-ax-good">{correctOption}</span></h2>
      <WorkedSolution text={explanation} visuals={visuals} />
    </section>
  )
}

function McqResultCard({ result, options = [] }) {
  if (!result) return null
  const correct = Boolean(result.correct)
  const right = options.find((option) => (option.answer_letter || option.letter) === result.correct_option)
  return (
    <div
      className={cn(
        "mt-5 rounded-2xl border bg-ax-surface px-7 py-6 font-sans text-[14px] leading-relaxed text-ax-text-2",
        correct ? "border-ax-good/35" : "border-ax-bad/30"
      )}
    >
      <p className={cn("flex items-center gap-2.5 text-[19px] font-semibold", correct ? "text-ax-good" : "text-ax-bad")}>
        {correct ? <Check className="size-5" /> : <X className="size-5" />}
        {correct ? "Correct" : "Not quite"}
      </p>
      {result.correct_option && (
        <p className="mt-1.5 text-[15px] text-ax-text">Correct answer: {right?.display_letter || result.correct_option}</p>
      )}
      <div className="mt-3"><WorkedSolution text={relabelOptions(result.explanation, options)} visuals={result.solution_visuals} /></div>
    </div>
  )
}

/** Something to put right before the answer can be marked. */
function AnswerProblem({ message }) {
  return <p className="mt-5 rounded-xl border border-ax-line bg-ax-surface px-5 py-4 text-[15px] leading-relaxed text-ax-text" role="alert"><span className="mr-2.5 inline-block size-1.5 -translate-y-0.5 rounded-full bg-ax-mark" aria-hidden />{message}</p>
}

function AnswerArea({
  betaSampleRevealed,
  markingDisabled,
  markingError,
  markingLoading,
  markingResult,
  onBetaReveal,
  onNextQuestion,
  onResult,
  onSubmit,
  onToggleQuestionLock,
  lockedQuestionHeight = 0,
  question,
  questionId,
  questionLocked,
  selectedMcqOption,
  testingSlug = null,
}) {
  const [activeTab, setActiveTab] = useState("type")
  const [typedAnswer, setTypedAnswer] = useState("")
  const [submitted, setSubmitted] = useState(false)
  const [submittedTab, setSubmittedTab] = useState(null)
  const [saveModalOpen, setSaveModalOpen] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveKind, setSaveKind] = useState(null)
  const handwritingRef = useRef(null)
  const notepadRef = useRef(null)
  const voiceMessagesRef = useRef([])
  const [problem, setProblem] = useState(null) // { tab, message }: nothing was sent for marking
  const [uploads, setUploads] = useState([])
  // Scanned pages (from the in-app scanner), in answer order. Temporary: they
  // live only while this question is open.
  const [scans, setScans] = useState([])
  const scanUrlsRef = useRef(new Set())
  const [scannerTask, setScannerTask] = useState(null) // { mode: "new" | "retake" | "edit", page? }
  const [previewIndex, setPreviewIndex] = useState(null)
  // The Voice tutor has nothing to mark: once its conversation is finished or
  // stopped, the student can move on.
  const [voiceFinished, setVoiceFinished] = useState(false)
  const [submittedStrokes, setSubmittedStrokes] = useState(null)
  const [refusal, setRefusal] = useState(null) // { tab, result }: the marker found nothing to mark
  const pagesUsed = scans.length + uploads.length
  const isMcq = question?.question_type === "mcq"
  const locked = submitted && !markingDisabled
  // Voice only exists for questions whose author enabled it (the backend enforces the same).
  const voiceAvailable = !markingDisabled && Boolean(question?.voice_enabled)
  const [mcqVoiceOpen, setMcqVoiceOpen] = useState(false)
  const answerTabs = markingDisabled
    ? ["type", "draw"]
    : voiceAvailable
      ? ["type", "draw", "photo", "voice"]
      : ["type", "draw", "photo"]
  const activeAnswerTab =
    (markingDisabled && activeTab === "photo") || (activeTab === "voice" && !voiceAvailable) ? "type" : activeTab
  const marked = Boolean((markingResult || betaSampleRevealed) && !markingLoading)
  // Marking failed after submitting: never a dead end — retry or move on.
  const markingFailed = Boolean(submitted && markingError && !markingResult && !markingLoading)
  const voiceDone = activeAnswerTab === "voice" && voiceFinished
  const canMoveNext = marked || markingFailed || voiceDone
  useEffect(() => {
    // The question can stay pinned while writing on the canvas or the voice notepad.
    if (activeTab !== "draw" && activeTab !== "voice" && questionLocked) {
      onToggleQuestionLock?.()
    }
    // Intentionally only runs when activeTab changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

  async function submitAnswer() {
    if (canMoveNext) {
      onNextQuestion?.()
      return
    }
    if (locked && !markingDisabled) return
    await sendAnswer()
  }

  // "Try again" after marking failed: submit the same answer once more.
  async function retryMarking() {
    if (!markingLoading) await sendAnswer()
  }

  /** One request reads and marks the answer. kind: the address it is sent to. */
  async function sendToMarking(kind, body, isForm = false) {
    setProblem(null)
    setRefusal(null)
    const data = await onSubmit({ kind, body, isForm })
    if (isRefusal(data)) {
      setRefusal({ tab: activeAnswerTab, result: data })
      setSubmitted(false)
    }
  }

  /** Photo tab: scanned pages as one PDF, then the uploaded files, in order. */
  async function photoForm(force) {
    const formData = new FormData()
    if (scans.length) formData.append("files", await pagesToPdf(scans), "scan.pdf")
    uploads.forEach((item) => formData.append("files", item.file, item.file.name))
    if (force) formData.append("force", "true")
    return formData
  }

  async function markAgainWith(lines) {
    const response = await fetch(`${QUESTIONS_API_URL}marking/responses/${markingResult.response_id}/reread`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ lines }),
    })
    const data = await parseJsonResponse(response)
    if (!response.ok) throw new Error(data.detail || "This could not be marked again. Try once more.")
    onResult({ ...data, images: markingResult.images })
  }

  // force: "Mark it anyway".
  async function sendAnswer({ force = false } = {}) {
    if (isMcq) {
      if (!selectedMcqOption) {
        onSubmit({})
        return
      }
      setSubmitted(true)
      setSubmittedTab("mcq")
      onSubmit({})
      return
    }
    if (markingDisabled) {
      setSubmitted(true)
      setSubmittedTab(activeAnswerTab)
      onBetaReveal?.()
      return
    }

    if (activeAnswerTab === "draw") {
      if (!handwritingRef.current) return
      const { stroke_data: strokeData } = await handwritingRef.current.exportAnswer()
      if (!strokeDataHasInk(strokeData)) {
        setProblem({ tab: "draw", message: "Nothing is written on the canvas yet." })
        return
      }
      setSubmitted(true)
      setSubmittedTab("draw")
      setSubmittedStrokes(strokeData)
      await sendToMarking("drawing", JSON.stringify({ stroke_data: await exportStrokeDataForStorage(strokeData), force }))
      return
    }

    if (activeAnswerTab === "photo") {
      if (!uploads.length && !scans.length) {
        setProblem({ tab: "photo", message: "Scan or upload your working first." })
        return
      }
      setSubmitted(true)
      setSubmittedTab("photo")
      let form
      try {
        form = await photoForm(force)
      } catch {
        setSubmitted(false)
        setProblem({ tab: "photo", message: "Your scanned pages could not be prepared. Remove the last page and try again." })
        return
      }
      await sendToMarking("photos", form, true)
      return
    }

    const text = typedAnswer.trim()
    if (!text) return
    setSubmitted(true)
    setSubmittedTab("type")
    await sendToMarking("text", JSON.stringify({ text }))
  }

  function addUploads(fileList) {
    if (locked) return
    const incoming = Array.from(fileList || [])
    const problems = []
    const accepted = []
    for (const file of incoming) {
      const name = file.name || "upload"
      const isPdf = file.type === "application/pdf" || name.toLowerCase().endsWith(".pdf")
      const isImage = file.type.startsWith("image/")
      if (!isPdf && !isImage) problems.push(`${name} is not an image or PDF.`)
      else if (/\.(heic|heif)$/i.test(name) || /hei[cf]/i.test(file.type)) problems.push(`${name}: export HEIC photos as JPG first.`)
      else if (file.size > UPLOAD_MAX_BYTES) problems.push(`${name} is larger than 15 MB.`)
      else accepted.push({ id: createUploadId(), file, isPdf, previewUrl: isImage ? URL.createObjectURL(file) : "" })
    }
    const room = Math.max(0, MAX_ANSWER_PAGES - uploads.length)
    if (accepted.length > room) problems.push(`Upload at most ${MAX_ANSWER_PAGES} files.`)
    accepted.slice(room).forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl))
    setUploads([...uploads, ...accepted.slice(0, room)])
    setProblem(problems.length ? { tab: "photo", message: problems.join(" ") } : null)
  }

  function commitScans(next) {
    // Revoke preview URLs of pages that are gone (replaced or removed).
    // (The same Set is updated in place so the unmount cleanup sees the latest URLs.)
    const keep = new Set(next.map((page) => page.resultUrl))
    const urls = scanUrlsRef.current
    urls.forEach((url) => {
      if (!keep.has(url)) {
        URL.revokeObjectURL(url)
        urls.delete(url)
      }
    })
    keep.forEach((url) => urls.add(url))
    setScans(next)
  }

  function handleScannerComplete(pages, task) {
    setScannerTask(null)
    if (!pages.length) return
    if (task?.mode === "new") {
      commitScans([...scans, ...pages].slice(0, MAX_ANSWER_PAGES - uploads.length))
    } else {
      const [page] = pages
      commitScans(scans.map((existing) => (existing.id === task.page.id ? page : existing)))
    }
    setProblem(null)
  }

  function moveScan(index, step) {
    if (locked) return
    const target = index + step
    if (target < 0 || target >= scans.length) return
    const next = [...scans]
    ;[next[index], next[target]] = [next[target], next[index]]
    commitScans(next)
  }

  function removeScan(id) {
    if (locked) return
    commitScans(scans.filter((page) => page.id !== id))
    setPreviewIndex(null)
  }

  // Free scan previews when leaving the question.
  useEffect(() => {
    const urls = scanUrlsRef.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  function removeUpload(id) {
    if (locked) return
    const item = uploads.find((entry) => entry.id === id)
    if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl)
    setUploads(uploads.filter((entry) => entry.id !== id))
  }

  function openSaveModal() {
    setSaveError("")
    setSaveKind(attemptKind())
    setSaveModalOpen(true)
  }

  /** What kind of answer would be saved right now (null: only the question). */
  function attemptKind() {
    if (isMcq) return selectedMcqOption ? "mcq" : null
    if (activeAnswerTab === "type") return typedAnswer.trim() ? "text" : canvasHasInk() ? "draw" : null
    if (activeAnswerTab === "draw") return "draw"
    if (activeAnswerTab === "photo") return markingResult ? "photo" : null
    if (activeAnswerTab === "voice") return "voice"
    return null
  }

  /** The answer as it stands, for saving. Nothing is sent anywhere until Save is pressed. */
  async function collectAttempt() {
    const kind = attemptKind()
    if (!kind) return null
    const kept = forStorage(markingResult)
    const attempt = {
      submission_type: kind, text_response: "", stroke_data: {}, extra: {},
      marking_result: (testingSlug && markingResult?.cost ? { ...kept.result, cost: markingResult.cost } : kept.result) || {},
      marks_awarded: kept.awarded ?? null, marks_possible: kept.possible ?? null,
    }
    if (kind === "text") attempt.text_response = typedAnswer.trim()
    if (kind === "draw") {
      const exported = await handwritingRef.current?.exportAnswer()
      if (!strokeDataHasInk(exported?.stroke_data)) return null
      attempt.stroke_data = await exportStrokeDataForStorage(exported.stroke_data)
    }
    if (kind === "photo") attempt.extra = { images: markingResult?.images || [] }
    if (kind === "voice") {
      attempt.extra = { messages: voiceMessagesRef.current.map((m) => ({ role: m.role, text: m.shown || m.text || "" })) }
      const notes = await notepadRef.current?.exportAnswer?.()
      if (strokeDataHasInk(notes?.stroke_data)) attempt.stroke_data = await exportStrokeDataForStorage(notes.stroke_data)
    }
    if (kind === "mcq") attempt.extra = { choice: selectedMcqOption }
    return attempt
  }

  async function postJson(url, body) {
    const response = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    })
    const data = await parseJsonResponse(response)
    if (!response.ok) throw new Error(data.detail || `Could not save (HTTP ${response.status}).`)
    return data
  }

  async function saveAttempt(note) {
    if (!questionId) return
    setSaving(true)
    setSaveError("")
    try {
      const attempt = await collectAttempt()
      if (testingSlug) {
        if (!attempt) throw new Error("Answer the question first: the Test log keeps answers and their marking.")
        await postJson(`/api/org/subjects/${testingSlug}/tests/`, { question_id: questionId, ...attempt, note })
      } else if (attempt) {
        await postJson(`${QUESTIONS_API_URL}favourites/responses/`, { question_id: questionId, ...attempt, note })
      } else {
        await postJson(`${QUESTIONS_API_URL}favourites/`, { question_id: questionId, note })
      }
      setSaved(true)
      setSaveModalOpen(false)
    } catch (err) {
      setSaveError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function strokeDataHasInk(strokeData) {
    return (strokeData?.pages || []).some((page) =>
      (page?.strokes || []).some((stroke) => (stroke?.points || []).length > 0)
    )
  }

  function canvasHasInk() {
    const pages = handwritingRef.current?.getPages?.() || []
    return pages.some((page) =>
      (page?.strokes || []).some((stroke) => (stroke?.points || []).length > 0)
    )
  }

  return (
    <section className="border-t border-ax-line px-6 pb-16 pt-8 md:px-12">
      {isMcq && voiceAvailable && (
        <div className="mb-5">
          <button
            type="button"
            onClick={() => setMcqVoiceOpen((open) => !open)}
            aria-expanded={mcqVoiceOpen}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-ax-line px-3 text-[13.5px] text-ax-text-2 transition-colors hover:border-ax-line-strong hover:text-ax-text"
          >
            <Mic className="size-4" />
            {mcqVoiceOpen ? "Hide voice" : "Talk it through"}
          </button>
          {mcqVoiceOpen && (
            <div className="mt-3">
              {/* Voice: explain the choice out loud to the tutor. Not marked or saved. */}
              <VoiceTutor questionId={questionId} isVisible={mcqVoiceOpen} MathText={MarkdownMath} onFinishedChange={setVoiceFinished} />
            </div>
          )}
        </div>
      )}
      {isMcq ? (
        <div className="flex justify-end gap-3">
          {canMoveNext && (
            <button
              type="button"
              onClick={openSaveModal}
              className={cn(
                "inline-flex h-11 items-center justify-center gap-3 rounded-lg border border-ax-line-4/42 bg-transparent px-7 text-[12px] font-medium text-ax-peri-soft transition-colors hover:border-ax-peri/62 hover:bg-ax-peri/10 hover:text-ax-peri-3",
                saved && "border-ax-peri/62 bg-ax-peri/12 text-ax-peri-3"
              )}
            >
              <Bookmark
                className={cn(
                  "size-4",
                  saved && "fill-current"
                )}
              />
              {saved ? "Saved" : testingSlug ? "Save to Test log" : "Save"}
            </button>
          )}
          <button
            type="button"
            disabled={markingLoading || (submitted && !canMoveNext)}
            onClick={submitAnswer}
            className="inline-flex h-12 items-center justify-center gap-2.5 rounded-xl bg-ax-text px-6 text-[14.5px] font-medium text-ax-page transition-colors hover:bg-ax-text-max disabled:cursor-not-allowed disabled:opacity-50"
          >
            {markingLoading ? "Submitting…" : canMoveNext ? "Next question" : "Submit answer"}
            {markingLoading ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
          </button>
        </div>
      ) : (
      <>
      {markingDisabled && (
        <div className="mb-6 rounded-xl border border-ax-line bg-ax-surface px-5 py-4 text-[14px] leading-relaxed text-ax-text-2">
          <p className="font-medium text-ax-text">Marking unavailable</p>
          <p className="mt-1.5 text-ax-muted">
            AI marking is currently unavailable during beta. Submit to view the sample solution only — no answer is stored and no external marking is requested.
          </p>
        </div>
      )}

      <div className="mb-6 flex gap-9 border-b border-ax-line" role="tablist">
        {answerTabs.map((tab) => {
          const TabIcon = ANSWER_TAB_ICONS[tab]
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeAnswerTab === tab}
              onClick={() => setActiveTab(tab)}
              disabled={locked}
              className={cn(
                "-mb-px inline-flex h-12 items-center gap-2.5 border-b-2 text-[15px] capitalize transition-colors",
                activeAnswerTab === tab
                  ? "border-ax-peri text-ax-text"
                  : "border-transparent text-ax-muted hover:text-ax-text",
                locked && "pointer-events-none opacity-65"
              )}
            >
              <TabIcon className={cn("size-[17px]", activeAnswerTab === tab ? "text-ax-peri-soft" : "")} strokeWidth={1.6} />
              {tab}
            </button>
          )
        })}
      </div>

      <div className={activeAnswerTab === "type" ? "block" : "hidden"}>
        <div className="overflow-hidden rounded-2xl border border-ax-line bg-ax-surface transition-colors focus-within:border-ax-line-strong">
          <textarea
            value={typedAnswer}
            onChange={(event) => setTypedAnswer(event.target.value)}
            readOnly={locked}
            className="min-h-56 w-full resize-y bg-transparent px-6 py-5 text-[16px] leading-relaxed text-ax-text outline-none placeholder:text-ax-faint"
            placeholder="Begin your answer here…"
          />
          <div className="flex flex-col gap-3 border-t border-ax-line px-4 py-3 sm:flex-row sm:items-center">
            <button
              type="button"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-ax-line px-3 text-[13.5px] text-ax-text-2"
            >
              <Sigma className="size-3.5 text-ax-peri-soft" />
              Maths
            </button>
            <button
              type="button"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-ax-line px-3 text-[13.5px] text-ax-muted"
            >
              <Keyboard className="size-3.5" />
              Keyboard
            </button>
            <span className="ml-auto text-[13px] text-ax-muted">
              Press <kbd className="mx-1 rounded-md border border-ax-line px-1.5 py-0.5 font-mono text-[11.5px] text-ax-muted">Tab</kbd> to insert maths
            </span>
          </div>
        </div>
      </div>

      <div className={activeAnswerTab === "draw" ? "block" : "hidden"}>
        <HandwritingCanvas
          ref={handwritingRef}
          isVisible={activeAnswerTab === "draw"}
          lockedQuestionHeight={lockedQuestionHeight}
          onToggleQuestionLock={onToggleQuestionLock}
          questionId={questionId}
          questionLocked={questionLocked}
          readOnly={locked}
        />
      </div>

      {voiceAvailable && (
        <div className={activeAnswerTab === "voice" ? "grid gap-5" : "hidden"}>
          {/* Voice: explain the answer out loud to the tutor. Not marked or saved. */}
          <VoiceTutor
            questionId={questionId}
            isVisible={activeAnswerTab === "voice"}
            MathText={MarkdownMath}
            onFinishedChange={setVoiceFinished}
            onMessagesChange={(messages) => { voiceMessagesRef.current = messages }}
          />
          <HandwritingCanvas
            ref={notepadRef}
            variant="notepad"
            isVisible={activeAnswerTab === "voice"}
            lockedQuestionHeight={lockedQuestionHeight}
            onToggleQuestionLock={onToggleQuestionLock}
            questionId={questionId}
            questionLocked={questionLocked}
          />
        </div>
      )}

      <div className={activeAnswerTab === "photo" ? "block" : "hidden"}>
        <div>
          <div className="grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setScannerTask({ mode: "new" })}
              disabled={locked || pagesUsed >= MAX_ANSWER_PAGES}
              className="flex items-start gap-4 rounded-2xl border border-ax-line bg-ax-surface px-6 py-6 text-left transition-colors hover:border-ax-line-strong hover:bg-ax-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ScanLine className="mt-0.5 size-5 shrink-0 text-ax-peri-soft" strokeWidth={1.6} />
              <span>
                <span className="block text-[16px] text-ax-text">Scan with camera</span>
                <span className="mt-1 block text-[14px] leading-relaxed text-ax-muted">
                  Edges are found and straightened for you. Pages become one PDF.
                </span>
              </span>
            </button>
            <label
              className={cn(
                "flex items-start gap-4 rounded-2xl border border-ax-line bg-ax-surface px-6 py-6 text-left transition-colors hover:border-ax-line-strong hover:bg-ax-surface-2",
                locked || pagesUsed >= MAX_ANSWER_PAGES ? "pointer-events-none opacity-50" : "cursor-pointer"
              )}
            >
              <input
                type="file"
                multiple
                accept={UPLOAD_ACCEPT}
                className="sr-only"
                disabled={locked || pagesUsed >= MAX_ANSWER_PAGES}
                onChange={(event) => {
                  addUploads(event.target.files)
                  event.target.value = ""
                }}
              />
              <Upload className="mt-0.5 size-5 shrink-0 text-ax-peri-soft" strokeWidth={1.6} />
              <span>
                <span className="block text-[16px] text-ax-text">Upload files</span>
                <span className="mt-1 block text-[14px] leading-relaxed text-ax-muted">JPG, PNG, WEBP or PDF, up to 15 MB each.</span>
              </span>
            </label>
          </div>

          <p className="mt-3 text-[13px] text-ax-muted">
            {pagesUsed} of {MAX_ANSWER_PAGES} pages used
          </p>

          {scans.length > 0 && (
            <section className="mt-4">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <p className="text-[14px] font-medium text-ax-text">
                  Scanned pages <span className="ml-1 text-ax-muted">{scans.length}</span>
                </p>
                <p className="text-[12.5px] text-ax-muted">Sent in this order as one PDF</p>
              </div>
              <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {scans.map((page, index) => (
                  <li key={page.id} className="overflow-hidden rounded-xl border border-ax-line bg-ax-surface">
                    <button
                      type="button"
                      onClick={() => setPreviewIndex(index)}
                      className="relative block w-full bg-white"
                      style={{ aspectRatio: `${page.width} / ${page.height}` }}
                      aria-label={`View page ${index + 1}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={page.resultUrl} alt={`Scanned page ${index + 1}`} className="absolute inset-0 h-full w-full object-contain" />
                      <span className="absolute left-1.5 top-1.5 rounded-lg bg-black/75 px-1.5 py-0.5 text-[12px] font-semibold text-white">
                        {index + 1}
                      </span>
                    </button>
                    <div className="flex items-center justify-between gap-0.5 border-t border-ax-line p-1">
                      <ScanAction label="Move earlier" icon={ChevronLeft} disabled={locked || index === 0} onClick={() => moveScan(index, -1)} />
                      <ScanAction label="Move later" icon={ChevronRight} disabled={locked || index === scans.length - 1} onClick={() => moveScan(index, 1)} />
                      <ScanAction label="Adjust crop" icon={Crop} disabled={locked} onClick={() => setScannerTask({ mode: "edit", page })} />
                      <ScanAction label="Retake" icon={RotateCcw} disabled={locked} onClick={() => setScannerTask({ mode: "retake", page })} />
                      <ScanAction label="Remove page" icon={Trash2} disabled={locked} onClick={() => removeScan(page.id)} />
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {uploads.length > 0 && (
            <section className="mt-4">
              <p className="mb-2 text-[14px] font-medium text-ax-text">Uploaded files</p>
              <ul className="grid gap-2">
                {uploads.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border border-ax-line bg-ax-surface px-3 py-2 text-[13px] text-ax-text-2"
                  >
                    {item.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.previewUrl} alt="" className="size-10 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-ax-line-strong text-[11.5px] font-semibold text-ax-muted">
                        PDF
                      </span>
                    )}
                    <span className="min-w-0 flex-1 truncate">{item.file.name}</span>
                    <span className="shrink-0 text-ax-muted">{formatBytes(item.file.size)}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${item.file.name}`}
                      onClick={() => removeUpload(item.id)}
                      disabled={locked}
                      className="shrink-0 text-ax-faint transition-colors hover:text-ax-text disabled:pointer-events-none disabled:opacity-50"
                    >
                      <X className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {scannerTask && (
        <DocumentScanner
          key={`${scannerTask.mode}-${scannerTask.page?.id || "new"}`}
          task={scannerTask}
          maxPages={Math.max(1, MAX_ANSWER_PAGES - pagesUsed)}
          onComplete={handleScannerComplete}
          onClose={() => setScannerTask(null)}
        />
      )}
      {previewIndex !== null && scans[previewIndex] && (
        <ScanPreview
          pages={scans}
          index={previewIndex}
          onIndex={setPreviewIndex}
          onClose={() => setPreviewIndex(null)}
        />
      )}

      <div className="mt-6 flex flex-wrap justify-end gap-3">
        {canMoveNext && (
          <button
            type="button"
            onClick={openSaveModal}
            className={cn(
              "inline-flex h-12 items-center justify-center gap-2.5 rounded-xl border border-ax-line-strong px-5 text-[14.5px] text-ax-text transition-colors hover:border-ax-faint-2 hover:bg-ax-raised",
              saved && "border-ax-peri/50 text-ax-peri-4"
            )}
          >
            <Bookmark
              className={cn(
                "size-4",
                saved && "fill-current"
              )}
            />
            {saved ? "Saved" : testingSlug ? "Save to Test log" : "Save"}
          </button>
        )}
        {(activeAnswerTab !== "voice" || canMoveNext) && (
        <button
          type="button"
          disabled={markingLoading || (submitted && !canMoveNext)}
          onClick={submitAnswer}
          className="inline-flex h-12 items-center justify-center gap-2.5 rounded-xl bg-ax-text px-6 text-[14.5px] font-medium text-ax-page transition-colors hover:bg-ax-text-max disabled:cursor-not-allowed disabled:opacity-50"
        >
          {markingLoading ? "Marking…" : canMoveNext ? "Next question" : "Submit answer"}
          {markingLoading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ArrowRight className="size-4" />
          )}
        </button>
        )}
      </div>

      {problem?.tab === activeAnswerTab && <AnswerProblem message={problem.message} />}
      {markingLoading && <MarkingProgress />}
      {refusal?.tab === activeAnswerTab && !markingLoading && !markingResult && !markingError && (
        <>
          <NotMarked onForce={submittedTab === "type" ? null : () => sendAnswer({ force: true })} refusal={refusal.result} />
          <MarkingCost cost={refusal.result.cost} />
        </>
      )}
      {isMarkedAnswer(markingResult) && (
        <>
          <MarkedAnswer key={`${markingResult.response_id}-${markingResult.corrections_left}`} onReread={markingResult.response_id ? markAgainWith : null} question={question} result={markingResult} strokeData={submittedStrokes} />
          <MarkingCost cost={markingResult.cost} />
        </>
      )}
      {markingError && (
        <div className="mt-5 flex items-center gap-4 rounded-xl border border-ax-line bg-ax-surface px-5 py-4" role="alert">
          <p className="flex-1 text-[14px] text-ax-bad">{markingError}</p>
          {(!submitted || markingFailed) && (
            <button
              type="button"
              onClick={markingFailed ? retryMarking : submitAnswer}
              className="min-h-11 shrink-0 px-2 text-[13px] font-medium text-ax-peri-soft underline underline-offset-2"
            >
              Try again
            </button>
          )}
        </div>
      )}
      {(markingResult || betaSampleRevealed) && (
        <>
          <SampleAnswers markingResult={markingResult} question={question} />
          {!isMarkedAnswer(markingResult) && <MarkingCriteriaSummary question={question} />}
          {betaSampleRevealed && sampleAnswersForQuestion(question, markingResult).length === 0 && (
            <div className="mt-5 rounded-2xl border border-ax-line bg-ax-surface px-7 py-6 text-[14px] leading-relaxed text-ax-muted">
              <p className="text-[16.5px] text-ax-text font-semibold">Sample solution</p>
              <p className="mt-2">
                There is no sample solution on file for this question yet. Ask your coordinator to add one in the
                question editor.
              </p>
            </div>
          )}
        </>
      )}
      </>
      )}
      {saveModalOpen && (
        <SaveAttemptModal
          error={saveError}
          kind={saveKind}
          marks={markingResult?.marks_possible != null && markingResult?.marks_awarded != null ? `${markingResult.marks_awarded}/${markingResult.marks_possible} marks` : null}
          onClose={() => setSaveModalOpen(false)}
          onSave={saveAttempt}
          saving={saving}
          shared={Boolean(testingSlug)}
        />
      )}
    </section>
  )
}

function QuestionView({
  betaSampleRevealed,
  config,
  loading,
  markingDisabled,
  markingError,
  markingLoading,
  markingResult,
  onBack,
  onBetaReveal,
  onNextQuestion,
  onResult,
  onSelectMcqOption,
  onSubmitAnswer,
  practiceAttemptKey,
  question,
  selectedMcqOption,
  testingSlug = null,
  timer,
}) {
  const questionSectionRef = useRef(null)
  const [questionLocked, setQuestionLocked] = useState(false)
  const [lockedQuestionHeight, setLockedQuestionHeight] = useState(0)

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setQuestionLocked(false)
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [question?.id])

  useEffect(() => {
    let frameId = requestAnimationFrame(() => {
      const el = questionSectionRef.current
      setLockedQuestionHeight(
        questionLocked && el ? el.getBoundingClientRect().height : 0
      )
    })

    if (!questionLocked) {
      return () => cancelAnimationFrame(frameId)
    }

    const el = questionSectionRef.current
    if (!el) {
      return () => cancelAnimationFrame(frameId)
    }

    const measure = () => {
      cancelAnimationFrame(frameId)
      frameId = requestAnimationFrame(() => {
        setLockedQuestionHeight(el.getBoundingClientRect().height)
      })
    }

    const ro = new ResizeObserver(measure)
    ro.observe(el)

    return () => {
      cancelAnimationFrame(frameId)
      ro.disconnect()
    }
  }, [questionLocked])

  if (loading) {
    return (
      <main className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-ax-page text-ax-muted">
        <Loader2 className="size-6 animate-spin" />
      </main>
    )
  }

  if (!question) {
    return (
      <main className="flex min-h-[calc(100vh-64px)] flex-col items-center justify-center gap-6 bg-ax-page px-6 text-center">
        <p className="max-w-lg text-[24px] leading-tight text-ax-text-2">
          No question matches these choices yet.
        </p>
        <p className="max-w-md text-[15px] text-ax-muted">Looks like this course hasn&apos;t been set up for them. Take a filter off and try again.</p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-xl border border-ax-line-strong px-4 py-2.5 text-[14px] text-ax-text transition-colors hover:bg-ax-raised"
        >
          <ArrowLeft className="size-4" />
          Back to setup
        </button>
      </main>
    )
  }

  const isMcq = question.question_type === "mcq"
  const metadata = [
    config.year,
    config.course,
    ...config.topicNames,
    question.level ? levelLabel(question.level) : null,
    isMcq ? "MCQ" : config.type,
  ].filter(Boolean)
  const levelBadge = question.level ? levelLabel(question.level) : null
  const hasHint = (question.hints || []).some((hint) => hint.text) ||
    (question.parts || []).some((part) => (part.hints || []).some((hint) => hint.text))
  const displayQuestionText = question.question_text?.trim()
    ? (/^Q\)\./i.test(question.question_text.trim()) ? question.question_text : `Q). ${question.question_text}`)
    : ""

  return (
    <main className="min-h-[calc(100vh-64px)] bg-ax-page text-ax-text">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-ax-line px-6 py-4 md:px-12">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-[14px] text-ax-muted transition-colors hover:text-ax-text"
        >
          <ArrowLeft className="size-4" />
          Setup
        </button>
        <span className="hidden h-4 w-px bg-ax-line sm:block" />
        <p className="min-w-0 flex-1 truncate text-[14px] text-ax-muted">
          {metadata.map((item, index) => (
            <span key={item}>
              {index > 0 && <span className="px-2 text-ax-line-strong">·</span>}
              <span className={cn((config.topicNames.includes(item) || item === levelBadge) && "text-ax-text-2")}>{item}</span>
            </span>
          ))}
        </p>
        <span className="flex shrink-0 items-center gap-4 text-[14px] text-ax-text-2">
          <span>{question.marks || 0} {Number(question.marks) === 1 ? "mark" : "marks"}</span>
          <span className="inline-flex items-center gap-2 font-mono text-[13px]">
            <span className="size-1.5 animate-pulse rounded-full" style={{ backgroundColor: AMBER }} />
            {formatTimer(timer)}
          </span>
        </span>
      </div>

      <section
        ref={questionSectionRef}
        className={cn(
          "px-6 py-14 md:px-12",
          questionLocked && [
            "sticky top-[64px] z-30 max-h-[45vh] overflow-y-auto",
            "border-y border-ax-peri/20 bg-ax-page shadow-[0_8px_32px_color-mix(in_srgb,var(--ax-shadow)_40%,transparent)] backdrop-blur-sm",
          ]
        )}
      >
        <article className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_220px]">
          <div className="min-w-0">
            <div className="flex items-start gap-4">
              <div className="min-w-0 flex-1">
                <PlacedText
                  renderText={(text) => <MarkdownMath className="text-[17px] leading-[1.7] text-ax-text md:text-[18px]">{text}</MarkdownMath>}
                  renderVisual={(visual) => <DiagramSvg svg={visual.svg} />}
                  text={displayQuestionText}
                  visuals={question.tikz_visuals}
                />
              </div>
              {hasHint && (
                <span className="mt-2 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-ax-line px-2.5 py-1 font-sans text-[12px] text-ax-muted">
                  <Lightbulb className="size-3.5" />
                  Hint
                </span>
              )}
            </div>
            {(question.attachments || []).map((attachment) => (
              <Attachment key={attachment.id || attachment.name} attachment={attachment} />
            ))}

            <DiagramSvg svg={question.diagram_svg} />
            {unplacedVisuals(question.tikz_visuals, question.question_text).map((visual, index) => (
              <DiagramSvg svg={visual.svg} key={visual.id || index} />
            ))}

            {isMcq && optionColumns(question).length > 0 && (
              <div className="mt-10 grid gap-3">
                <McqTable
                  columns={optionColumns(question)}
                  disabled={Boolean(markingResult)}
                  letterOf={(option, index) => option.display_letter || String.fromCharCode(65 + index)}
                  options={question.mcq_options || []}
                  tone={(option) => {
                    const letter = option.answer_letter || option.letter
                    if (!markingResult) return selectedMcqOption === letter ? "selected" : ""
                    if (markingResult.correct_option === letter) return "correct"
                    return markingResult.selected_option === letter && !markingResult.correct ? "wrong" : "muted"
                  }}
                  onSelect={(option) => onSelectMcqOption(option.answer_letter || option.letter)}
                />
                <div className="empty:hidden"><McqResultCard options={question.mcq_options} result={markingResult} /></div>
                {markingError && (
                  <p className="rounded-xl border border-ax-line bg-ax-surface px-4 py-3 font-sans text-[14px] text-ax-bad">
                    {markingError}
                  </p>
                )}
              </div>
            )}

            {isMcq && !optionColumns(question).length && (
              <div className={cn("mt-10 grid gap-3", optionsGridClass(question.mcq_options))}>
                {(question.mcq_options || []).map((option, index) => {
                  const answerLetter = option.answer_letter || option.letter || String.fromCharCode(65 + index)
                  const displayLetter = option.display_letter || String.fromCharCode(65 + index)
                  const selected = selectedMcqOption === answerLetter
                  const submitted = Boolean(markingResult)
                  const correct = submitted && markingResult.correct_option === answerLetter
                  const incorrectSelection = submitted && markingResult.selected_option === answerLetter && !markingResult.correct
                  return (
                    <button
                      className={cn(
                        "flex min-w-0 items-center gap-4 rounded-xl border px-5 py-5 text-left font-sans transition-colors",
                        selected && !submitted && "border-ax-peri/60 bg-ax-peri/[0.08]",
                        !selected && !submitted && "border-ax-line bg-ax-surface hover:border-ax-line-strong",
                        correct && "border-ax-good/45 bg-ax-good/[0.08]",
                        incorrectSelection && "border-ax-bad/40 bg-ax-bad/[0.07]",
                        submitted && !correct && !incorrectSelection && "border-ax-line bg-ax-surface opacity-70"
                      )}
                      disabled={submitted}
                      key={`${option.id || answerLetter}-${displayLetter}`}
                      type="button"
                      onClick={() => onSelectMcqOption(answerLetter)}
                    >
                      <span
                        className={cn(
                          "inline-flex size-8 shrink-0 items-center justify-center rounded-full border text-[14px] font-semibold",
                          correct
                            ? "border-ax-good/70 text-ax-good"
                            : selected
                              ? "border-ax-peri bg-ax-peri text-ax-page"
                              : "border-ax-line-strong text-ax-muted",
                          incorrectSelection && "border-ax-bad/60 bg-transparent text-ax-bad"
                        )}
                      >
                        {displayLetter}
                      </span>
                      <div className="min-w-0 flex-1">
                        {option.text && (
                          <MarkdownMath className="text-[15px] leading-relaxed text-ax-text-c md:text-[16px]">
                            {option.text}
                          </MarkdownMath>
                        )}
                        <McqOptionDiagrams option={option} />
                      </div>
                    </button>
                  )
                })}
                <div className="col-span-full empty:hidden"><McqResultCard options={question.mcq_options} result={markingResult} /></div>
                {markingError && (
                  <p className="col-span-full rounded-xl border border-ax-line bg-ax-surface px-4 py-3 font-sans text-[14px] text-ax-bad">
                    {markingError}
                  </p>
                )}
              </div>
            )}

            {!isMcq && (
            <div className="mt-10 grid gap-7">
              {(question.parts || []).map((part, index) => (
                <section
                  key={part.label || index}
                  className="grid gap-4 md:grid-cols-[minmax(34px,auto)_1fr]"
                >
                  <span className="text-[16px] text-ax-muted">
                    {partLabel(part.label, index)}
                  </span>
                  <div>
                    <PartLead part={part} />
                    <PlacedText
                      renderText={(text) => <MarkdownMath className="text-[16px] leading-[1.7] md:text-[17px]">{text}</MarkdownMath>}
                      renderVisual={(visual) => <DiagramSvg svg={visual.svg} />}
                      text={part.text}
                      visuals={part.tikz_visuals}
                    />
                    <p className="mt-2 font-sans text-[12.5px] text-ax-muted">{part.marks || 1} {Number(part.marks || 1) === 1 ? "mark" : "marks"}</p>
                    {(part.attachments || []).map((attachment) => (
                      <Attachment key={attachment.id || attachment.name} attachment={attachment} />
                    ))}
                    {partVisuals(part).own.map((visual, visualIndex) => (
                      <DiagramSvg svg={visual.svg} key={visual.id || visualIndex} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
            )}
          </div>
          {question.import_source && (
            <p className="pt-1 text-right text-[14px] text-ax-muted">
              {question.import_source}
            </p>
          )}
        </article>
      </section>

      <AnswerArea
        key={`${question.id}-${practiceAttemptKey}`}
        testingSlug={testingSlug}
        betaSampleRevealed={betaSampleRevealed}
        markingDisabled={markingDisabled}
        markingError={markingError}
        markingLoading={markingLoading}
        markingResult={markingResult}
        lockedQuestionHeight={lockedQuestionHeight}
        onBetaReveal={onBetaReveal}
        onNextQuestion={onNextQuestion}
        onResult={onResult}
        onToggleQuestionLock={() => setQuestionLocked((value) => !value)}
        onSubmit={onSubmitAnswer}
        question={question}
        questionId={question.id}
        questionLocked={questionLocked}
        selectedMcqOption={selectedMcqOption}
      />
    </main>
  )
}

// Also used inside a class (/classes/[id]/practice), which passes the class's subject as `slug`.
export default function DailyPracticePage({ slug: slugFromClass, testing = false } = {}) {
  const params = useParams()
  const slug = typeof slugFromClass === "string" ? slugFromClass : params.slug
  const auth = useAuth()
  const [mode, setMode] = useState("home")
  const [config, setConfig] = useState(null)
  const [question, setQuestion] = useState(null)
  const [questionLoading, setQuestionLoading] = useState(false)
  const [arrivalSource, setArrivalSource] = useState("home")
  const [timer, setTimer] = useState(0)
  const [markingLoading, setMarkingLoading] = useState(false)
  const [markingResult, setMarkingResult] = useState(null)
  const [markingError, setMarkingError] = useState("")
  const [betaSampleRevealed, setBetaSampleRevealed] = useState(false)
  const [selectedMcqOption, setSelectedMcqOption] = useState("")
  const [practiceAttemptKey, setPracticeAttemptKey] = useState(0)

  const membership = auth.subjectMemberships?.find(
    (item) => item.subject.slug === slug
  )
  const subject = membership?.subject
  const subjectId = subject?.id

  const markingDisabled = auth.markingSystemEnabled === false

  const tagsKey = subjectId ? `${TAGS_API_URL}?subject_id=${subjectId}` : null
  const { data: tags = [], isLoading: tagsLoading } = useSWR(
    tagsKey,
    fetcher
  )
  const buckets = useMemo(() => splitTags(tags), [tags])

  const publishedQuestionsUrl = useMemo(() => {
    if (!subjectId) return null
    const p = new URLSearchParams({
      subject_id: String(subjectId),
      moderation_status: "published",
      limit: "800",
      offset: "0",
      expand: "full",
    })
    if (config) {
      const ids = configTagIds(config, buckets)
      if (ids.length) p.set("all_tag_ids", ids.join(","))
      if (config.type) p.set("question_type", config.type.toLowerCase())
      if (config.level) p.set("level", levelValue(config.level))
    }
    return `${QUESTIONS_API_URL}?${p.toString()}`
  }, [subjectId, config, buckets])

  const { data: questionsPayload, isLoading: questionsLoading } = useSWR(publishedQuestionsUrl, fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 120_000,
  })

  const questions = useMemo(
    () => unwrapQuestions(questionsPayload),
    [questionsPayload]
  )
  const matches = useMemo(
    () => (config ? questions.filter((item) => questionMatchesConfig(item, config, buckets)) : []),
    [buckets, config, questions]
  )
  const dataLoading = Boolean(tagsLoading || questionsLoading || (subjectId && (!tagsKey || !publishedQuestionsUrl)))

  useEffect(() => {
    if (!subjectId || !tagsKey || !publishedQuestionsUrl) return
    preload(tagsKey, fetcher)
    preload(publishedQuestionsUrl, fetcher)
  }, [publishedQuestionsUrl, subjectId, tagsKey])

  useEffect(() => {
    if (!subject) return
    const fallback = defaultConfig(subject)
    const timeout = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(storageKey(slug))
        const parsed = saved ? JSON.parse(saved) : {}
        const migrated = {
          ...parsed,
          level: parsed.level || parsed.difficulty || "",
        }
        delete migrated.difficulty
        setConfig(saved ? { ...fallback, ...migrated, course: subject.name, year: fallback.year } : fallback)
      } catch {
        setConfig(fallback)
      }
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [slug, subject])

  useEffect(() => {
    if (!config || !slug) return
    window.localStorage.setItem(storageKey(slug), JSON.stringify(config))
  }, [config, slug])

  useEffect(() => {
    if (mode !== "question") return
    const interval = window.setInterval(() => setTimer((value) => value + 1), 1000)
    return () => window.clearInterval(interval)
  }, [mode])

  const loadQuestion = useCallback(async () => {
    if (!config) return
    if (questionsLoading || tagsLoading) return
    setQuestionLoading(true)
    setTimer(0)
    try {
      const matchingQuestion = randomItem(
        questions.filter((item) => questionMatchesConfig(item, config, buckets))
      )
      if (!matchingQuestion) {
        setQuestion(null)
        setPracticeAttemptKey((value) => value + 1)
        return
      }
      const nextQuestion = { ...matchingQuestion }
      if (nextQuestion.question_type === "mcq") {
        nextQuestion.mcq_options = optionsForPracticeDisplay(
          nextQuestion.mcq_options || [],
          Boolean(nextQuestion.shuffle_options)
        )
      }
      setQuestion(nextQuestion)
      setPracticeAttemptKey((value) => value + 1)
      setMarkingResult(null)
      setMarkingError("")
      setBetaSampleRevealed(false)
      setSelectedMcqOption("")
    } finally {
      setQuestionLoading(false)
    }
  }, [buckets, config, questions, questionsLoading, tagsLoading])

  async function generate(source) {
    setArrivalSource(source)
    setMode("question")
    if (questionsLoading || tagsLoading) {
      setQuestionLoading(true)
      return
    }
    await loadQuestion()
  }

  useEffect(() => {
    if (mode !== "question" || !questionLoading) return
    if (questionsLoading || tagsLoading) return
    const timeout = window.setTimeout(() => {
      loadQuestion()
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [loadQuestion, mode, questionLoading, questionsLoading, tagsLoading])

  function backFromQuestion() {
    setMode("home")
  }

  function revealBetaSample() {
    setBetaSampleRevealed(true)
    setMarkingResult(null)
    setMarkingError("")
  }

  async function submitAnswer(payload) {
    if (!question?.id) return
    if (question.question_type === "mcq") {
      if (!selectedMcqOption) {
        setMarkingError("Choose one answer option before submitting.")
        return
      }
      setMarkingLoading(true)
      setMarkingError("")
      setMarkingResult(null)
      try {
        const response = await fetch(`${QUESTIONS_API_URL}${question.id}/mcq/submit/`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ selected_option: selectedMcqOption }),
        })
        const data = await parseJsonResponse(response)
        if (!response.ok) {
          throw new Error(data.detail || `Could not submit this answer (HTTP ${response.status}).`)
        }
        setMarkingResult(data)
      } catch (error) {
        setMarkingError(error.message || "Could not submit this answer.")
      } finally {
        setMarkingLoading(false)
      }
      return
    }
    if (markingDisabled) {
      return
    }
    setMarkingLoading(true)
    setMarkingError("")
    setMarkingResult(null)
    try {
      const response = await fetch(`${QUESTIONS_API_URL}marking/${question.id}/${payload.kind}`, {
        method: "POST",
        credentials: "include",
        headers: {
          ...(payload.isForm ? {} : { "Content-Type": "application/json" }),       // the browser writes the header for files
          Accept: "application/json",
        },
        body: payload.body,
      })
      const data = await parseJsonResponse(response)
      if (isRefusal(data)) return data
      if (!response.ok) {
        const hint =
          response.status === 502 || response.status === 504
            ? "Marking timed out - the question may be complex. Try submitting again."
            : data.detail ||
              data.message ||
              (typeof data.error === "string" ? data.error : null)
        throw new Error(
          hint || `Could not mark this response (HTTP ${response.status}).`
        )
      }
      setMarkingResult(data)
      return data
    } catch (error) {
      setMarkingError(error.message || "Could not mark this response.")
    } finally {
      setMarkingLoading(false)
    }
  }

  if (!config) {
    return (
      <main className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-ax-page text-ax-muted">
        <Loader2 className="size-8 animate-spin" />
      </main>
    )
  }

  return (
    <>
      {mode === "home" && (
        <PracticeHome
          buckets={buckets}
          config={config}
          dataLoading={dataLoading}
          matches={matches}
          onChange={setConfig}
          onGenerate={generate}
          subject={subject}
          testing={testing}
          userName={auth.username}
        />
      )}

      {mode === "question" && (
        <QuestionView
          betaSampleRevealed={betaSampleRevealed}
          config={config}
          loading={questionLoading}
          markingDisabled={markingDisabled}
          markingError={markingError}
          markingLoading={markingLoading}
          markingResult={markingResult}
          onBack={backFromQuestion}
          onBetaReveal={revealBetaSample}
          onNextQuestion={loadQuestion}
          onResult={setMarkingResult}
          onSelectMcqOption={(letter) => {
            setSelectedMcqOption(letter)
            setMarkingError("")
          }}
          onSubmitAnswer={submitAnswer}
          practiceAttemptKey={practiceAttemptKey}
          question={question}
          selectedMcqOption={selectedMcqOption}
          testingSlug={testing ? slug : null}
          timer={timer}
        />
      )}

    </>
  )
}
