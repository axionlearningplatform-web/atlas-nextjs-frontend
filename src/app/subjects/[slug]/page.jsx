"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import useSWR from "swr"
import { ArrowUpRight, BarChart3, Layers, Loader2, Plus, Search, Users } from "lucide-react"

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
  StatRow,
  StreamPicker,
  formatDate,
  sendJson,
  streamLabel,
  useOrgMe,
} from "@/components/org/OrgUI"
import StudentHome from "@/components/org/StudentHome"
import { cn } from "@/lib/utils"
import fetcher from "@/lib/fetcher"

// Students with whole-subject access from before classes existed still get their old page.
function StudentSubjectPage({ slug }) {
  const auth = useAuth()
  const membership = auth.subjectMemberships?.find((item) => item.subject.slug === slug)

  if (auth.isLoading) return <Loading />
  if (!membership) return <NotAvailable />

  return (
    <StudentHome
      subject={membership.subject}
      courseTitle={membership.subject?.title || membership.subject?.name || "Subject"}
      practiceHref={`/subjects/${slug}/practice`}
      progressHref={`/subjects/${slug}/progress/favourites`}
    />
  )
}

function ClassCard({ c, canManage }) {
  return (
    <div className="group relative flex flex-col rounded-2xl border border-ax-line bg-ax-surface p-6 transition-colors hover:border-ax-line-strong">
      <Link href={`/classes/${c.id}`} className="absolute inset-0 rounded-2xl" aria-label={`Open ${c.code}`} />
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-[13px] text-ax-peri-soft">
          {c.code}
          <span className="ml-2.5 font-sans text-[12px] text-ax-muted">{streamLabel(c.stream)}</span>
        </p>
        {c.is_live ? (
          <ArrowUpRight className="size-4 text-ax-faint-2 transition-colors group-hover:text-ax-peri-soft" strokeWidth={1.6} />
        ) : (
          <Pill tone="quiet">Not running</Pill>
        )}
      </div>
      <h3 className="mt-2 text-[19px] leading-tight text-ax-text font-semibold">{c.title}</h3>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-1.5 border-t border-ax-line pt-4 text-[13.5px] text-ax-muted">
        <span className="inline-flex items-center gap-1.5">
          <Users className="size-3.5" strokeWidth={1.6} /> {c.students} {c.students === 1 ? "student" : "students"}
        </span>
        {c.teachers.length ? (
          <span className="truncate">{c.teachers.join(", ")}</span>
        ) : (
          <span>
            No teacher yet
            {canManage && (
              <>
                {" · "}
                <Link href={`/classes/${c.id}/students`} className="relative z-10 text-ax-peri-soft hover:text-ax-peri-4">
                  Assign
                </Link>
              </>
            )}
          </span>
        )}
      </div>
    </div>
  )
}

const field =
  "rounded-xl border border-ax-line bg-ax-page px-4 py-2.5 text-[14px] text-ax-text outline-none transition-colors placeholder:text-ax-faint focus:border-ax-peri/60"

