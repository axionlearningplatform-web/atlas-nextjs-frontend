"use client"

import { useEffect, useRef, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import useSWR from "swr"
import { ArrowLeft, Keyboard, Loader2, Pencil, RotateCcw, Sigma } from "lucide-react"

import HandwritingCanvas from "@/components/answering/HandwritingCanvas"
import SaveQuestionModal from "@/components/favourites/SaveQuestionModal"
import fetcher from "@/lib/fetcher"
import { optionColumns, optionsGridClass, partLabel, partVisuals, unplacedVisuals } from "@/lib/questionText"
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
} from "../../../practice/page"

const QUESTIONS_API_URL = "/api/questions/"

function titleCase(value = "") {
  return value
    .replaceAll("-", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function levelLabel(value = "") {
  return titleCase(value || "exam_practice")
}

function PracticeAnswerArea({ favouriteStatus, onEditNote, question, questionId }) {
  const [activeTab, setActiveTab] = useState("type")
  const [typedAnswer, setTypedAnswer] = useState("")
  const [revealed, setRevealed] = useState(false)
  const [canvasKey, setCanvasKey] = useState(0)
  const handwritingRef = useRef(null)

  function handleAction() {
    if (!revealed) {
      setRevealed(true)
      return
    }
    setTypedAnswer("")
    setRevealed(false)
    setCanvasKey((value) => value + 1)
  }

  return (
    <section className="border-t border-ax-line px-6 py-6 md:px-12">
      <div className="mb-5 flex gap-8 border-b border-ax-line">
        {["type", "draw"].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={cn(
              "h-9 border-b text-[12.5px] font-medium transition-colors",
              activeTab === tab
                ? "border-ax-text text-ax-text"
                : "border-transparent text-ax-muted hover:text-ax-muted"
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className={activeTab === "type" ? "block" : "hidden"}>
        <div className="rounded-2xl border border-ax-line bg-ax-surface p-5">
          <textarea
            value={typedAnswer}
            onChange={(event) => setTypedAnswer(event.target.value)}
            className="min-h-36 w-full resize-y bg-transparent text-base leading-relaxed text-ax-text outline-none placeholder:text-ax-dim"
            placeholder="Begin your working here..."
          />
          <div className="mt-4 flex flex-col gap-3 border-t border-ax-line pt-4 sm:flex-row sm:items-center">
            <button
              type="button"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-ax-line-strong/70 px-3 text-[12px] font-semibold text-ax-peri"
            >
              <Sigma className="size-3.5" />
              Math
            </button>
            <button
              type="button"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-ax-line px-3 text-[12px] font-semibold text-ax-muted"
            >
              <Keyboard className="size-3.5" />
              Keyboard
            </button>
            <span className="ml-auto rounded-lg border border-ax-line px-3 py-2 text-[12px] text-ax-muted">
              Tab to insert math
            </span>
          </div>
        </div>
      </div>

      <div className={activeTab === "draw" ? "block" : "hidden"}>
        <HandwritingCanvas
          key={canvasKey}
          ref={handwritingRef}
          isVisible={activeTab === "draw"}
          questionId={questionId}
        />
      </div>

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={handleAction}
          className="inline-flex h-11 items-center justify-center gap-3 rounded-xl bg-ax-text px-7 text-[14px] font-medium text-ax-page transition-colors hover:bg-ax-text-max"
        >
          {revealed ? "Retry" : "See answer"}
          {revealed && <RotateCcw className="size-[18px]" />}
        </button>
      </div>

      {revealed && (
        <>
          {favouriteStatus?.favourited && (
            <section className="mt-5 rounded-lg border border-ax-line-strong/35 bg-ax-surface px-5 py-4">
              <div className="flex items-center justify-between gap-4">
                <p className="text-[12.5px] font-medium text-ax-peri-soft">
                  Your note
                </p>
                <button
                  type="button"
                  onClick={onEditNote}
                  className="inline-flex h-8 items-center gap-2 rounded-lg border border-ax-line-strong/45 px-3 text-[12px] font-semibold text-ax-peri-soft transition-colors hover:border-ax-peri/70 hover:bg-ax-peri/10"
                >
                  <Pencil className="size-3.5" />
                  Edit
                </button>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-[14px] leading-relaxed text-ax-text-2">
                {String(favouriteStatus.note || "").trim() || "No note saved."}
              </p>
            </section>
          )}
          <SampleAnswers question={question} />
          <MarkingCriteriaSummary question={question} />
        </>
      )}
    </section>
  )
}

export default function FavouriteQuestionPage() {
  const params = useParams()
  const router = useRouter()
  const questionId = params?.questionId
  const backHref = `/subjects/${params.slug}/progress/favourites`
  const [editingNote, setEditingNote] = useState(false)
  const [savingNote, setSavingNote] = useState(false)
  const { data: question, isLoading: questionLoading } = useSWR(
    questionId ? `${QUESTIONS_API_URL}${questionId}/` : null,
    fetcher
  )
  const {
    data: favouriteStatus,
    mutate: mutateFavouriteStatus,
  } = useSWR(
    questionId ? `${QUESTIONS_API_URL}favourites/${questionId}/exists/` : null,
    fetcher
  )

  async function saveNote(note) {
    if (!questionId) return
    setSavingNote(true)
    try {
      const response = await fetch(`${QUESTIONS_API_URL}favourites/`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          question_id: Number(questionId),
          note,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.detail || `Could not update this note (HTTP ${response.status}).`)
      }
      mutateFavouriteStatus({
        favourited: true,
        note: data.note || note || "",
      }, false)
      setEditingNote(false)
    } finally {
      setSavingNote(false)
    }
  }

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [questionId])

  if (questionLoading) {
    return (
      <main className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-ax-page text-ax-muted">
        <Loader2 className="size-8 animate-spin" />
      </main>
    )
  }

  if (!question) {
    return (
      <main className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-ax-page px-6">
        <button
          type="button"
          onClick={() => router.push(backHref)}
          className="absolute left-8 top-24 inline-flex items-center gap-2 text-[15px] font-semibold text-ax-muted hover:text-ax-muted"
        >
          <ArrowLeft className="size-[18px]" />
          Back
        </button>
        <p className="text-center text-2xl text-ax-muted">
          This saved question could not be loaded.
        </p>
      </main>
    )
  }

  const isMcq = question.question_type === "mcq"
  const metadata = [
    question.subject,
    question.level ? levelLabel(question.level) : null,
    isMcq ? "MCQ" : "SAQ",
  ].filter(Boolean)
  const displayQuestionText = question.question_text?.trim()
    ? (/^Q\)\./i.test(question.question_text.trim()) ? question.question_text : `Q). ${question.question_text}`)
    : ""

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
          </div>
        </div>
      </div>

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
                tone={() => ""}
              />
            )}
            {isMcq && !optionColumns(question).length && (
              <div className={cn("mt-10 grid gap-3", optionsGridClass(question.mcq_options))}>
                {(question.mcq_options || []).map((option, index) => {
                  const letter = option.letter || String.fromCharCode(65 + index)
                  return (
                    <div
                      className="flex min-w-0 items-center gap-4 rounded-[6px] border border-ax-line bg-ax-surface-2 px-5 py-5 text-left"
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
                  <section
                    key={part.label || index}
                    className="grid gap-4 md:grid-cols-[minmax(34px,auto)_1fr]"
                  >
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

      <PracticeAnswerArea
        favouriteStatus={favouriteStatus}
        onEditNote={() => setEditingNote(true)}
        question={question}
        questionId={question.id}
      />
      {editingNote && (
        <SaveQuestionModal
          existingNote={favouriteStatus?.note || ""}
          favourited
          loading={savingNote}
          onClose={() => setEditingNote(false)}
          onSave={saveNote}
        />
      )}
    </main>
  )
}
