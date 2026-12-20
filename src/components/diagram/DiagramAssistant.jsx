"use client"

// "Describe the diagram" box inside the TikZ visual editor (question creation, editing and
// moderation all use the same one). Not a chat: one instruction box, an optional reference
// image, and the diagram updates in place.
//
// Privacy: the reference image lives only in this component's memory (and a revocable object
// URL for the thumbnail). It is sent once with the request to Atlas's server, which passes it to
// the AI model for that request only and never stores or logs it. Cleared after every run,
// including failures and Cancel. Later edits use a short text description of it instead.

import { useEffect, useRef, useState } from "react"
import { ImagePlus, Loader2, Undo2, X } from "lucide-react"

import { runDiagramInstruction } from "@/services/ai/diagramAssistant"
import { referenceImageToDataUrl } from "@/services/ai/images"
import { cn } from "@/lib/utils"

export function DiagramAssistant({ visual, onApply, subjectId = null, questionId = null }) {
  const [instruction, setInstruction] = useState("")
  const [reference, setReference] = useState(null) // { file, url }
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState("")
  const [error, setError] = useState("")
  const [notes, setNotes] = useState([])
  const [complexImage, setComplexImage] = useState(false) // larger model for detailed diagrams
  const [undo, setUndo] = useState(null) // the version before the last AI change (memory only)
  const abortRef = useRef(null)
  const fileRef = useRef(null)
  const hasDiagram = Boolean(String(visual?.code || "").trim())

  // Clear the temporary image (revoke its object URL) — after every run and on unmount.
  function clearReference() {
    setReference((current) => {
      if (current?.url) URL.revokeObjectURL(current.url)
      return null
    })
    if (fileRef.current) fileRef.current.value = ""
  }

  useEffect(
    () => () => {
      abortRef.current?.abort()
      setReference((current) => {
        if (current?.url) URL.revokeObjectURL(current.url)
        return null
      })
    },
    []
  )

  function pickFile(file) {
    if (!file) return
    clearReference()
    setReference({ file, url: URL.createObjectURL(file) })
    setError("")
  }

  async function run() {
    if (busy) return
    const text = instruction.trim()
    if (!text && !reference) {
      setError("Describe what you want, or add a reference image.")
      return
    }
    if (!subjectId) {
      setError("Choose the subject first.")
      return
    }
    setBusy(true)
    setError("")
    setNotes([])
    const controller = new AbortController()
    abortRef.current = controller
    let image = null
    try {
      if (reference?.file) {
        setStep("Preparing the image…")
        image = await referenceImageToDataUrl(reference.file)
      }
      const previous = { code: visual?.code || "", svg: visual?.svg || "", ai_spec: visual?.ai_spec || null }
      const result = await runDiagramInstruction({
        subjectId,
        questionId,
        instruction: text || "Recreate this diagram.",
        image,
        currentCode: previous.code,
        context: previous.ai_spec,
        complexImage,
        onStatus: setStep,
        signal: controller.signal,
      })
      onApply({
        code: result.code,
        svg: result.svg,
        ai_spec: result.context,
        // Teachers rarely write alt text for generated diagrams: start them off with the reference description.
        ...(!String(visual?.alt_description || "").trim() && result.context?.reference_summary
          ? { alt_description: result.context.reference_summary }
          : {}),
      })
      setUndo(previous.code ? previous : null)
      setNotes(result.reviewNotes || [])
      setInstruction("")
    } catch (failure) {
      setError(failure.code === "cancelled" ? "Cancelled. Your diagram is unchanged." : failure.message || "Something went wrong. Your diagram is unchanged.")
    } finally {
      image = null
      clearReference()
      abortRef.current = null
      setBusy(false)
      setStep("")
    }
  }

  return (
    <div className="grid gap-2 rounded-xl border border-[#2E2C26] bg-[#1B1A16] p-3">
      <div className="flex items-center gap-2 text-[13px] font-medium text-[#ECE8DF]">
        {hasDiagram ? "Change this diagram" : "Create a diagram"}
        <span className="font-normal text-[#8C877A]">· no TikZ needed</span>
      </div>
      <div className="flex gap-2">
        <textarea
          value={instruction}
          onChange={(event) => setInstruction(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) run()
          }}
          rows={2}
          disabled={busy}
          placeholder={
            hasDiagram
              ? "e.g. Make the field lines dashed, add an arrow showing the field direction and move the label to the right"
              : "e.g. A supply and demand graph with price on the vertical axis and quantity on the horizontal axis"
          }
          className="min-h-[60px] flex-1 resize-y rounded-xl border border-[#2E2C26]/55 bg-white/[0.035] px-3 py-2 text-[13px] leading-relaxed text-[#ECE8DF] outline-none placeholder:text-[#68645D] focus:border-[#B4BDDD]/40"
          aria-label="Describe the diagram or the change you want"
        />
        <div className="flex flex-col gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(event) => pickFile(event.target.files?.[0])}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#2E2C26]/55 px-3 text-[12px] text-[#ADA898] hover:text-[#A7B1D4] disabled:opacity-50"
            title="Add a reference image (used for this change only, never stored)"
          >
            <ImagePlus className="size-4" /> Image
          </button>
          {busy ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex h-9 items-center justify-center rounded-full border border-[#E5A49B]/30 px-3 text-[12px] text-[#EDBDB5] hover:bg-[#E5A49B]/10"
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={run}
              className="inline-flex h-9 items-center justify-center rounded-full border border-[#8D9AC4]/60 bg-[#8D9AC4]/15 px-3 text-[12px] font-semibold text-[#C3CAE4] hover:bg-[#8D9AC4]/25"
            >
              {hasDiagram ? "Update" : "Generate"}
            </button>
          )}
        </div>
      </div>

      <label className="flex w-fit cursor-pointer items-center gap-2 text-[12px] text-[#ADA898]">
        <input
          type="checkbox"
          checked={complexImage}
          disabled={busy}
          onChange={(event) => setComplexImage(event.target.checked)}
          className="size-3.5 accent-[#8D9AC4]"
        />
        Complex image: Better Accuracy
      </label>

      {reference && (
        <div className="flex items-center gap-3 rounded-xl border border-[#2E2C26]/55 bg-white/[0.02] p-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL, never uploaded */}
          <img src={reference.url} alt="Reference (temporary)" className="h-14 w-20 rounded object-contain" />
          <span className="min-w-0 flex-1 truncate text-[12px] text-[#9C9789]">
            {reference.file.name} · used once for this change, then deleted
          </span>
          {!busy && (
            <button type="button" onClick={clearReference} className="rounded-full p-1 text-[#8C877A] hover:text-[#EDBDB5]" aria-label="Remove reference image">
              <X className="size-4" />
            </button>
          )}
        </div>
      )}

      {busy && (
        <p className="flex items-center gap-2 text-[12px] text-[#ADA898]" role="status" aria-live="polite">
          <Loader2 className="size-3.5 animate-spin" /> {step || "Working…"}
        </p>
      )}
      {error && <p className={cn("rounded-xl border border-[#E5A49B]/25 bg-[#E5A49B]/[0.06] px-3 py-2 text-[12px] text-[#EDBDB5]")}>{error}</p>}
      {notes.length > 0 && !busy && (
        <p className="text-[12px] text-[#ECE8DF]/70">Checked against your reference; it may still differ in: {notes.join("; ")}</p>
      )}
      {undo && !busy && (
        <button
          type="button"
          onClick={() => {
            onApply({ code: undo.code, svg: undo.svg, ai_spec: undo.ai_spec })
            setUndo(null)
          }}
          className="inline-flex w-fit items-center gap-1.5 text-[12px] text-[#9C9789] hover:text-[#A7B1D4]"
        >
          <Undo2 className="size-3.5" /> Undo last AI change
        </button>
      )}
    </div>
  )
}
