"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import useSWR from "swr"
import { BookOpen, ChevronRight } from "lucide-react"

import {
  AnnouncementComposer,
  AnnouncementList,
  EmptyState,
  Loading,
  NotAvailable,
  Page,
  SectionTitle,
  StatusDot,
} from "@/components/org/OrgUI"
import SubjectFigure from "@/components/org/SubjectFigure"
import fetcher from "@/lib/fetcher"

function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`
}

// One course as a row: its code, its name, what it holds, and whether classes are running.
function CourseRow({ course }) {
  const running = course.classes_running
  const classes = course.classes || []
  const live = classes.filter((c) => c.is_live)
  return (
    <Link
      href={`/subjects/${course.slug}`}
      className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 border-t border-[#2E2C26] px-6 py-5 transition-colors first:border-t-0 hover:bg-[#24221E] md:grid-cols-[92px_minmax(0,1fr)_150px_120px_130px_20px]"
    >
      <span className="hidden font-mono text-[12.5px] text-[#8C877A] md:block">{course.code || "—"}</span>
      <span className="min-w-0">
        <span className="block truncate text-[16.5px] text-[#ECE8DF]">{course.title || course.name}</span>
        {!!classes.length && (
          <span className="mt-0.5 block truncate font-mono text-[12px] text-[#8C877A]" title={classes.map((c) => c.code).join(", ")}>
            {classes.map((c) => c.code).join(" · ")}
          </span>
        )}
      </span>
      <span className="hidden text-[14px] text-[#ADA898] md:block">
        {classes.length ? plural(classes.length, "class", "classes") : "No classes"}
        {running && !!course.students && <span className="text-[#8C877A]"> · {plural(course.students, "student")}</span>}
      </span>
      <span className="hidden text-[14px] tabular-nums text-[#ADA898] md:block">{plural(course.questions, "question")}</span>
      <span className="justify-self-end md:justify-self-start">
        <StatusDot tone={running ? "on" : "off"}>{running ? (live.length ? `${live.length} running` : "Running") : "Not running"}</StatusDot>
      </span>
      <ChevronRight className="hidden size-4 text-[#5B5850] transition-colors group-hover:text-[#ECE8DF] md:block" strokeWidth={1.6} />
    </Link>
  )
}

// "Mathematics Extension 1" inside Mathematics reads as "Extension 1"; the subject's own courses get their year.
function groupLabel(stream, area) {
  if (stream.id === area.id) {
    const years = [...new Set(stream.courses.map((c) => c.year_level).filter(Boolean))]
    return years.length === 1 ? `Year ${years[0]}` : "Courses"
  }
  const short = stream.name.startsWith(area.name) ? stream.name.slice(area.name.length).trim() : ""
  return short || stream.name
}

function CourseGroups({ streams, area }) {
  const nested = streams.some((stream) => stream.id !== area.id)
  if (!nested) {
    return (
      <div className="overflow-hidden rounded-2xl border border-[#2E2C26] bg-[#1F1D19]">
        {streams.flatMap((stream) => stream.courses).map((course) => (
          <CourseRow key={course.id} course={course} />
        ))}
      </div>
    )
  }
  return (
    <div className="grid gap-10">
      {streams.map((stream) => (
        <section key={stream.id}>
          <div className="mb-3 flex items-center gap-4">
            <h3 className="shrink-0 text-[17px] text-[#ADA898]">{groupLabel(stream, area)}</h3>
            <span className="h-px flex-1 bg-[#2E2C26]" />
          </div>
          <div className="overflow-hidden rounded-2xl border border-[#2E2C26] bg-[#1F1D19]">
            {stream.courses.map((course) => (
              <CourseRow key={course.id} course={course} />
            ))}
          </div>
        </section>
      ))}
    </div>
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
  const running = data.courses.filter((c) => c.classes_running).length

  return (
    <Page
      eyebrow={`${data.organization.name} · Subject · ${plural(data.courses.length, "course")}`}
      title={data.area.name}
      aside={<SubjectFigure subject={data.area} lit className="h-[150px]" />}
      wide
    >
      <section>
        <SectionTitle action={<span className="text-[14px] text-[#8C877A]">{running ? `${running} running` : "None running yet"}</span>}>
          Courses
        </SectionTitle>
        {data.courses.length ? (
          <CourseGroups streams={data.streams} area={data.area} />
        ) : (
          <EmptyState icon={BookOpen} title="No courses yet">
            A Head Coordinator adds courses such as &ldquo;Year 11 {data.area.name}&rdquo; in Django Admin.
          </EmptyState>
        )}
      </section>

      <section className="mt-16">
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
