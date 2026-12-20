"use client"

import { useState } from "react"
import { ArrowRight, Loader2 } from "lucide-react"
import useSWR from "swr"

import fetcher from "@/lib/fetcher"
import { plural } from "@/lib/bookletImport"

function savedOn(value) {
  if (!value) return ""
  return new Date(value).toLocaleDateString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
}

// One saved scrape: how far it has got, carry on with it, or take it off the list.
function SavedRow({ item, onOpen, onRemoved }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const share = item.questions ? item.sent / item.questions : 0

  async function remove() {
    setBusy(true)
    setError("")
    try {
      const response = await fetch(`/api/questions/imports/${item.id}/`, { method: "DELETE", credentials: "include" })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.detail || "It could not be deleted. Try again.")
      await onRemoved()
    } catch (failure) {
      setError(failure.message)
      setBusy(false)
    }
  }

  return (
    <li className="grid gap-4 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <p className="truncate text-[15px] font-medium text-[#ECE8DF]">{item.source || item.filename}</p>
        <p className="mt-0.5 truncate text-[12.5px] text-[#8C877A]">
          {[item.source && item.filename, item.saved_at && `Saved ${savedOn(item.saved_at)}`].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-3 flex items-center gap-3">
          <div className="h-1 w-32 overflow-hidden rounded-full bg-[#2E2C26]" aria-hidden>
            <div className="h-full rounded-full bg-[#8D9AC4]" style={{ width: `${share * 100}%` }} />
          </div>
          <p className="text-[12.5px] text-[#ADA898]">
            {[
              `${item.sent} of ${plural(item.questions, "question")} sent`,
              item.selected > 0 && `${item.selected} selected`,
              item.answers > 0 && `${plural(item.answers, "answer")} written`,
            ].filter(Boolean).join(" · ")}
          </p>
        </div>
        {error && <p className="mt-2 text-[12.5px] text-[#E5A49B]" role="alert">{error}</p>}
      </div>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <p className="w-full text-[12.5px] text-[#ADA898] sm:max-w-64 sm:text-right">
            {item.sent > 0 ? "Questions already sent stay in moderation." : "Its splits and written answers are deleted."}
          </p>
          <button type="button" className="h-9 rounded-lg px-3 text-[13px] text-[#ADA898] hover:text-[#ECE8DF]" onClick={() => setConfirming(false)} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5A49B]/35 px-3 text-[13px] text-[#EDBDB5] hover:bg-[#E5A49B]/10 disabled:opacity-50"
            onClick={remove}
            disabled={busy}
          >
            {busy && <Loader2 className="size-3.5 animate-spin" />} Delete
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 sm:justify-end">
          <button type="button" className="h-9 rounded-lg px-3 text-[13px] text-[#E5A49B]/80 hover:text-[#E5A49B]" onClick={() => setConfirming(true)}>
            Delete
          </button>
          <button
            type="button"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#ECE8DF] bg-[#ECE8DF] px-4 text-[13px] font-medium text-[#1B1A16] hover:bg-[#F7F4EE]"
            onClick={() => onOpen(item.id)}
          >
            Continue <ArrowRight className="size-3.5" />
          </button>
        </div>
      )}
    </li>
  )
}

// The teacher's saved scrapes in this subject. A scrape leaves the list once all its questions are sent.
export function SavedScrapes({ subject, onOpen }) {
  const { data, error, isLoading, mutate } = useSWR(subject ? `/api/questions/imports/saved?subject_id=${subject.id}` : null, fetcher)
  const items = Array.isArray(data) ? data : []

  return (
    <section className="mt-14" aria-label="Saved scrapes">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="text-[16px] font-semibold text-[#ECE8DF]">Saved scrapes</h2>
        {items.length > 0 && <p className="text-[12.5px] text-[#8C877A]">{items.length}</p>}
      </div>
      {isLoading ? (
        <p className="flex items-center gap-2 text-[13.5px] text-[#8C877A]"><Loader2 className="size-4 animate-spin" /> Loading</p>
      ) : error ? (
        <p className="text-[13.5px] text-[#8C877A]">Saved scrapes could not be loaded.</p>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#2E2C26] px-5 py-5 text-[13.5px] text-[#8C877A]">
          None yet. Save a scrape from inside it to carry on later.
        </p>
      ) : (
        <ul className="divide-y divide-[#2E2C26] rounded-2xl border border-[#2E2C26] bg-[#1F1D19]">
          {items.map((item) => <SavedRow item={item} key={item.id} onOpen={onOpen} onRemoved={() => mutate()} />)}
        </ul>
      )}
    </section>
  )
}
