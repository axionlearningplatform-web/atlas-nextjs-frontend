"use client"

import { useParams, useRouter } from "next/navigation"
import useSWR from "swr"
import { ArrowLeft, Loader2 } from "lucide-react"
import ReactMarkdown from "react-markdown"
import remarkMath from "remark-math"
import rehypeKatex from "rehype-katex"

import SavedAnswer from "@/components/favourites/SavedAnswer"
import fetcher from "@/lib/fetcher"
import { isMarkedAnswer } from "@/lib/markedAnswer"
import { optionColumns, optionsGridClass, partLabel, partVisuals, protectMathDollars, unplacedVisuals } from "@/lib/questionText"
import { MarkdownMath } from "@/components/MarkdownMath"
import { McqOptionDiagrams } from "@/components/McqOptionDiagrams"
import { McqTable, PlacedText } from "@/components/QuestionContent"
import { cn } from "@/lib/utils"
import {
  Attachment,
  DiagramSvg,
  PartLead,
  MarkingCriteriaSummary,
  SampleAnswers,
} from "../../../../../practice/page"

const QUESTIONS_API_URL = "/api/questions/"

function titleCase(value = "") {
  return value
    .replaceAll("-", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function attemptedDate(value) {
  if (!value) return "Attempted"
  return `Attempted ${new Date(value).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`
}

function responseIsMarked(response) {
  return response?.marks_awarded !== null && response?.marks_awarded !== undefined
}

function TagWithLatex({ name, className }) {
  const prepared = String(name || "").replace(/\$([^$]+)\$/g, (_, expr) => `\\(${expr}\\)`)

  return (
    <span className={cn("inline", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          p: ({ children }) => <span>{children}</span>,
        }}
      >
        {protectMathDollars(prepared)}
      </ReactMarkdown>
    </span>
  )
}

function prepareMistakeLatex(value) {
  const raw = String(value || "").trim()
  if (!raw) return ""
  if (raw.includes("$") || raw.startsWith("\\(") || raw.startsWith("\\[") || raw.startsWith("\\begin")) {
    return raw
  }
  if (!looksLikeMathExcerpt(raw)) return raw
  return `\\(${raw}\\)`
}

function looksLikeMathExcerpt(value) {
  const raw = String(value || "")
  return /\$|\\|[=^_√∫Σπ]|(?:\b(?:sin|cos|tan|cis|log|ln)\b)|(?:\d+\s*[+\-*/]\s*\d+)/i.test(raw)
}

function normaliseSillyMistake(item, index) {
  const correctLatex = prepareMistakeLatex(item?.correct_latex || item?.correctLatex || item?.correct || item?.c)
  if (item?.title) {
    return {
      number: index + 1,
      label: item.title,
      description: item.detail || "",
      latex: prepareMistakeLatex(item.latex),
      latexIsMath: looksLikeMathExcerpt(item.latex),
      correctLatex,
      correctLatexIsMath: looksLikeMathExcerpt(correctLatex),
      score: null,
      maxScore: null,
    }
  }
  return {
    number: index + 1,
    label: item?.label || item?.tag || "",
    description: item?.description || item?.reason || "",
    latex: prepareMistakeLatex(item?.latex),
    latexIsMath: looksLikeMathExcerpt(item?.latex),
    correctLatex,
    correctLatexIsMath: looksLikeMathExcerpt(correctLatex),
    score: item?.score ?? null,
    maxScore: item?.maxScore ?? item?.max_score ?? null,
  }
}

function normaliseKnowledgeGap(item) {
  const correctLatex = prepareMistakeLatex(item?.correct_latex || item?.correctLatex || item?.correct || item?.c)
  if (item?.title) {
    return {
      label: item.title,
      description: item.detail || "",
      latex: prepareMistakeLatex(item.latex),
      latexIsMath: looksLikeMathExcerpt(item.latex),
      correctLatex,
      correctLatexIsMath: looksLikeMathExcerpt(correctLatex),
      score: null,
      maxScore: null,
    }
  }
  return {
    label: item?.label || item?.tag || "",
    description: item?.description || item?.hint || item?.reason || "",
    latex: prepareMistakeLatex(item?.latex),
    latexIsMath: looksLikeMathExcerpt(item?.latex),
    correctLatex,
    correctLatexIsMath: looksLikeMathExcerpt(correctLatex),
    score: item?.score ?? null,
    maxScore: item?.maxScore ?? item?.max_score ?? null,
  }
}

function MarkingResultDetails({ result }) {
  if (!result || result.marks_awarded === undefined || result.marks_awarded === null) return null
  return (
    <section className="mt-6 rounded-2xl border border-ax-line bg-ax-surface p-5">
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3 text-[13px] text-ax-text-2">
          <span className="text-[18px] text-ax-text font-semibold">
            {result.marks_awarded}/{result.marks_possible}
          </span>
          <span className="text-ax-muted">marks</span>
        </div>
        {(result.feedback || result.next_step_advice) && (
          <div className="rounded-lg border border-ax-line bg-ax-sidebar px-4 py-3">
            {result.feedback && (
              <MarkdownMath className="text-[13px] leading-relaxed text-ax-text-2 [&_.katex]:text-ax-text [&_p]:my-0">
                {result.feedback}
              </MarkdownMath>
            )}
            {result.next_step_advice && (
              <MarkdownMath className="mt-2 text-[13px] leading-relaxed text-ax-peri-soft [&_.katex]:text-ax-text-b [&_p]:my-0">
                {result.next_step_advice}
              </MarkdownMath>
            )}
          </div>
        )}
        {(result.parts || []).map((part) => {
          const sillyMistakes = (part.silly_mistakes || []).map(normaliseSillyMistake)
          const knowledgeGaps = (part.knowledge_gaps || []).map(normaliseKnowledgeGap)
          const hasSilly = sillyMistakes.length > 0
          const hasGaps = knowledgeGaps.length > 0
          const criteriaFeedback = String(part.criteria_feedback || "").trim()
          const successFeedback = String(part.success_feedback || "").trim()
          const showPartHeader = (result.parts || []).length > 1 || part.label !== "question"
          if (!successFeedback && !criteriaFeedback && !hasSilly && !hasGaps && !part.matched_solution && !part.matched_concept) return null
          return (
            <div
              key={part.label}
              className={showPartHeader ? "grid gap-3 rounded-lg border border-ax-line bg-ax-sidebar p-3" : "grid gap-3"}
            >
              {showPartHeader && (
                <div className="flex items-center justify-between gap-3 border-b border-ax-line pb-2">
                  <p className="text-[12px] font-medium text-ax-muted">
                    Part {partLabel(part.label)}
                  </p>
                  <p className="text-[12px] text-ax-peri-soft">
                    {part.marks_awarded}/{part.marks_possible}
                  </p>
                </div>
              )}
              {part.matched_solution && (
                <p className="text-[12.5px] font-medium text-ax-peri">
                  Marked via: {part.matched_solution}
                </p>
              )}
              {part.matched_concept && (
                <p className="text-[12.5px] font-medium text-ax-peri">
                  Concept: {part.matched_concept}
                </p>
              )}
              {successFeedback && (
                <p className="rounded-lg border border-ax-line bg-ax-sidebar px-3 py-2 text-[13px] leading-relaxed text-ax-text-2">
                  {successFeedback}
                </p>
              )}

              {criteriaFeedback ? (
                <p className="text-[13px] leading-relaxed text-ax-muted-2">{criteriaFeedback}</p>
              ) : hasSilly && (
                <div className="rounded-lg border border-ax-peri/20 bg-ax-peri/[0.06]">
                  <p className="border-b border-ax-peri/15 px-3 py-2 text-[12px] font-medium text-ax-peri">
                    Silly mistakes
                  </p>
                  <ul className="grid divide-y divide-ax-line">
                    {sillyMistakes.map((item) => (
                      <li key={`${item.label}-${item.number}`} className="flex items-start gap-3 px-3 py-2.5">
                        <span
                          className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-lg text-[11.5px] font-bold"
                          style={{ backgroundColor: "color-mix(in srgb, var(--ax-peri) 85%, transparent)", color: "var(--ax-well)" }}
                        >
                          {item.number}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-[12px]">
                            {item.score !== null ? (
                              <TagWithLatex name={item.label} className="font-semibold text-ax-peri-soft" />
                            ) : (
                              <span className="font-semibold text-ax-peri-soft">{item.label}</span>
                            )}
                            {item.score !== null && (
                              <span className="text-ax-dim-2">{item.score}/{item.maxScore}</span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[12px] leading-relaxed text-ax-muted-2">
                            {item.description}
                          </p>
                          {item.latex && (
                            item.latexIsMath ? (
                              <MarkdownMath className="mt-2 rounded-lg border border-ax-peri/15 bg-ax-sidebar/70 px-2.5 py-2 text-[13px] leading-relaxed text-ax-text-d [&_.katex]:text-ax-text-b [&_p]:my-0">
                                {item.latex}
                              </MarkdownMath>
                            ) : (
                              <p className="mt-2 rounded-lg border border-ax-peri/15 bg-ax-sidebar/70 px-2.5 py-2 text-[13px] italic leading-relaxed text-ax-text-d">
                                {item.latex}
                              </p>
                            )
                          )}
                          {item.correctLatex && (
                            <div className="mt-1.5 rounded-lg border border-ax-good/15 bg-ax-good/5 px-2.5 py-1.5">
                              <p className="mb-1 text-[12px] font-medium text-ax-good/70">
                                Should be
                              </p>
                              {item.correctLatexIsMath ? (
                                <MarkdownMath className="text-[13px] leading-relaxed text-ax-good-soft [&_.katex]:text-ax-good-soft [&_p]:my-0">
                                  {item.correctLatex}
                                </MarkdownMath>
                              ) : (
                                <p className="text-[13px] leading-relaxed text-ax-good-soft">
                                  {item.correctLatex}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!criteriaFeedback && hasGaps && (
                <div className="rounded-lg border border-ax-bad-deep/20 bg-ax-bad-deep/[0.06]">
                  <p className="border-b border-ax-bad-deep/15 px-3 py-2 text-[12px] font-medium text-ax-bad-2">
                    Knowledge gaps
                  </p>
                  <ul className="grid divide-y divide-ax-line">
                    {knowledgeGaps.map((item) => (
                      <li key={item.label} className="px-3 py-2.5">
                        <div className="flex items-center gap-2 text-[12px]">
                          <span className="size-1.5 shrink-0 rounded-full bg-ax-bad-deep/70" />
                          {item.score !== null ? (
                            <TagWithLatex name={item.label} className="font-semibold text-ax-bad-2" />
                          ) : (
                            <span className="font-semibold text-ax-bad-2">{item.label}</span>
                          )}
                          {item.score !== null && (
                            <span className="text-ax-bad-dim">{item.score}/{item.maxScore}</span>
                          )}
                        </div>
                        {item.description && (
                          <p className="mt-1 pl-4 text-[12px] leading-relaxed text-ax-bad-dim">
                            {item.description}
                          </p>
                        )}
                        {item.latex && (
                          item.latexIsMath ? (
                            <MarkdownMath className="mt-2 rounded-lg border border-ax-bad-deep/15 bg-ax-sidebar/70 px-2.5 py-2 text-[13px] leading-relaxed text-ax-bad-soft [&_.katex]:text-ax-bad-soft [&_p]:my-0">
                              {item.latex}
                            </MarkdownMath>
                          ) : (
                            <p className="mt-2 rounded-lg border border-ax-bad-deep/15 bg-ax-sidebar/70 px-2.5 py-2 text-[13px] italic leading-relaxed text-ax-bad-soft">
                              {item.latex}
                            </p>
                          )
                        )}
                        {item.correctLatex && (
                          <div className="mt-1.5 rounded-lg border border-ax-good/15 bg-ax-good/5 px-2.5 py-1.5">
                            <p className="mb-1 text-[12px] font-medium text-ax-good/70">
                              Should be
                            </p>
                            {item.correctLatexIsMath ? (
                              <MarkdownMath className="text-[13px] leading-relaxed text-ax-good-soft [&_.katex]:text-ax-good-soft [&_p]:my-0">
                                {item.correctLatex}
                              </MarkdownMath>
                            ) : (
                              <p className="text-[13px] leading-relaxed text-ax-good-soft">
                                {item.correctLatex}
                              </p>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function QuestionDisplay({ question, response }) {
  const isMcq = question.question_type === "mcq"
  const result = response?.marking_result || {}
  const correctOption = result.correct_option
  const selectedOption = result.selected_option
  const displayQuestionText = question.question_text?.trim()
    ? (/^Q\)\./i.test(question.question_text.trim()) ? question.question_text : `Q). ${question.question_text}`)
    : ""

  return (
    <section className="px-6 py-16 md:px-12">
      <article className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div className="min-w-0">
          <PlacedText
            renderText={(text) => <MarkdownMath className="text-[16px] leading-[1.75] md:text-[17px]">{text}</MarkdownMath>}
            renderVisual={(visual) => <DiagramSvg svg={visual.svg} />}
            text={displayQuestionText}
            visuals={question.tikz_visuals}
          />
          {(question.attachments || []).map((attachment) => (
            <Attachment key={attachment.id || attachment.name} attachment={attachment} />
          ))}
          <DiagramSvg svg={question.diagram_svg} />
          {unplacedVisuals(question.tikz_visuals, question.question_text).map((visual, index) => (
            <DiagramSvg svg={visual.svg} key={visual.id || index} />
          ))}
          {isMcq && optionColumns(question).length > 0 && (
            <McqTable
              className="mt-10"
              columns={optionColumns(question)}
              letterOf={(option, index) => option.letter || String.fromCharCode(65 + index)}
              options={question.mcq_options || []}
              tone={(option) => {

                const letter = option.letter || option.answer_letter

                if (correctOption && String(correctOption) === String(letter)) return "correct"

                return selectedOption && String(selectedOption) === String(letter) ? "wrong" : ""

              }}
            />
          )}
          {isMcq && !optionColumns(question).length && (
            <div className={cn("mt-10 grid gap-3", optionsGridClass(question.mcq_options))}>
              {(question.mcq_options || []).map((option, index) => {
                const letter = option.letter || option.answer_letter || String.fromCharCode(65 + index)
                const isCorrect = correctOption && String(correctOption) === String(letter)
                const isSelected = selectedOption && String(selectedOption) === String(letter)
                return (
                  <div
                    className={cn(
                      "flex min-w-0 items-center gap-4 rounded-[6px] border bg-ax-surface-2 px-5 py-5 text-left",
                      isCorrect ? "border-ax-good-deep/45 bg-ax-good-well" : "border-ax-line",
                      isSelected && !isCorrect && "border-ax-bad-deep/45 bg-ax-surface-2"
                    )}
                    key={`${option.id || letter}-${index}`}
                  >
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-ax-line-strong text-sm font-semibold text-ax-faint">
                      {letter}
                    </span>
                    <div className="min-w-0 flex-1">
                      {option.text && (
                        <MarkdownMath className="text-[15px] leading-relaxed text-ax-text-c md:text-[16px]">
                          {option.text}
                        </MarkdownMath>
                      )}
                      <McqOptionDiagrams option={option} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          {!isMcq && (
            <div className="mt-10 grid gap-7">
              {(question.parts || []).map((part, index) => (
                <section key={part.label || index} className="grid gap-4 md:grid-cols-[minmax(34px,auto)_1fr]">
                  <span className="text-[15.5px] text-ax-muted">
                    {partLabel(part.label, index)}
                  </span>
                  <div>
                    <PartLead part={part} />
                    <PlacedText
                      renderText={(text) => <MarkdownMath className="text-[16px] leading-[1.7] md:text-[16px]">{text}</MarkdownMath>}
                      renderVisual={(visual) => <DiagramSvg svg={visual.svg} />}
                      text={part.text}
                      visuals={part.tikz_visuals}
                    />
                    <p className="mt-2 text-[12px] text-ax-muted">{part.marks || 1} marks</p>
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
          <p className="pt-1 text-right text-[15px] text-ax-muted">
            {question.import_source}
          </p>
        )}
      </article>
    </section>
  )
}

export default function FavouriteResponsePage() {
  const params = useParams()
  const router = useRouter()
  const questionId = params?.questionId
  const responseId = params?.responseId
  const backHref = `/subjects/${params.slug}/progress/favourites`
  const { data: question, isLoading: questionLoading } = useSWR(
    questionId ? `${QUESTIONS_API_URL}${questionId}/` : null,
    fetcher
  )
  const { data: response, isLoading: responseLoading } = useSWR(
    responseId ? `${QUESTIONS_API_URL}favourites/responses/${responseId}/` : null,
    fetcher
  )

  if (questionLoading || responseLoading) {
    return (
      <main className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-ax-page text-ax-muted">
        <Loader2 className="size-8 animate-spin" />
      </main>
    )
  }

  if (!question || !response) {
    return (
      <main className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-ax-page px-6">
        <p className="text-center text-2xl text-ax-muted">
          This saved response could not be loaded.
        </p>
      </main>
    )
  }

  const metadata = [
    question.subject,
    question.level ? titleCase(question.level) : null,
    question.question_type === "mcq" ? "MCQ" : "SAQ",
  ].filter(Boolean)

  return (
    <main className="min-h-[calc(100vh-64px)] bg-ax-page text-ax-text">
      <div className="border-b border-ax-line px-6 py-5 md:px-12">
        <button
          type="button"
          onClick={() => router.push(backHref)}
          className="mb-6 inline-flex items-center gap-2 text-[14px] text-ax-muted transition-colors hover:text-ax-text"
        >
          <ArrowLeft className="size-[17px]" />
          Back
        </button>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-wrap gap-2">
            {metadata.map((item) => (
              <span
                key={item}
                className="rounded-full border border-ax-line px-3 py-1 text-[13px] text-ax-text-2"
              >
                {item}
              </span>
            ))}
          </div>
          <div className="mr-8 flex flex-col items-end gap-2 text-[13px] text-ax-muted-2 lg:mr-20">
            <span>{question.marks || 0} marks</span>
            <span
              className={cn(
                "rounded-full border px-2.5 py-1 text-[12px] font-medium",
                responseIsMarked(response)
                  ? "border-ax-good-deep/35 bg-ax-good-deep/10 text-ax-good"
                  : "border-ax-bad-deep/35 bg-ax-bad-deep/10 text-ax-bad-2"
              )}
            >
              {responseIsMarked(response) ? "Marked" : "Unmarked"}
            </span>
            <span>{attemptedDate(response.created_at)}</span>
          </div>
        </div>
      </div>

      <QuestionDisplay question={question} response={response} />

      <section className="border-t border-ax-line px-6 py-6 md:px-12">
        <p className="mb-3 text-[12.5px] font-medium text-ax-muted">Your Response</p>
        <SavedAnswer question={question} saved={response} MarkingDetails={MarkingResultDetails} />

        {response.note && (
          <section className="mt-6 rounded-lg border border-ax-line-strong/35 bg-ax-surface px-5 py-4">
            <p className="mb-2 text-[12.5px] font-medium text-ax-peri-soft">
              Your note
            </p>
            <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-ax-text-2">{response.note}</p>
          </section>
        )}

        <SampleAnswers markingResult={response.marking_result || null} question={question} />
        {!isMarkedAnswer(response.marking_result) && <MarkingCriteriaSummary question={question} />}
      </section>
    </main>
  )
}
