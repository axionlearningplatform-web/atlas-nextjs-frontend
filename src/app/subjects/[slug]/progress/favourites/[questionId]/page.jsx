"use client"

import { useEffect, useRef, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import useSWR from "swr"
import { ArrowLeft, Keyboard, Loader2, Pencil, RotateCcw, Sigma } from "lucide-react"

import HandwritingCanvas from "@/components/answering/HandwritingCanvas"
import SaveQuestionModal from "@/components/favourites/SaveQuestionModal"
import fetcher from "@/lib/fetcher"
import { optionsGridClass, partLabel, partVisuals } from "@/lib/questionText"
import { MarkdownMath } from "@/components/MarkdownMath"
import { McqOptionDiagrams } from "@/components/McqOptionDiagrams"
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
    <section className="border-t border-[#2E2C26] px-6 py-6 md:px-12">
      <div className="mb-5 flex gap-8 border-b border-[#2E2C26]">
        {["type", "draw"].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={cn(
              "h-9 border-b text-[12.5px] font-medium transition-colors",
              activeTab === tab
                ? "border-[#ECE8DF] text-[#ECE8DF]"
                : "border-transparent text-[#8C877A] hover:text-[#8C877A]"
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className={activeTab === "type" ? "block" : "hidden"}>
        <div className="rounded-2xl border border-[#2E2C26] bg-[#1F1D19] p-5">
          <textarea
            value={typedAnswer}
            onChange={(event) => setTypedAnswer(event.target.value)}
            className="min-h-36 w-full resize-y bg-transparent text-base leading-relaxed text-[#ECE8DF] outline-none placeholder:text-[#4E4B45]"
            placeholder="Begin your working here..."
          />
          <div className="mt-4 flex flex-col gap-3 border-t border-[#2E2C26] pt-4 sm:flex-row sm:items-center">
            <button
              type="button"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#433F37]/70 px-3 text-[12px] font-semibold text-[#8D9AC4]"
            >
              <Sigma className="size-3.5" />
              Math
            </button>
            <button
              type="button"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#2E2C26] px-3 text-[12px] font-semibold text-[#8C877A]"
            >
              <Keyboard className="size-3.5" />
              Keyboard
            </button>
            <span className="ml-auto rounded-lg border border-[#2E2C26] px-3 py-2 text-[12px] text-[#8C877A]">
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
          className="inline-flex h-11 items-center justify-center gap-3 rounded-xl bg-[#ECE8DF] px-7 text-[14px] font-medium text-[#1B1A16] transition-colors hover:bg-[#F7F4EE]"
        >
          {revealed ? "Retry" : "See answer"}
          {revealed && <RotateCcw className="size-[18px]" />}
        </button>
      </div>

      {revealed && (
        <>
          {favouriteStatus?.favourited && (
            <section className="mt-5 rounded-lg border border-[#433F37]/35 bg-[#1F1D19] px-5 py-4">
              <div className="flex items-center justify-between gap-4">
                <p className="text-[12.5px] font-medium text-[#A7B1D4]">
                  Your note
                </p>
                <button
                  type="button"
                  onClick={onEditNote}
                  className="inline-flex h-8 items-center gap-2 rounded-lg border border-[#433F37]/45 px-3 text-[12px] font-semibold text-[#A7B1D4] transition-colors hover:border-[#8D9AC4]/70 hover:bg-[#8D9AC4]/10"
                >
                  <Pencil className="size-3.5" />
                  Edit
                </button>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-[14px] leading-relaxed text-[#ADA898]">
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
      <main className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-[#1B1A16] text-[#8C877A]">
        <Loader2 className="size-8 animate-spin" />
      </main>
    )
  }

  if (!question) {
    return (
      <main className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-[#1B1A16] px-6">
        <button
          type="button"
          onClick={() => router.push(backHref)}
          className="absolute left-8 top-24 inline-flex items-center gap-2 text-[15px] font-semibold text-[#8C877A] hover:text-[#8C877A]"
        >
          <ArrowLeft className="size-[18px]" />
          Back
        </button>
        <p className="text-center text-2xl text-[#8C877A]">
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
    <main className="min-h-[calc(100vh-64px)] bg-[#1B1A16] text-[#ECE8DF]">
      <div className="border-b border-[#2E2C26] px-6 py-5 md:px-12">
        <button
          type="button"
          onClick={() => router.push(backHref)}
          className="mb-6 inline-flex items-center gap-2 text-[14px] text-[#8C877A] transition-colors hover:text-[#ECE8DF]"
        >
          <ArrowLeft className="size-[17px]" />
          Back
        </button>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-wrap gap-2">
            {metadata.map((item) => (
              <span
                key={item}
                className="rounded-full border border-[#2E2C26] px-3 py-1 text-[13px] text-[#ADA898]"
              >
                {item}
              </span>
            ))}
          </div>
          <div className="mr-8 flex flex-col items-end gap-2 text-[13px] text-[#959189] lg:mr-20">
            <span>{question.marks || 0} marks</span>
          </div>
        </div>
      </div>

      <section className="px-6 py-16 md:px-12">
        <article className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_220px]">
          <div className="min-w-0">
            <MarkdownMath className="text-[16px] leading-[1.75] md:text-[17px]">
              {displayQuestionText}
            </MarkdownMath>
            {(question.attachments || []).map((attachment) => (
              <Attachment key={attachment.id || attachment.name} attachment={attachment} />
            ))}

            <DiagramSvg svg={question.diagram_svg} />
            {(question.tikz_visuals || []).map((visual, index) => (
              <DiagramSvg svg={visual.svg} key={visual.id || index} />
            ))}

            {isMcq && (
              <div className={cn("mt-10 grid gap-3", optionsGridClass(question.mcq_options))}>
                {(question.mcq_options || []).map((option, index) => {
                  const letter = option.letter || String.fromCharCode(65 + index)
                  return (
                    <div
                      className="flex min-w-0 items-center gap-4 rounded-[6px] border border-[#2E2C26] bg-[#23201B] px-5 py-5 text-left"
                      key={`${option.id || letter}-${index}`}
                    >
                      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-[#433F37] text-sm font-semibold text-[#6C6962]">
                        {letter}
                      </span>
                      <div className="min-w-0 flex-1">
                        {option.text && (
                          <MarkdownMath className="text-[15px] leading-relaxed text-[#D5D1C9] md:text-[16px]">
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
                    <span className="text-[15.5px] text-[#8C877A]">
                      {partLabel(part.label, index)}
                    </span>
                    <div>
                      <PartLead part={part} />
                      <MarkdownMath className="text-[16px] leading-[1.7] md:text-[16px]">
                        {part.text}
                      </MarkdownMath>
                      <p className="mt-2 text-[12px] text-[#8C877A]">{part.marks || 1} marks</p>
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
            <p className="pt-1 text-right text-[15px] text-[#8C877A]">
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
