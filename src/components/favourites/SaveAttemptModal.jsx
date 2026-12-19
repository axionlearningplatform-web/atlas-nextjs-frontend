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
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 px-4 backdrop-blur-md" onClick={onClose}>
      <form
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault()
          onSave(note.trim())
        }}
        className="w-full max-w-lg rounded-[10px] border border-[#3b2a22]/55 bg-[#181410] p-6 shadow-[0_26px_90px_rgba(0,0,0,0.7)]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-serif text-[22px] text-[#eee9e4]">{shared ? "Save to the Test log" : "Save to Progress"}</h2>
            <p className="mt-1 text-[13px] text-[#8f8982]">
              {shared ? "Every teacher of this course can see it." : "Only you can see it."}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="inline-flex size-9 items-center justify-center rounded-[4px] text-[#77716b] hover:text-[#dba476]"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-5 flex items-center gap-2 rounded-[4px] border border-[#c8864a]/20 bg-[#c8864a]/[0.06] px-4 py-3 text-[13px] text-[#dba476]">
          <Check className="size-4 shrink-0" />
          <span>{what}{kind ? ", with its marking" : ""}</span>
        </div>

        <textarea
          autoFocus
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className="mt-4 min-h-28 w-full resize-y rounded-[4px] border border-white/[0.06] bg-[#1b1713] p-4 font-serif text-[15px] leading-relaxed text-[#e8e4dc] outline-none placeholder:italic placeholder:text-[#4f4a45] focus:border-[#c8864a]/40"
          placeholder={shared ? "Note (optional): e.g. marked 1/3 but this answer deserves 3/3" : "Note (optional): what to remember about this one"}
        />

        {error && <p className="mt-3 text-[13px] text-[#ffb4ab]">{error}</p>}

        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="h-11 px-5 text-[13px] text-[#8f8982] hover:text-[#eee9e4]">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-[2px] border border-[#d49a71]/55 bg-[#d49a71]/80 px-7 text-[12px] font-semibold tracking-[0.08em] text-[#120c08] hover:bg-[#d49a71]/90 disabled:opacity-60"
          >
            {saving && <Loader2 className="size-4 animate-spin" />} Save
          </button>
        </div>
      </form>
    </div>
  )
}
