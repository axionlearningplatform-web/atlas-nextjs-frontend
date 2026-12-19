"use client"

import HandwritingCanvasViewer from "@/components/answering/HandwritingCanvasViewer"
import { MarkdownMath } from "@/components/MarkdownMath"
import { MarkedAnswer } from "@/components/marking/MarkedAnswer"
import { isMarkedAnswer } from "@/lib/markedAnswer"
import { cn } from "@/lib/utils"

const LABEL = "mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8f8982]"

function Conversation({ messages = [] }) {
  if (!messages.length) return null
  return (
    <div className="grid gap-2">
      {messages.map((m, index) => (
        <div
          key={index}
          className={cn(
            "max-w-[85%] rounded-[10px] px-4 py-2.5 text-[14px] leading-relaxed",
            m.role === "tutor" ? "justify-self-start bg-white/[0.04] text-[#d8cfc6]" : "justify-self-end bg-[#c8864a]/12 text-[#efe4da]",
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
        <div className="rounded-[3px] border border-white/[0.06] bg-[#1b1713] p-5 text-[15px] text-[#e8e4dc]">
          Chose <b className="text-[#efbd94]">{extra.choice}</b>
          {result.correct_option ? (
            <span className={result.correct_option === extra.choice ? "text-[#9fc29a]" : "text-[#ffb4ab]"}>
              {" "}· {result.correct_option === extra.choice ? "correct" : `answer was ${result.correct_option}`}
            </span>
          ) : null}
        </div>
      )}

      {kind === "draw" && !marked && <HandwritingCanvasViewer strokeData={saved.stroke_data} />}

      {kind === "text" && !marked && (
        <div className="rounded-[3px] border border-white/[0.06] bg-[#1b1713] p-5">
          <MarkdownMath className="font-serif text-base leading-relaxed text-[#e8e4dc]">{saved.text_response || ""}</MarkdownMath>
        </div>
      )}

      {kind === "photo" && !marked && (extra.images || []).map((image) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={image.page} src={image.src} alt={`Page ${image.page}`} className="w-full rounded-[3px] border border-white/[0.06]" />
      ))}

      {marked ? (
        <MarkedAnswer question={question} result={result} strokeData={kind === "draw" ? saved.stroke_data : null} />
      ) : kind !== "mcq" && MarkingDetails ? (
        <MarkingDetails result={saved.marking_result} />
      ) : null}
    </div>
  )
}
