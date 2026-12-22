"use client"

import { useState } from "react"
import { Loader2, X } from "lucide-react"

import { cn } from "@/lib/utils"

export default function SaveQuestionModal({
  canSaveResponse = false,
  existingNote = "",
  favourited = false,
  loading = false,
  markingResult = null,
  marksAwarded = null,
  marksPossible = null,
  notice = "",
  onClose,
  onSave,
  strokeData = null,
  submissionType = null,
  textResponse = null,
}) {
  const [note, setNote] = useState(existingNote || "")
  const [saveResponse, setSaveResponse] = useState(false)
  const [responseNote, setResponseNote] = useState("")

  function toggleSaveResponse() {
    setSaveResponse((current) => {
      const next = !current
      if (next && !favourited && !responseNote) {
        setResponseNote(note)
      }
      return next
    })
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-ax-scrim/60 px-4 backdrop-blur-md">
      <div className="w-full max-w-xl rounded-[10px] border border-ax-line/55 bg-ax-surface p-6 shadow-[0_26px_90px_color-mix(in_srgb,var(--ax-shadow)_70%,transparent)]">
        <div className="relative mb-6 flex items-center justify-center">
          <button
            type="button"
            aria-label="Close save question modal"
            onClick={onClose}
            className="absolute left-0 inline-flex size-9 items-center justify-center rounded-lg border border-ax-line text-ax-muted transition-colors hover:border-ax-line-strong/50 hover:text-ax-peri-soft"
          >
            <X className="size-4" />
          </button>
          <h2 className="text-[18px] text-ax-text font-semibold">Save Question</h2>
        </div>

        {favourited && (
          <div className="mb-5 rounded-lg border border-ax-peri/25 bg-ax-peri/8 px-4 py-3 text-[13px] leading-relaxed">
            <p className="font-semibold text-ax-peri-soft">You&apos;ve already saved this question.</p>
            <p className="mt-1 text-ax-muted">
              Current note: {existingNote ? existingNote : "No note saved."}
            </p>
          </div>
        )}

        <label className="block">
          <span className="mb-2 block text-[12.5px] font-medium text-ax-muted">
            Your note
          </span>
          <div className="rounded-lg border border-ax-line bg-ax-surface p-5">
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="min-h-36 w-full resize-y bg-transparent text-base leading-relaxed text-ax-text outline-none placeholder:text-ax-dim"
              placeholder="What did you find difficult, or want to remember?"
            />
          </div>
        </label>

        {canSaveResponse && (
          <>
            <div className="my-5 border-t border-ax-line" />
            <button
              type="button"
              onClick={toggleSaveResponse}
              className={cn(
                "inline-flex h-9 items-center gap-3 rounded-full border px-3.5 text-[13px] transition-colors",
                saveResponse
                  ? "border-ax-peri/55 bg-ax-peri/12 text-ax-peri-soft"
                  : "border-ax-line bg-transparent text-ax-muted hover:border-ax-line-strong/45 hover:text-ax-muted"
              )}
            >
              <span
                className={cn(
                  "inline-flex size-4 items-center justify-center rounded-full border",
                  saveResponse ? "border-ax-peri-soft bg-ax-peri" : "border-ax-dim"
                )}
              >
                {saveResponse && <span className="size-1.5 rounded-full bg-ax-well" />}
              </span>
              Also save this response
            </button>
            {saveResponse && (
              <label className="mt-4 block">
                <span className="mb-2 block text-[12.5px] font-medium text-ax-muted">
                  Response note (optional)
                </span>
                <div className="rounded-lg border border-ax-line bg-ax-surface p-4">
                  <textarea
                    value={responseNote}
                    onChange={(event) => setResponseNote(event.target.value)}
                    className="min-h-24 w-full resize-y bg-transparent text-[15px] leading-relaxed text-ax-text outline-none placeholder:text-ax-dim"
                    placeholder="Add a note about this attempt."
                  />
                </div>
                {(submissionType || markingResult || marksAwarded !== null || marksPossible !== null || textResponse || strokeData) && (
                  <p className="mt-2 text-[12px] text-ax-muted">
                    This will save the submitted {submissionType === "draw" ? "drawing" : "answer"}
                    {marksAwarded !== null && marksPossible !== null ? ` with ${marksAwarded}/${marksPossible} marks.` : "."}
                  </p>
                )}
              </label>
            )}
          </>
        )}

        {notice && (
          <div className="mt-5 rounded-lg border border-ax-peri/25 bg-ax-peri/8 px-4 py-3 text-[13px] leading-relaxed text-ax-peri-soft">
            {notice}
          </div>
        )}

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            disabled={loading}
            onClick={() => onSave(note, saveResponse ? { note: responseNote } : null)}
            className={cn(
              "inline-flex h-11 items-center justify-center gap-3 rounded-xl border border-ax-text bg-ax-text px-7 text-[14px] font-medium text-ax-page transition-colors hover:bg-ax-text-max",
              loading && "cursor-not-allowed opacity-60"
            )}
          >
            {favourited ? "Update note" : "Save"}
            {loading && <Loader2 className="size-[18px] animate-spin" />}
          </button>
        </div>
      </div>
    </div>
  )
}
