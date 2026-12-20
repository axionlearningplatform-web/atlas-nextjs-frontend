//Preview Editor
"use client"

import { memo, useEffect, useMemo, useState } from "react"
import { Maximize2, Minimize2 } from "lucide-react"

import {
  Card,
  CardContent,
} from "@/components/ui/card"
import { hasVisualContent, optionsGridClass, partLabel, partVisuals } from "@/lib/questionText"
import { uniqueSvgIds } from "@/lib/svgIds"
import { cn } from "@/lib/utils"
import { LatexSegmentPreview } from "@/components/questionEditor/LatexSegmentPreview"

const TIKZ_PREVIEW_URL = `/api/questions/tikz/preview/`

function AttachmentPreview({ attachment }) {
  if (!attachment?.data_url) return null

  return (
    <figure className="mx-auto my-5 max-w-full overflow-hidden rounded-[6px] border border-[#333029] bg-[#161511]">
      {attachment.mime_type?.startsWith("image/") && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt={attachment.caption || attachment.name || "Question attachment"}
          className="mx-auto max-h-[260px] w-full object-contain"
          src={attachment.data_url}
        />
      )}
      {(attachment.caption || attachment.name) && (
        <figcaption className="border-t border-[#333029] px-4 py-2 text-[12px] text-[#8C877A]">
          {attachment.caption || attachment.name}
        </figcaption>
      )}
    </figure>
  )
}

function DiagramSvg({ svg }) {
  if (!svg) return null

  return (
    <figure className="mx-auto my-6 flex w-full max-w-full justify-center overflow-x-auto">
      <div
        className="flex w-full min-w-0 justify-center text-center [&_svg]:!mx-auto [&_svg]:!block [&_svg]:h-auto [&_svg]:max-h-[320px] [&_svg]:max-w-full [&_svg]:shrink-0"
        dangerouslySetInnerHTML={{ __html: uniqueSvgIds(svg) }}
      />
    </figure>
  )
}

function TikzPreviewStatus({ children }) {
  return (
    <div className="my-6 flex min-h-[92px] w-full items-center justify-center rounded-[8px] border border-[#333029] bg-[#16140F] px-5 py-5 text-center text-[15px] font-medium text-[#9DA6D0] shadow-inner shadow-black/20">
      <span className="mr-2.5 size-1.5 animate-pulse rounded-full bg-[#8D9AC4]" />
      {children}
    </div>
  )
}

function useDebouncedValue(value, delay) {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timeout)
  }, [value, delay])

  return debounced
}

// Diagrams already drawn, by code: the same one shown again (edited, split or copied questions, or
// undoing an edit) appears at once.
const drawn = new Map()
const drawing = new Map()
const DRAWN_LIMIT = 300

function drawOnServer(code) {
  if (drawn.has(code)) return Promise.resolve(drawn.get(code))
  if (drawing.has(code)) return drawing.get(code)
  const job = fetch(TIKZ_PREVIEW_URL, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tikz_code: code }),
  }).then(async (response) => {
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      const error = new Error(data.latex_error || data.detail || "TikZ could not render.")
      error.generatedTex = data.generated_tex || ""
      error.compilerOutput = data.compiler_output || ""
      throw error
    }
    if (data.svg) {
      if (drawn.size >= DRAWN_LIMIT) drawn.delete(drawn.keys().next().value)
      drawn.set(code, data.svg)
    }
    return data.svg || ""
  }).finally(() => drawing.delete(code))
  drawing.set(code, job)
  return job
}

