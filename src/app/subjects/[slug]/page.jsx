"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import useSWR from "swr"
import { ArrowUpRight, BarChart3, Layers, Loader2, Plus, Presentation, Search, Users } from "lucide-react"

import { useAuth } from "@/components/authProvider"
import {
  AnnouncementComposer,
  AnnouncementList,
  Button,
  EmptyState,
  Loading,
  NotAvailable,
  Page,
  Pill,
  SectionTitle,
  Stat,
  formatDate,
  sendJson,
} from "@/components/org/OrgUI"
import fetcher from "@/lib/fetcher"

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning,"
  if (hour < 18) return "Good afternoon,"
  return "Good evening,"
}

function ActionCard({ label, title, href, cta }) {
  return (
    <Link
      href={href}
      className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6 transition-colors hover:border-[#c8864a]/35"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#746960]">{label}</p>
      <h2 className="mt-5 font-serif text-[22px] text-[#eee9e4]">{title}</h2>
      <p className="mt-7 text-[15px] font-semibold text-[#c8864a]">{cta}</p>
    </Link>
  )
}

// Students with whole-subject access from before classes existed still get their old page.
function StudentSubjectPage({ slug }) {
  const auth = useAuth()
  const membership = auth.subjectMemberships?.find((item) => item.subject.slug === slug)
  const subjectName = membership?.subject?.title || membership?.subject?.name || "Subject"

  if (auth.isLoading) return <Loading />
  if (!membership) return <NotAvailable />

  return (
    <Page eyebrow={subjectName} title={greeting()} accent={`${auth.username || "there"}.`}>
      <div className="grid gap-5 lg:grid-cols-2">
        <ActionCard cta="Begin session →" href={`/subjects/${slug}/practice`} label="Daily Practice" title="Keep your streak alive." />
        <ActionCard cta="Open →" href={`/subjects/${slug}/progress/favourites`} label="Progress" title="Questions you saved." />
      </div>
    </Page>
  )
}

function ClassCard({ c }) {
  return (
    <Link
      href={`/classes/${c.id}`}
      className="group flex flex-col rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6 transition-colors hover:border-[#c8864a]/40"
    >
      <div className="flex items-start justify-between">
        <p className="font-mono text-[13px] text-[#e0a46c]">{c.code}</p>
        {c.is_live ? (
          <ArrowUpRight className="size-4 text-[#5f564f] group-hover:text-[#c8864a]" />
        ) : (
          <Pill tone="quiet">Not running</Pill>
        )}
      </div>
      <h3 className="mt-3 font-serif text-[21px] text-[#eee9e4]">{c.title}</h3>
      <div className="mt-6 grid gap-1.5 text-[13px] text-[#7b7067]">
        <span className="inline-flex items-center gap-1.5">
          <Users className="size-3.5" /> {c.students} {c.students === 1 ? "student" : "students"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Presentation className="size-3.5" /> {c.teachers.length ? c.teachers.join(", ") : "No teacher yet"}
        </span>
      </div>
    </Link>
  )
}

const field =
  "rounded-xl border border-white/[0.09] bg-[#1b1713] px-4 py-2.5 text-[14px] text-[#eee9e4] outline-none placeholder:text-[#5f564f] focus:border-[#c8864a]/50"

function NewClass({ course }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState("")
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function create(event) {
    event.preventDefault()
    setBusy(true)
    setError("")
    try {
      const data = await sendJson(`/api/org/subjects/${course.slug}/classes/`, "POST", { code, name })
      router.push(`/classes/${data.class.id}/students`)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <Button variant="ghost" onClick={() => setOpen(true)}>
        <Plus className="size-4" /> New class
      </Button>
    )
  }
  return (
    <form onSubmit={create} className="flex flex-wrap items-center gap-2">
      <input autoFocus className={`${field} w-36 font-mono uppercase`} placeholder="M12X2-A" value={code} onChange={(e) => setCode(e.target.value)} />
      <input className={`${field} w-48`} placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
      <Button type="submit" disabled={busy || !code.trim()}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Create
      </Button>
      <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
      {error && <p className="w-full text-[13px] text-[#ffb4ab]">{error}</p>}
    </form>
  )
}

function CourseStudents({ course }) {
  const { data, mutate } = useSWR(`/api/org/subjects/${course.slug}/students/`, fetcher, { revalidateOnFocus: false })
  const [query, setQuery] = useState("")
  const [onlyWaiting, setOnlyWaiting] = useState(false)
  const students = useMemo(() => data?.students || [], [data])
  const waiting = students.filter((s) => !s.classes.length).length
  const shown = students.filter((s) => {
    if (onlyWaiting && s.classes.length) return false
    const q = query.trim().toLowerCase()
    return !q || `${s.user.name} ${s.user.email} ${s.user.username}`.toLowerCase().includes(q)
  })

  async function remove(s) {
    if (!window.confirm(`Take ${s.user.name} off the ${course.title} list? Their classes and work stay.`)) return
    await sendJson(`/api/org/subjects/${course.slug}/students/${s.id}/remove/`, "POST", {})
    await mutate()
  }

  return (
    <section className="mt-14">
      <SectionTitle
        action={
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-[13px] text-[#7b7067]">
              <input type="checkbox" checked={onlyWaiting} onChange={(e) => setOnlyWaiting(e.target.checked)} />
              Only without a class
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#5f564f]" />
              <input className={`${field} w-56 pl-9`} placeholder="Search students" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
        }
      >
        Students in this course · {students.length}
        {!!waiting && <span className="ml-2 text-[#c8864a]">({waiting} without a class)</span>}
      </SectionTitle>
      <p className="-mt-2 mb-4 text-[13px] text-[#6c625a]">
        Everyone who opened Axion from the Canvas course. They can&apos;t use anything until a teacher adds them to a class.
      </p>
      {!data ? (
        <Loader2 className="size-6 animate-spin text-[#8f8982]" />
      ) : !students.length ? (
        <EmptyState icon={Users} title="Nobody yet">
          Students appear here when they open Axion from the linked Canvas course.
        </EmptyState>
      ) : (
        <div className="max-h-[560px] overflow-auto rounded-2xl border border-white/[0.07]">
          <table className="w-full text-left text-[14px]">
            <tbody>
              {shown.map((s) => (
                <tr key={s.id} className="border-t border-white/[0.05] first:border-t-0">
                  <td className="px-5 py-3">
                    <p className="text-[#eee9e4]">{s.user.name}</p>
                    <p className="text-[12px] text-[#6c625a]">{s.user.email || s.user.username}</p>
                  </td>
                  <td className="px-5 py-3">
                    {s.classes.length ? (
                      <div className="flex flex-wrap gap-1.5">
                        {s.classes.map((c) => (
                          <Link key={c.id} href={`/classes/${c.id}/students`}>
                            <Pill tone="accent">{c.code}</Pill>
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <Pill tone="quiet">No class yet</Pill>
                    )}
                  </td>
                  <td className="px-5 py-3 text-[13px] text-[#8f847a]">Joined {formatDate(s.joined_at)}</td>
                  <td className="px-5 py-3 text-right">
                    {data.can_manage && (
                      <button type="button" onClick={() => remove(s)} className="text-[12px] text-[#7b7067] hover:text-[#ffb4ab]">
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function announcementTargets(hub) {
  const targets = []
  if (hub.can_publish) targets.push({ scope: "course", id: hub.course.id, label: `Everyone in ${hub.course.title}` })
  if (hub.can_publish_area) targets.push({ scope: "area", id: hub.area.id, label: `Every year of ${hub.area.name}` })
  if (hub.can_publish_organization) {
    targets.push({ scope: "organization", id: hub.organization.id, label: `All of ${hub.organization.name}` })
  }
  return targets
}

function CourseHub({ hub, mutate }) {
  const stats = hub.statistics
  const course = hub.course
  const noActivity = stats && !stats.answers_30_days

  return (
    <Page
      eyebrow={`${hub.area.name} · ${course.code || "Course"}`}
      title={course.title}
      subtitle={
        course.classes_running
          ? null
          : "Classes for this course are not running yet. Its question bank works already."
      }
      actions={
        <Link
          href={`/areas/${course.stream && !course.stream.single ? course.stream.slug : hub.area.slug}`}
          className="inline-flex items-center gap-2 rounded-xl border border-white/[0.09] px-4 py-2.5 text-[14px] font-semibold text-[#ddd5cd] hover:border-[#c8864a]/40"
        >
          {course.stream && !course.stream.single ? `All years of ${course.stream.name}` : `All of ${hub.area.name}`}
        </Link>
      }
      wide
    >
      {stats && (
        <section className="mb-12">
          <SectionTitle>Last 30 days</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Classes running" value={stats.classes} />
            <Stat label="Students" value={stats.students} />
            <Stat label="Answers" value={stats.answers_30_days} />
            <Stat label="Average mark" value={stats.average_30_days === null ? null : `${stats.average_30_days}%`} hint="Marked answers only" />
          </div>
          {noActivity && (
            <p className="mt-4 inline-flex items-center gap-2 text-[13px] text-[#6c625a]">
              <BarChart3 className="size-3.5" /> Numbers appear once students in these classes start answering questions.
            </p>
          )}
        </section>
      )}

      <section>
        <SectionTitle action={hub.can_manage && course.classes_running ? <NewClass course={course} /> : null}>Classes</SectionTitle>
        {hub.classes.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {hub.classes.map((c) => (
              <ClassCard key={c.id} c={c} />
            ))}
          </div>
        ) : (
          <EmptyState icon={Layers} title="No classes yet">
            {course.classes_running
              ? hub.can_manage
                ? "Make the first one with New class, then add students from the list below."
                : "A coordinator for this course makes its classes."
              : "Classes appear here once this course is running. A Head Coordinator switches it on in Django Admin."}
          </EmptyState>
        )}
      </section>

      {(hub.can_manage || !!hub.classes.length) && <CourseStudents course={course} />}

      <section className="mt-14">
        <SectionTitle action={<AnnouncementComposer targets={announcementTargets(hub)} onPosted={mutate} />}>
          Announcements
        </SectionTitle>
        <AnnouncementList items={[...hub.drafts, ...hub.announcements]} onChanged={mutate} empty="No announcements for this course." />
      </section>
    </Page>
  )
}

export default function SubjectHomePage() {
  const params = useParams()
  const { data, error, isLoading, mutate } = useSWR(`/api/org/subjects/${params.slug}/`, fetcher, { revalidateOnFocus: false })

  if (isLoading) return <Loading />
  if (error || !data) return <StudentSubjectPage slug={params.slug} />
  return <CourseHub hub={data} mutate={mutate} />
}
