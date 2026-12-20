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
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 px-4 backdrop-blur-md">
      <div className="w-full max-w-xl rounded-[10px] border border-[#2E2C26]/55 bg-[#1F1D19] p-6 shadow-[0_26px_90px_rgba(0,0,0,0.7)]">
        <div className="relative mb-6 flex items-center justify-center">
          <button
            type="button"
            aria-label="Close save question modal"
            onClick={onClose}
            className="absolute left-0 inline-flex size-9 items-center justify-center rounded-lg border border-[#2E2C26] text-[#8C877A] transition-colors hover:border-[#433F37]/50 hover:text-[#A7B1D4]"
          >
            <X className="size-4" />
          </button>
          <h2 className="text-[18px] text-[#ECE8DF] font-semibold">Save Question</h2>
        </div>

        {favourited && (
          <div className="mb-5 rounded-lg border border-[#8D9AC4]/25 bg-[#8D9AC4]/8 px-4 py-3 text-[13px] leading-relaxed">
            <p className="font-semibold text-[#A7B1D4]">You&apos;ve already saved this question.</p>
            <p className="mt-1 text-[#8C877A]">
              Current note: {existingNote ? existingNote : "No note saved."}
            </p>
          </div>
        )}

        <label className="block">
          <span className="mb-2 block text-[12.5px] font-medium text-[#8C877A]">
            Your note
          </span>
          <div className="rounded-lg border border-[#2E2C26] bg-[#1F1D19] p-5">
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="min-h-36 w-full resize-y bg-transparent text-base leading-relaxed text-[#ECE8DF] outline-none placeholder:text-[#4E4B45]"
              placeholder="What did you find difficult, or want to remember?"
            />
          </div>
        </label>

        {canSaveResponse && (
          <>
            <div className="my-5 border-t border-[#29261F]" />
            <button
              type="button"
              onClick={toggleSaveResponse}
              className={cn(
                "inline-flex h-9 items-center gap-3 rounded-full border px-3.5 text-[13px] transition-colors",
                saveResponse
                  ? "border-[#8D9AC4]/55 bg-[#8D9AC4]/12 text-[#A7B1D4]"
                  : "border-[#2D2A23] bg-transparent text-[#8C877A] hover:border-[#433F37]/45 hover:text-[#8C877A]"
              )}
            >
              <span
                className={cn(
                  "inline-flex size-4 items-center justify-center rounded-full border",
                  saveResponse ? "border-[#A7B1D4] bg-[#8D9AC4]" : "border-[#4E4B45]"
                )}
              >
                {saveResponse && <span className="size-1.5 rounded-full bg-[#12100A]" />}
              </span>
              Also save this response
            </button>
            {saveResponse && (
              <label className="mt-4 block">
                <span className="mb-2 block text-[12.5px] font-medium text-[#8C877A]">
                  Response note (optional)
                </span>
                <div className="rounded-lg border border-[#2E2C26] bg-[#1F1D19] p-4">
                  <textarea
                    value={responseNote}
                    onChange={(event) => setResponseNote(event.target.value)}
                    className="min-h-24 w-full resize-y bg-transparent text-[15px] leading-relaxed text-[#ECE8DF] outline-none placeholder:text-[#4E4B45]"
                    placeholder="Add a note about this attempt."
                  />
                </div>
                {(submissionType || markingResult || marksAwarded !== null || marksPossible !== null || textResponse || strokeData) && (
                  <p className="mt-2 text-[12px] text-[#8C877A]">
                    This will save the submitted {submissionType === "draw" ? "drawing" : "answer"}
                    {marksAwarded !== null && marksPossible !== null ? ` with ${marksAwarded}/${marksPossible} marks.` : "."}
                  </p>
                )}
              </label>
            )}
          </>
        )}

        {notice && (
          <div className="mt-5 rounded-lg border border-[#8D9AC4]/25 bg-[#8D9AC4]/8 px-4 py-3 text-[13px] leading-relaxed text-[#A7B1D4]">
            {notice}
          </div>
        )}

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            disabled={loading}
            onClick={() => onSave(note, saveResponse ? { note: responseNote } : null)}
            className={cn(
              "inline-flex h-11 items-center justify-center gap-3 rounded-xl border border-[#ECE8DF] bg-[#ECE8DF] px-7 text-[14px] font-medium text-[#1B1A16] transition-colors hover:bg-[#F7F4EE]",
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