function TikzError({ error, compact = false }) {
  return (
    <div className={cn("rounded-[8px] border border-[#433F37] bg-[#24221E] px-4 py-3 text-sm text-[#ECE8DF]", compact ? "mt-2" : "my-6")}>
      <p className="font-semibold">{compact ? "This edit does not compile yet. The last working picture is shown above." : "TikZ could not render."}</p>
      <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-black/20 p-3 text-[12px] text-[#ECE8DF]/80">
        {error.message}
      </pre>
      {error.compilerOutput && (
        <details className="mt-3 rounded-md border border-[#433F37] bg-black/10 p-3">
          <summary className="cursor-pointer text-xs font-semibold text-[#ECE8DF]/85">Compiler output</summary>
          <pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap text-[12px] text-[#ECE8DF]/75">{error.compilerOutput}</pre>
        </details>
      )}
      {error.generatedTex && (
        <details className="mt-3 rounded-md border border-[#433F37] bg-black/10 p-3">
          <summary className="cursor-pointer text-xs font-semibold text-[#ECE8DF]/85">Generated TeX</summary>
          <pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap text-[12px] text-[#ECE8DF]/75">{error.generatedTex}</pre>
        </details>
      )}
    </div>
  )
}

/**
 * A TikZ diagram, compiled by the server, so it looks exactly as it will be saved. While an edit
 * compiles, or when it has an error, the last picture that worked stays up instead of vanishing.
 */
export function TikzInlinePreview({ code, previous = "" }) {
  const source = String(code || "").trim()
  const settled = useDebouncedValue(source, drawn.has(source) ? 0 : 250)
  const [result, setResult] = useState(() => ({ code: source, svg: drawn.get(source) || "", error: null }))
  // `previous`: a picture to keep showing until this code has compiled (e.g. the diagram before an edit).
  const [lastGood, setLastGood] = useState(() => drawn.get(source) || previous || "")

  useEffect(() => {
    if (!settled) return
    let current = true
    drawOnServer(settled)
      .then((svg) => {
        if (!current) return
        setResult({ code: settled, svg, error: null })
        if (svg) setLastGood(svg)
      })
      .catch((error) => {
        if (!current) return
        setResult({
          code: settled,
          svg: "",
          error: { message: error.message || "TikZ could not render.", compilerOutput: error.compilerOutput || "", generatedTex: error.generatedTex || "" },
        })
      })
    return () => {
      current = false
    }
  }, [settled])

  if (!source) return null
  const svg = result.code === source ? result.svg : drawn.get(source)
  if (svg) return <DiagramSvg svg={svg} />

  const failed = result.code === source && result.error
  if (!lastGood) {
    return failed ? <TikzError error={result.error} /> : <TikzPreviewStatus>Compiling TikZ preview...</TikzPreviewStatus>
  }
  return (
    <div className="relative">
      <div className="opacity-50 transition-opacity">
        <DiagramSvg svg={lastGood} />
      </div>
      {failed ? (
        <TikzError compact error={result.error} />
      ) : (
        <span className="absolute right-2 top-2 flex items-center gap-2 rounded-full border border-[#333029] bg-[#16140F]/90 px-2.5 py-1 text-[12px] text-[#9DA6D0]">
          <span className="size-1.5 animate-pulse rounded-full bg-[#8D9AC4]" />
          Updating
        </span>
      )}
    </div>
  )
}

function Visuals({ visuals }) {
  return (visuals || []).map((visual, index) => (
    visual.svg ? (
      <DiagramSvg svg={visual.svg} key={visual.id || index} />
    ) : visual.kind === "svg" ? null : (
      <TikzInlinePreview code={visual.code} key={visual.id || index} />
    )
  ))
}

function MarkdownBlock({ children }) {
  return (
    <div className="atlas-question-math prose prose-invert max-w-none overflow-hidden break-words text-[15px] leading-[1.7] text-[#ECE8DF]">
      <LatexSegmentPreview value={children} />
    </div>
  )
}

function questionTypeLabel(questionType) {
  return String(questionType || "saq").toLowerCase() === "mcq" ? "MCQ" : "SAQ"
}

function omitDeleted(items) {
  return (items || []).filter((item) => !item?.deleted)
}

function PreviewPanelBase({
  subject,
  marks,
  questionText,
  hints = [],
  parts = [],
  attachments = [],
  importSource = "",
  tags = [],
  headerAction = null,
  diagramSvg = "",
  tikzCode = "",
  tikzVisuals = [],
  stemTikzVisuals = null,
  questionType = "saq",
  mcqOptions = [],
  correctOption = "",
}) {
  const rootAttachments = useMemo(() => omitDeleted(attachments), [attachments])
  const rootHints = useMemo(() => omitDeleted(hints), [hints])
  const visibleParts = useMemo(
    () =>
      omitDeleted(parts).map((part) => ({
        ...part,
        hints: omitDeleted(part.hints),
        attachments: omitDeleted(part.attachments),
      })),
    [parts]
  )
  const hasParts = visibleParts.length > 0
  const isMcq = String(questionType || "saq").toLowerCase() === "mcq"
  const stemVisuals = stemTikzVisuals || tikzVisuals || []
  const hasHint = rootHints.some((hint) => hint.text) ||
    visibleParts.some((part) => (part.hints || []).some((hint) => hint.text))
  const displayQuestionText = questionText?.trim()
    ? (/^Q\)\./i.test(questionText.trim()) ? questionText : `Q). ${questionText}`)
    : ""

  return (
    <Card className="min-w-0 w-full gap-0 self-start overflow-hidden rounded-2xl border-[#2E2C26] bg-[#1F1D19] py-0 text-[#ECE8DF] shadow-none">
      <CardContent className="min-w-0 p-0">
        <div className="border-b border-[#2E2C26] px-5 py-5">
          <div className="flex min-h-7 items-center justify-between gap-3">
            <p className="text-[16px] font-semibold text-[#ECE8DF]">Live preview</p>
            {headerAction}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
            <div className="flex min-w-0 flex-1 flex-wrap gap-2">
              <span className="rounded-lg border border-[#2E2C26] bg-[#161511] px-3 py-1.5 text-[12px] font-medium text-[#8C877A]">
                {subject || "Subject"}
              </span>
              <span className="rounded-lg border border-[#433F37]/55 bg-[#8D9AC4]/10 px-3 py-1.5 text-[12px] font-medium text-[#A7B1D4]">
                {questionTypeLabel(questionType)}
              </span>
              {tags.map((tag) => (
                <span
                  className="rounded-lg border border-[#433F37]/55 bg-[#8D9AC4]/10 px-3 py-1.5 text-[12px] font-medium text-[#A7B1D4]"
                  key={tag.id || tag.name}
                >
                  {tag.name}
                </span>
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-3 whitespace-nowrap text-[12px] text-[#8C877A]">
              <span>{marks || 0} {Number(marks) === 1 ? "mark" : "marks"}</span>
              <span className="text-[#4D4943]">·</span>
              <span className="inline-flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-[#8D9AC4]" />
                0:00
              </span>
            </div>
          </div>
        </div>

        <div className="px-5 py-7">
          <div className="min-w-0">
            {displayQuestionText ? (
              <div className="flex items-start gap-4">
                <div className="min-w-0 flex-1">
                  <MarkdownBlock>{displayQuestionText}</MarkdownBlock>
                </div>
                {hasHint && (
                  <span className="mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#37342D] bg-[#161511] px-2.5 py-1 text-[11.5px] font-medium text-[#8C877A]">
                    hint
                  </span>
                )}
                {importSource && (
                  <p className="mt-1 max-w-[120px] shrink-0 break-words text-right text-[13px] text-[#8C877A]">{importSource}</p>
                )}
              </div>
            ) : !hasParts && (
              <p className="text-[15px] text-[#8C877A]">
                Your question will appear here.
              </p>
            )}
            {!displayQuestionText && hasParts && importSource && (
              <p className="mb-4 text-right text-[13px] text-[#8C877A]">{importSource}</p>
            )}

            {rootAttachments.map((attachment) => (
              <AttachmentPreview attachment={attachment} key={attachment.id || attachment.name} />
            ))}

            <DiagramSvg svg={diagramSvg} />
            {!diagramSvg && <TikzInlinePreview code={tikzCode} />}
            <Visuals visuals={stemVisuals} />

            {isMcq && (
              <div className={cn("mt-7 grid gap-2", optionsGridClass(mcqOptions))}>
                {(mcqOptions || []).map((option, index) => {
                  const letter = option.letter || String.fromCharCode(65 + index)
                  const selected = correctOption && letter === correctOption
                  return (
                    <div
                      className={cn(
                        "flex min-w-0 items-start gap-3 rounded-[8px] border px-3 py-3 text-[#CAC6BE]",
                        selected
                          ? "border-[#9DBF98]/35 bg-[#9DBF98]/10 text-[#D5E4D2]"
                          : "border-[#333029] bg-[#1F1D19]"
                      )}
                      key={option.id || letter}
                    >
                      <span
                        className={cn(
                          "mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold",
                          selected
                            ? "border-[#9DBF98]/60 text-[#B5D0B0]"
                            : "border-[#37342D] text-[#8C877A]"
                        )}
                      >
                        {letter}
                      </span>
                      <div className="min-w-0 flex-1">
                        {(option.text || !option.tikz_visuals?.some(hasVisualContent)) && (
                          <MarkdownBlock>{option.text || `Option ${letter}`}</MarkdownBlock>
                        )}
                        <Visuals visuals={option.tikz_visuals} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {!isMcq && hasParts && (
              <div className="mt-8 grid gap-6">
                {visibleParts.map((part, index) => (
                  <section
                    className="grid gap-3 md:grid-cols-[minmax(30px,auto)_1fr]"
                    key={part.id || part.label || index}
                  >
                    <span className="text-[14px] text-[#8C877A]">
                      {partLabel(part.label, index)}
                    </span>
                    <div>
                      {part.lead_text && <div className="mb-4"><MarkdownBlock>{part.lead_text}</MarkdownBlock></div>}
                      <Visuals visuals={partVisuals(part).lead} />
                      <MarkdownBlock>{part.text}</MarkdownBlock>
                      <p className="mt-1.5 text-[13px] text-[#8C877A]">
                        {part.marks || 1} {Number(part.marks || 1) === 1 ? "mark" : "marks"}
                      </p>
                      {(part.attachments || []).map((attachment) => (
                        <AttachmentPreview
                          attachment={attachment}
                          key={attachment.id || attachment.name}
                        />
                      ))}
                      <Visuals visuals={partVisuals(part).own} />
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export const PreviewPanel = memo(PreviewPanelBase)

// Widens the preview over the editor and brings the editor back. The editor stays mounted while
// hidden, so nothing typed is lost.
export function PreviewExpandButton({ expanded, onToggle }) {
  const label = expanded ? "Show the editor again" : "Widen the preview"
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={expanded}
      aria-label={label}
      title={label}
      className="inline-flex h-8 items-center gap-2 rounded-lg border border-[#433F37] px-2.5 text-[12.5px] text-[#ADA898] transition-colors hover:border-[#5A554B] hover:text-[#ECE8DF]"
    >
      {expanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
      {expanded ? "Show editor" : "Expand"}
    </button>
  )
}
