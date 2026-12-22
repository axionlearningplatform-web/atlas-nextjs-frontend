"use client"

import { useParams } from "next/navigation"
import useSWR from "swr"
import { Loader2 } from "lucide-react"

import NextSyllabus from "@/components/syllabus/NextSyllabus"
import fetcher from "@/lib/fetcher"

export default function NextSyllabusPage() {
  const { slug } = useParams()
  const { data: subjects = [] } = useSWR("/api/subjects/", fetcher)
  const subject = subjects.find((item) => item.slug === slug)
  const { data, error } = useSWR(subject ? `/api/questions/syllabus-plan?subject_id=${subject.id}` : null, fetcher, {
    revalidateOnFocus: false,
  })

  return (
    <main className="min-h-[calc(100vh-64px)] bg-ax-page px-6 pb-24 pt-10 text-ax-text md:px-12 lg:px-16">
      <section className="mx-auto w-full max-w-6xl">
        {error ? (
          <p className="mt-10 text-[14px] text-ax-muted">The next syllabus could not be loaded.</p>
        ) : !data ? (
          <div className="mt-16 flex items-center gap-2 text-[14px] text-ax-muted">
            <Loader2 className="size-4 animate-spin" /> Loading
          </div>
        ) : !data.plan ? (
          <p className="mt-10 text-[14px] text-ax-muted">There is no next syllabus set out for this course yet.</p>
        ) : (
          <NextSyllabus plan={data.plan} courseTitle={subject.title || subject.name} tagsHref={`/subjects/${slug}/tags`} />
        )}
      </section>
    </main>
  )
}
