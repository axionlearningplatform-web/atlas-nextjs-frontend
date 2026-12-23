"use client"

import { useCallback, useState } from "react"
import { useParams } from "next/navigation"
import useSWR from "swr"
import { Loader2 } from "lucide-react"

import TeachingCalendar from "@/components/calendar/TeachingCalendar"
import fetcher from "@/lib/fetcher"

export default function TeachingCalendarPage() {
  const { slug } = useParams()
  const { data: subjects = [] } = useSWR("/api/subjects/", fetcher)
  const subject = subjects.find((item) => item.slug === slug)
  const url = subject ? `/api/questions/calendar?subject_id=${subject.id}` : null
  const { data, error, mutate } = useSWR(url, fetcher, { revalidateOnFocus: false, revalidateIfStale: false })
  // A failed save reloads the calendar from the server and starts the board again from it.
  const [version, setVersion] = useState(0)
  const reload = useCallback(async () => {
    await mutate()
    setVersion((v) => v + 1)
  }, [mutate])

  const yearLabel = data?.course?.year_level ? `Year ${data.course.year_level}` : null

  return (
    <main className="min-h-[calc(100vh-64px)] bg-ax-page px-6 pb-24 pt-12 text-ax-text md:px-12 lg:px-16">
      <section className="ax-rise mx-auto w-full max-w-[1500px]">
        <p className="font-mono text-[12.5px] text-ax-muted">{(subject?.title || subject?.name || "Course")} · Syllabus</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <div className="max-w-2xl">
            <h1 className="text-[clamp(1.85rem,2.8vw,2.4rem)] font-semibold leading-[1.1] tracking-[-0.025em]">
              Teaching calendar
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-ax-text-2">
              When each concept is taught, week by week. Terms are the course&apos;s own, so Standard and Accelerated
              classes share this calendar{data ? <> &mdash; {data.terms} terms of {data.weeks} weeks, with exams in week {data.exam_week}.</> : "."}
            </p>
          </div>
          {yearLabel && <p className="text-[13px] text-ax-muted">{yearLabel}</p>}
        </div>
        <div className="mb-2 mt-8 h-px bg-ax-line" />

        {error ? (
          <p className="mt-10 text-[14px] text-ax-muted">The calendar could not be loaded.</p>
        ) : !data ? (
          <div className="mt-16 flex items-center gap-2 text-[14px] text-ax-muted">
            <Loader2 className="size-4 animate-spin" /> Loading the calendar
          </div>
        ) : (
          <TeachingCalendar key={`${subject.id}-${version}`} data={data} subjectId={subject.id} onSaveFailed={reload} />
        )}
      </section>
    </main>
  )
}
