"use client"

import HandwritingCanvasViewer from "@/components/answering/HandwritingCanvasViewer"
import { MarkdownMath } from "@/components/MarkdownMath"
import { MarkedAnswer } from "@/components/marking/MarkedAnswer"
import { isMarkedAnswer } from "@/lib/markedAnswer"
import { cn } from "@/lib/utils"

const LABEL = "mb-3 text-[12.5px] font-medium text-ax-muted"

function Conversation({ messages = [] }) {
  if (!messages.length) return null
  return (
    <div className="grid gap-2">
      {messages.map((m, index) => (
        <div
          key={index}
          className={cn(
            "max-w-[85%] rounded-[10px] px-4 py-2.5 text-[14px] leading-relaxed",
            m.role === "tutor" ? "justify-self-start bg-ax-tint/[0.04] text-ax-text-c" : "justify-self-end bg-ax-peri/12 text-ax-text",
          )}
        >
          {m.role === "tutor" ? <MarkdownMath className="[&_p]:my-0">{m.text}</MarkdownMath> : m.text}
        </div>
      ))}
    </div>
  )
}

/**
 * A saved answer of any kind (typed, drawn, photo, voice, multiple choice) with its marking.
 * `MarkingDetails` shows marking in the older format when there is some.
 */
export default function SavedAnswer({ question, saved, MarkingDetails = null }) {
  const kind = saved.submission_type
  const extra = saved.extra || {}
  const result = kind === "photo" ? { ...saved.marking_result, images: extra.images || [] } : saved.marking_result || {}
  const marked = isMarkedAnswer(result)

  return (
    <div className="grid gap-5">
      {kind === "voice" && (
        <div>
          <p className={LABEL}>Voice conversation</p>
          <Conversation messages={extra.messages} />
          {saved.stroke_data?.pages || saved.stroke_data?.data ? (
            <div className="mt-4">
              <p className={LABEL}>Notepad</p>
              <HandwritingCanvasViewer strokeData={saved.stroke_data} />
            </div>
          ) : null}
        </div>
      )}

      {kind === "mcq" && (
        <div className="rounded-lg border border-ax-line bg-ax-surface p-5 text-[15px] text-ax-text">
          Chose <b className="text-ax-peri-3">{extra.choice}</b>
          {result.correct_option ? (
            <span className={result.correct_option === extra.choice ? "text-ax-good" : "text-ax-bad"}>
              {" "}· {result.correct_option === extra.choice ? "correct" : `answer was ${result.correct_option}`}
            </span>
          ) : null}
        </div>
      )}

      {kind === "draw" && !marked && <HandwritingCanvasViewer strokeData={saved.stroke_data} />}

      {kind === "text" && !marked && (
        <div className="rounded-lg border border-ax-line bg-ax-surface p-5">
          <MarkdownMath className="text-base leading-relaxed text-ax-text">{saved.text_response || ""}</MarkdownMath>
        </div>
      )}

      {kind === "photo" && !marked && (extra.images || []).map((image) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={image.page} src={image.src} alt={`Page ${image.page}`} className="w-full rounded-lg border border-ax-line" />
      ))}

      {marked ? (
        <MarkedAnswer question={question} result={result} strokeData={kind === "draw" ? saved.stroke_data : null} />
      ) : kind !== "mcq" && MarkingDetails ? (
        <MarkingDetails result={saved.marking_result} />
      ) : null}
    </div>
  )
}
