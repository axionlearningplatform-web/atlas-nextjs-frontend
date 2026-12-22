"use client"

// On Syllabus tags: a slim card when the course has its next syllabus set out. "Hide" tucks it away into a
// small link (remembered on this device), since it is only needed now and then, for reference.

import Link from "next/link"
import { useCallback, useSyncExternalStore } from "react"
import useSWR from "swr"
import { ArrowRight, GitCompareArrows, X } from "lucide-react"

import fetcher from "@/lib/fetcher"

const EVENT = "atlas-next-syllabus"

function useHidden(key) {
  const subscribe = useCallback((notify) => {
    window.addEventListener("storage", notify)
    window.addEventListener(EVENT, notify)
    return () => {
      window.removeEventListener("storage", notify)
      window.removeEventListener(EVENT, notify)
    }
  }, [])
  const hidden = useSyncExternalStore(subscribe, () => window.localStorage.getItem(key) === "1", () => true)
  const setHidden = useCallback(
    (value) => {
      if (value) window.localStorage.setItem(key, "1")
      else window.localStorage.removeItem(key)
      window.dispatchEvent(new Event(EVENT))
    },
    [key]
  )
  return [hidden, setHidden]
}

export default function NextSyllabusBanner({ subject }) {
  const { data } = useSWR(`/api/questions/syllabus-plan?subject_id=${subject.id}`, fetcher, { revalidateOnFocus: false })
  const [hidden, setHidden] = useHidden(`atlas.nextSyllabus.hidden.${subject.id}`)
  const plan = data?.plan
  if (!plan) return null
  const href = `/subjects/${subject.slug}/tags/next`

  if (hidden) {
    return (
      <div className="-mt-6 flex justify-end">
        <Link
          href={href}
          onClick={() => setHidden(false)}
          className="inline-flex items-center gap-1.5 text-[12.5px] text-ax-muted transition-colors hover:text-ax-text"
        >
          <GitCompareArrows className="size-3.5" /> Next syllabus
        </Link>
      </div>
    )
  }

  const s = plan.summary
  return (
    <div className="ax-fade flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-ax-line bg-ax-surface px-5 py-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-ax-line text-ax-peri-soft">
        <GitCompareArrows className="size-[18px]" strokeWidth={1.6} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] text-ax-text">
          {plan.name} is set out <span className="text-ax-muted">· reference only</span>
        </p>
        <p className="mt-0.5 text-[13px] text-ax-muted">
          {s.next_concepts} concepts · {s.statuses.new} new · {s.carried} carried over · {s.removed} not carried over
        </p>
      </div>
      <Link
        href={href}
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-ax-line-strong px-3.5 text-[13.5px] text-ax-text transition-colors hover:bg-ax-raised"
      >
        View <ArrowRight className="size-3.5" />
      </Link>
      <button
        type="button"
        onClick={() => setHidden(true)}
        title="Hide (a small link stays at the top)"
        aria-label="Hide"
        className="grid size-8 place-items-center rounded-lg text-ax-faint transition-colors hover:bg-ax-tint/[0.05] hover:text-ax-text"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}
