"use client"

import { useParams } from "next/navigation"
import { useMemo, useState } from "react"
import useSWR from "swr"
import { ChevronDown, ClipboardCheck, Loader2, Search, Trash2 } from "lucide-react"

import SavedAnswer from "@/components/favourites/SavedAnswer"
import { MarkdownMath } from "@/components/MarkdownMath"
import { EmptyState, Loading, NotAvailable, Page, Pill, formatDate, sendJson } from "@/components/org/OrgUI"
import fetcher from "@/lib/fetcher"
import { cn } from "@/lib/utils"

const KIND = { text: "Typed", draw: "Written", photo: "Photo", voice: "Voice", mcq: "Multiple choice" }

function Detail({ slug, row, onChanged }) {
  const { data } = useSWR(`/api/org/subjects/${slug}/tests/${row.id}/`, fetcher, { revalidateOnFocus: false })
  const { data: question } = useSWR(`/api/questions/${row.question.id}/`, fetcher, { revalidateOnFocus: false })
  const [note, setNote] = useState(row.note)
  const [busy, setBusy] = useState(false)

  async function saveNote() {
    setBusy(true)
    await sendJson(`/api/org/subjects/${slug}/tests/${row.id}/note/`, "POST", { note })
    setBusy(false)
    await onChanged()
  }

  async function remove() {
    if (!window.confirm("Delete this saved test for every teacher?")) return
    await sendJson(`/api/org/subjects/${slug}/tests/${row.id}/remove/`, "POST", {})
    await onChanged()
  }

  return (
    <div className="border-t border-[#2E2C26] bg-black/10 px-5 py-6">
      {question?.question_text && (
        <div className="mb-6 rounded-lg border border-[#2E2C26] p-5">
          <MarkdownMath className="text-[15px] leading-relaxed text-[#ECE8DF]">{question.question_text}</MarkdownMath>
        </div>
      )}
      {!data || !question ? <Loader2 className="size-5 animate-spin text-[#8C877A]" /> : <SavedAnswer question={question} saved={data.attempt} />}
      <div className="mt-6 flex flex-wrap items-end gap-3">
        {row.can_edit ? (
          <>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note"
              className="min-h-16 flex-1 rounded-lg border border-[#2E2C26] bg-[#1F1D19] p-3 text-[14px] text-[#ECE8DF] outline-none focus:border-[#8D9AC4]/40"
            />
            <button
              type="button"
              disabled={busy || note === row.note}
              onClick={saveNote}
              className="h-10 rounded-lg border border-[#8D9AC4]/40 px-4 text-[13px] text-[#A7B1D4] disabled:opacity-40"
            >
              Save note
            </button>
          </>
        ) : null}
        {row.can_delete && (
          <button type="button" onClick={remove} className="inline-flex h-10 items-center gap-2 px-3 text-[13px] text-[#89867E] hover:text-[#E5A49B]">
            <Trash2 className="size-4" /> Delete
          </button>
        )}
      </div>
    </div>
  )
}

export default function TestLogPage() {
  const { slug } = useParams()
  const { data, error, isLoading, mutate } = useSWR(`/api/org/subjects/${slug}/tests/`, fetcher, { revalidateOnFocus: false })
  const [open, setOpen] = useState(null)
  const [query, setQuery] = useState("")
  const [mine, setMine] = useState(false)
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (data?.attempts || []).filter(
      (r) => (!mine || r.can_edit) && (!q || `${r.question.text} ${r.note} ${r.author.name}`.toLowerCase().includes(q)),
    )
  }, [data, query, mine])

  if (isLoading) return <Loading />
  if (error || !data) return <NotAvailable />

  return (
    <Page
      eyebrow="Shared with this course's teachers"
      title="Test log"
      wide
    >
      <div className="mb-5 flex flex-wrap items-center gap-4">
        <div className="relative w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#5B5850]" />
          <input
            className="w-full rounded-xl border border-[#433F37] bg-[#1F1D19] py-2.5 pl-9 pr-4 text-[14px] text-[#ECE8DF] outline-none placeholder:text-[#5B5850] focus:border-[#8D9AC4]/50"
            placeholder="Search questions, notes, teachers"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <label className="inline-flex items-center gap-2 text-[13px] text-[#8C877A]">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only mine
        </label>
      </div>

      {!rows.length ? (
        <EmptyState icon={ClipboardCheck} title={data.attempts.length ? "Nothing matches" : "Nothing saved yet"}>
          Open Testing, answer a question, then press Save to Test log.
        </EmptyState>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#2E2C26]">
          {rows.map((r) => (
            <div key={r.id} className="border-t border-[#2E2C26] first:border-t-0">
              <button
                type="button"
                onClick={() => setOpen(open === r.id ? null : r.id)}
                className="grid w-full grid-cols-[1fr_auto] items-center gap-4 px-5 py-4 text-left hover:bg-white/[0.02]"
              >
                <div className="min-w-0">
                  <p className="truncate text-[14px] text-[#ECE8DF]">{r.question.text || `Question ${r.question.id}`}</p>
                  <p className="mt-1 truncate text-[13px] text-[#A39F97]">{r.note || <span className="italic text-[#5B5850]">No note</span>}</p>
                  <p className="mt-1 text-[12px] text-[#8C877A]">
                    {r.author.name} · {formatDate(r.created_at, true)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Pill tone="quiet">{KIND[r.submission_type] || r.submission_type}</Pill>
                  {r.marks_possible != null && r.marks_awarded != null && <Pill tone="accent">{r.marks_awarded}/{r.marks_possible}</Pill>}
                  <ChevronDown className={cn("size-4 text-[#8C877A] transition-transform", open === r.id && "rotate-180")} />
                </div>
              </button>
              {open === r.id && <Detail slug={slug} row={r} onChanged={mutate} />}
            </div>
          ))}
        </div>
      )}
    </Page>
  )
}
