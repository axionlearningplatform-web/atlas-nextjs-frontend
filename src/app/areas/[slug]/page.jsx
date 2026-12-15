"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import useSWR from "swr"
import { ArrowUpRight, BookOpen, Library, Users } from "lucide-react"

import {
  AnnouncementComposer,
  AnnouncementList,
  EmptyState,
  Loading,
  NotAvailable,
  Page,
  Pill,
  SectionTitle,
} from "@/components/org/OrgUI"
import fetcher from "@/lib/fetcher"
import { cn } from "@/lib/utils"

function CourseCard({ course }) {
  const running = course.classes_running
  return (
    <Link
      href={`/subjects/${course.slug}`}
      className="group flex min-h-[230px] flex-col rounded-2xl border border-white/[0.07] bg-white/[0.025] p-7 transition-colors hover:border-[#c8864a]/40 hover:bg-white/[0.035]"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[12px] text-[#7b7067]">{course.code}</p>
          <h3 className="mt-2 font-serif text-[30px] leading-none text-[#eee9e4]">
            {course.year_level ? `Year ${course.year_level}` : course.name}
          </h3>
        </div>
        <ArrowUpRight className="size-4 text-[#5f564f] transition-colors group-hover:text-[#c8864a]" />
      </div>

      <div className="mt-6 flex flex-wrap gap-1.5">
        {course.classes.map((c) => (
          <span
            key={c.id}
            className={cn(
              "rounded-lg border px-2.5 py-1 font-mono text-[12px]",
              c.is_live ? "border-[#c8864a]/20 text-[#e0a46c]" : "border-white/[0.06] text-[#5f564f]"
            )}
          >
            {c.code}
          </span>
        ))}
        {!course.classes.length && <span className="text-[13px] text-[#5f564f]">No classes yet</span>}
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 pt-7 text-[13px] text-[#7b7067]">
        <span className="inline-flex items-center gap-1.5">
          <Library className="size-3.5" /> {course.questions} {course.questions === 1 ? "question" : "questions"}
        </span>
        {running && (
          <span className="inline-flex items-center gap-1.5">
            <Users className="size-3.5" /> {course.students} {course.students === 1 ? "student" : "students"}
          </span>
        )}
        <span className="ml-auto">{running ? <Pill tone="accent">Classes running</Pill> : <Pill tone="quiet">Not running yet</Pill>}</span>
      </div>
    </Link>
  )
}

export default function SubjectAreaPage() {
  const params = useParams()
  const { data, error, isLoading, mutate } = useSWR(`/api/org/areas/${params.slug}/`, fetcher, { revalidateOnFocus: false })

  if (isLoading) return <Loading />
  if (error || !data) return <NotAvailable />

  const targets = data.can_publish
    ? [
        { scope: "area", id: data.area.id, label: `Every year of ${data.area.name}` },
        { scope: "organization", id: data.organization.id, label: `All of ${data.organization.name}` },
      ]
    : []

  return (
    <Page
      eyebrow={`${data.organization.name} · Subject`}
      title={data.area.name}
      subtitle="Each year is its own course, with its own question bank, classes and statistics."
      wide
    >
      <SectionTitle>Courses</SectionTitle>
      {data.courses.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.courses.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>
      ) : (
        <EmptyState icon={BookOpen} title="No courses yet">
          A Head Coordinator adds courses such as &ldquo;Year 11 {data.area.name}&rdquo; in Django Admin.
        </EmptyState>
      )}

      <section className="mt-14">
        <SectionTitle action={<AnnouncementComposer targets={targets} onPosted={mutate} />}>Announcements</SectionTitle>
        <AnnouncementList
          items={[...data.drafts, ...data.announcements]}
          onChanged={mutate}
          empty={`No announcements for ${data.area.name}.`}
        />
      </section>
    </Page>
  )
}
