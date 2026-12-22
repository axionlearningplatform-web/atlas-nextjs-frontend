"use client"

// Status of a question's AI tag suggestions (made on the server when the question was submitted),
// with a manual retry where it makes sense (failed, abandoned, or the question changed since).

import { useEffect, useRef, useState } from "react"
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from "lucide-react"

import { runQuestionTagging } from "@/services/ai/tagging"
import { formatCost } from "@/lib/tagImport"
import { cn } from "@/lib/utils"

const LABELS = {
  pending: "AI tagging not run yet",
  processing: "AI tagging in progress",
  ready: "AI suggestions ready",
  needs_review: "AI suggestions need review",
  failed: "Manual tagging required",
}

export function AiTaggingStatus({ questionId, aiTagging, onUpdated, onApply, applied = false }) {
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState("")
  const [message, setMessage] = useState("")
  const status = aiTagging?.status || "pending"
  const reasons = aiTagging?.suggestions?.review_reasons || []
  const canRun = !running && (status === "pending" || aiTagging?.can_retry || aiTagging?.outdated || !aiTagging)

  // A job that is queued or running on the server: follow it until it settles (once per mount).
  const followRef = useRef(null)
  const onUpdatedRef = useRef(onUpdated)
  useEffect(() => {
    onUpdatedRef.current = onUpdated
  }, [onUpdated])
  const status0 = aiTagging?.status
  useEffect(() => {
    if (!questionId || followRef.current || (status0 !== "pending" && status0 !== "processing")) return
    const controller = new AbortController()
    followRef.current = controller
    runQuestionTagging(questionId, { signal: controller.signal })
      .then((result) => {
        if (result.aiTagging) onUpdatedRef.current?.(result.aiTagging)
      })
      .catch(() => {})
  }, [questionId, status0])
  useEffect(() => () => followRef.current?.abort(), [])

  async function run() {
    setRunning(true)
    setMessage("")
    const result = await runQuestionTagging(questionId, {
      retry: true,
      onStatus: setProgress,
    })
    setRunning(false)
    setProgress("")
    if (result.state === "failed") setMessage(result.message)
    if (result.state === "skipped") setMessage(result.message)
    if (result.aiTagging) onUpdated?.(result.aiTagging)
  }

  const tone =
    status === "ready" ? "border-[#8D9AC4]/25 bg-[#8D9AC4]/[0.06]"
      : status === "needs_review" ? "border-[#433F37] bg-[#24221E]"
        : status === "failed" ? "border-[#E5A49B]/25 bg-[#E5A49B]/[0.06]"
          : "border-[#2E2C26]/55 bg-[#1F1D19]"
  const Icon = running || status === "processing" ? Loader2 : status === "failed" || status === "needs_review" ? AlertTriangle : status === "ready" ? CheckCircle2 : null

  return (
    <div className={cn("rounded-2xl border px-4 py-3 text-[13px] text-[#ADA898]", tone)} role="status" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2">
        {Icon ? <Icon className={cn("size-4", (running || status === "processing") && "animate-spin")} aria-hidden /> : <span className="size-1.5 rounded-full bg-[#8D9AC4]" aria-hidden />}
        <span className="font-semibold text-[#ECE8DF]">{running ? progress || "Running…" : LABELS[status] || status}</span>
        {aiTagging?.model && !running && <span className="text-[12px] text-[#8C877A]">· {aiTagging.model}</span>}
        {aiTagging?.cost_usd > 0 && !running && (
          <span className="text-[12px] text-[#8C877A]" title="AI tagging cost for this question, every run included">
            · {formatCost(aiTagging.cost_usd)}
          </span>
        )}
        {aiTagging?.outdated && !running && <span className="text-[12px] text-[#E0D4B0]/80">· the question changed since</span>}
        {aiTagging?.taxonomy_changed && !aiTagging?.outdated && !running && (
          <span className="text-[12px] text-[#E0D4B0]/80">· the subject’s tags or micro-skills changed since: retry to use them</span>
        )}
        <span className="ml-auto flex gap-2">
          {onApply && (status === "ready" || status === "needs_review") && !running && (
            <button
              type="button"
              onClick={onApply}
              className="rounded-full border border-[#8D9AC4]/35 px-3 py-1 text-[12px] text-[#DDE1EE] hover:bg-[#8D9AC4]/10"
            >
              {applied ? "Re-apply suggestions" : "Apply suggestions"}
            </button>
          )}
          {canRun && (
            <button
              type="button"
              onClick={run}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#433F37]/55 px-3 py-1 text-[12px] text-[#A7B1D4] hover:bg-[#221F19]"
            >
              <RefreshCw className="size-3.5" />
              {status === "pending" && !aiTagging?.attempts ? "Suggest tags with AI" : "Retry AI tagging"}
            </button>
          )}
        </span>
      </div>
      {aiTagging?.suggestions?.summary && !running && (
        <p className="mt-2 text-[12px] leading-relaxed text-[#9C9789]">{aiTagging.suggestions.summary}</p>
      )}
      {status === "failed" && aiTagging?.error && !running && (
        <p className="mt-2 text-[12px] text-[#EDBDB5]/80">{aiTagging.error}</p>
      )}
      {reasons.length > 0 && !running && (
        <ul className="mt-2 list-disc pl-5 text-[12px] text-[#ECE8DF]/80">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
      {message && <p className="mt-2 text-[12px] text-[#A7B1D4]">{message}</p>}
    </div>
  )
}
