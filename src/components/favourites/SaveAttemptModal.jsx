"use client"

import { useState } from "react"
import { Check, Loader2, X } from "lucide-react"

const KIND = {
  text: "Your typed answer",
  draw: "Your written page",
  photo: "Your photos",
  voice: "Your voice conversation",
  mcq: "Your choice",
}

/**
 * One window, one note. `shared` (teachers' Testing) saves to the course's Test log, seen by its other teachers;
 * otherwise it saves to the student's own Progress.
 */
export default function SaveAttemptModal({ kind, marks, shared = false, saving = false, error = "", onClose, onSave }) {
  const [note, setNote] = useState("")
  const what = [kind ? KIND[kind] : "This question", marks].filter(Boolean).join(" · ")

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-ax-scrim/60 px-4 backdrop-blur-md" onClick={onClose}>
      <form
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault()
          onSave(note.trim())
        }}
        className="w-full max-w-lg rounded-[10px] border border-ax-line/55 bg-ax-surface p-6 shadow-[0_26px_90px_color-mix(in_srgb,var(--ax-shadow)_70%,transparent)]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[18px] text-ax-text font-semibold">{shared ? "Save to the Test log" : "Save to Progress"}</h2>
            <p className="mt-1 text-[13px] text-ax-muted">
              {shared ? "Every teacher of this course can see it." : "Only you can see it."}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="inline-flex size-9 items-center justify-center rounded-lg text-ax-muted hover:text-ax-peri-soft"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-5 flex items-center gap-2 rounded-lg border border-ax-peri/20 bg-ax-peri/[0.06] px-4 py-3 text-[13px] text-ax-peri-soft">
          <Check className="size-4 shrink-0" />
          <span>{what}{kind ? ", with its marking" : ""}</span>
        </div>

        <textarea
          autoFocus
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className="mt-4 min-h-28 w-full resize-y rounded-lg border border-ax-line bg-ax-surface p-4 text-[15px] leading-relaxed text-ax-text outline-none placeholder:text-ax-dim focus:border-ax-peri/40"
          placeholder={shared ? "Note (optional): e.g. marked 1/3 but this answer deserves 3/3" : "Note (optional): what to remember about this one"}
        />

        {error && <p className="mt-3 text-[13px] text-ax-bad">{error}</p>}

        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="h-11 px-5 text-[13px] text-ax-muted hover:text-ax-text">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-ax-text bg-ax-text px-7 text-[14px] font-medium text-ax-page transition-colors hover:bg-ax-text-max disabled:opacity-60"
          >
            {saving && <Loader2 className="size-4 animate-spin" />} Save
          </button>
        </div>
      </form>
    </div>
  )
}