function NewClass({ course }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState("")
  const [name, setName] = useState("")
  const [stream, setStream] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function create(event) {
    event.preventDefault()
    setBusy(true)
    setError("")
    try {
      const data = await sendJson(`/api/org/subjects/${course.slug}/classes/`, "POST", { code, name, stream })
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
      <input autoFocus className={`${field} w-36 font-mono`} placeholder="M12X2-A" value={code} onChange={(e) => setCode(e.target.value)} />
      <input className={`${field} w-48`} placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
      <StreamPicker value={stream} onChange={setStream} />
      <Button type="submit" disabled={busy || !code.trim() || !stream} title={stream ? undefined : "Choose Standard or Accelerated"}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Create
      </Button>
      <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
      {error && <p className="w-full text-[13px] text-ax-bad">{error}</p>}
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
    <section className="mt-16">
      <SectionTitle
        action={
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-[13.5px] text-ax-text-2">
              <input type="checkbox" checked={onlyWaiting} onChange={(e) => setOnlyWaiting(e.target.checked)} />
              Only without a class
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ax-faint-2" />
              <input className={`${field} w-56 pl-9`} placeholder="Search students" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
        }
      >
        <span>
          Students in this course <span className="ml-1 font-sans text-[14px] tabular-nums text-ax-muted">{students.length}</span>
        </span>
      </SectionTitle>
      <p className="-mt-3 mb-5 max-w-3xl text-[14px] leading-relaxed text-ax-muted">
        Joined from Canvas. They start once added to a class.
        {!!waiting && <span className="text-ax-peri-soft"> {waiting} {waiting === 1 ? "is" : "are"} waiting for a class.</span>}
      </p>
      {!data ? (
        <Loader2 className="size-5 animate-spin text-ax-muted" />
      ) : !students.length ? (
        <EmptyState icon={Users} title="Nobody yet">
          Students appear here when they open Atlas from the linked Canvas course.
        </EmptyState>
      ) : (
        <div className="max-h-[560px] overflow-auto rounded-2xl border border-ax-line bg-ax-surface">
          <table className="w-full text-left text-[14px]">
            <tbody>
              {shown.map((s) => (
                <tr key={s.id} className="border-t border-ax-line first:border-t-0">
                  <td className="px-5 py-3">
                    <p className="text-ax-text">{s.user.name}</p>
                    <p className="text-[12.5px] text-ax-muted">{s.user.email || s.user.username}</p>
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
                  <td className="px-5 py-3 text-[13px] text-ax-muted">Joined {formatDate(s.joined_at)}</td>
                  <td className="px-5 py-3 text-right">
                    {data.can_manage && (
                      <button type="button" onClick={() => remove(s)} className="text-[13px] text-ax-muted hover:text-ax-bad">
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

// Other years of the same track ("Year 11 | Year 12"), for moving sideways without going up a level.
function YearSwitch({ course }) {
  const { data: me } = useOrgMe()
  const siblings = (me?.subjects || [])
    .filter((c) => c.stream?.id === course.stream?.id && c.year_level)
    .sort((a, b) => a.year_level - b.year_level)
  if (siblings.length < 2) return null
  return (
    <div className="inline-flex rounded-xl border border-ax-line bg-ax-surface p-1">
      {siblings.map((c) => (
        <Link
          key={c.id}
          href={`/subjects/${c.slug}`}
          className={cn(
            "rounded-lg px-3.5 py-1.5 text-[13.5px] transition-colors",
            c.slug === course.slug ? "bg-ax-raised-2 text-ax-text" : "text-ax-muted hover:text-ax-text"
          )}
        >
          Year {c.year_level}
        </Link>
      ))}
    </div>
  )
}

function CourseHub({ hub, mutate }) {
  const stats = hub.statistics
  const course = hub.course
  const noActivity = stats && !stats.answers_30_days

  return (
    <Page
      eyebrow={`${course.code ? `${course.code} · ` : ""}${hub.area.name} · Course`}
      title={course.title}
      subtitle={course.classes_running ? null : "Classes for this course are not running yet. Its question bank works already."}
      aside={<YearSwitch course={course} />}
      wide
    >
      {stats && (
        <section className="mb-16">
          <SectionTitle action={noActivity ? <span className="text-[13.5px] text-ax-muted">Numbers fill in as students answer questions</span> : null}>
            Last 30 days
          </SectionTitle>
          <StatRow
            items={[
              { label: "Classes running", value: stats.classes, accent: !!stats.classes },
              { label: "Students", value: stats.students },
              { label: "Answers", value: stats.answers_30_days },
              { label: "Average mark", value: stats.average_30_days === null ? null : `${stats.average_30_days}%`, hint: "Marked answers only" },
            ]}
          />
          {noActivity && (
            <p className="mt-4 inline-flex items-center gap-2 text-[13px] text-ax-muted sm:hidden">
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
              <ClassCard key={c.id} c={c} canManage={hub.can_manage} />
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

      <section className="mt-16">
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
