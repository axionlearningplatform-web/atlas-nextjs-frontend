"use client"

import Link from "next/link"
import useSWR from "swr"
import { ArrowUpRight, GraduationCap } from "lucide-react"

import { useAuth } from "@/components/authProvider"
import { AnnouncementList, EmptyState, Loading, SectionTitle, StatusDot, useOrgMe } from "@/components/org/OrgUI"
import SubjectFigure, { subjectCode } from "@/components/org/SubjectFigure"
import fetcher from "@/lib/fetcher"
import { compactSubjectName, courseSummary, yearLabel } from "@/lib/subjectMarks"

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning,"
  if (hour < 18) return "Good afternoon,"
  return "Good evening,"
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"]

function counted(n, one, many = `${one}s`) {
  return `${WORDS[n] ?? n} ${n === 1 ? one : many}`
}

function capitalise(text) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// A short line under the greeting that says what is here, in words rather than a dashboard of numbers.
function summary({ areas, teaching, learning, waiting }) {
  if (areas.length) {
    const courses = areas.reduce((sum, area) => sum + area.courses.length, 0)
    const running = areas.reduce((sum, area) => sum + area.courses.filter((c) => c.classes_running).length, 0)
    const parts = [`${capitalise(counted(areas.length, "subject"))} and ${counted(courses, "course")}.`]
    parts.push(running ? `${capitalise(counted(running, "course"))} ${running === 1 ? "is" : "are"} running classes.` : "No course is running classes yet.")
    if (teaching.length) parts.push(`You teach ${counted(teaching.length, "class", "classes")}.`)
    return parts.join(" ")
  }
  if (teaching.length) return `You teach ${counted(teaching.length, "class", "classes")}.`
  if (learning.length) return null
  if (waiting.length) return "Your class is on its way."
  return null
}

function today() {
  return new Date().toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long" })
}

// A subject or class: a small line drawing, a code, the name and one quiet line of detail.
function Card({ href, subject, code, title, detail, footer }) {
  return (
    <Link
      href={href}
      className="group flex min-h-[236px] flex-col rounded-2xl border border-ax-line bg-ax-surface p-7 transition-[border-color,background-color] duration-200 hover:border-ax-line-strong hover:bg-ax-surface-2"
    >
      <CardHead subject={subject} code={code} />
      <h3 className="mt-auto pt-8 text-[24px] font-semibold leading-[1.08] tracking-[-0.01em] text-ax-text">{title}</h3>
      {detail && <p className="mt-1.5 text-[14.5px] text-ax-text-2">{detail}</p>}
      {footer && <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-ax-line pt-4 text-[13.5px] text-ax-muted">{footer}</div>}
    </Link>
  )
}

function CardHead({ subject, code }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <SubjectFigure subject={subject} />
      <span className="flex items-center gap-2 font-mono text-[12px] text-ax-muted">
        {code}
        <ArrowUpRight className="size-3.5 text-ax-faint-2 transition-colors group-hover:text-ax-peri-soft" strokeWidth={1.6} />
      </span>
    </div>
  )
}

// Short course names for the hover links, so a subject with many tracks still fits on two lines:
// "Year 10", or "Ext 1 · Y12" when the subject has several tracks.
function shortCourse(course, area) {
  if (course.stream && course.stream.name !== area.name) {
    // "Maths Ext 1" -> "Ext 1"; a track named after its year ("Year 10 Mathematics") is just "Year 10".
    const track = compactSubjectName(course.stream.name).replace(/^Maths\s+/, "").replace(area.name, "").replace(/Year \d+/, "").trim()
    if (!track) return yearLabel(course) || course.name
    return course.year_level ? `${track} · Y${course.year_level}` : track
  }
  return yearLabel(course) || course.name
}

// Tracks in the order they first appear, each one's years from youngest up.
function orderedCourses(area) {
  const first = new Map()
  area.courses.forEach((course, index) => {
    const key = course.stream?.name || ""
    if (!first.has(key)) first.set(key, index)
  })
  return [...area.courses].sort((a, b) =>
    first.get(a.stream?.name || "") - first.get(b.stream?.name || "") || (a.year_level || 0) - (b.year_level || 0))
}

// A subject: the whole card opens the subject, and hovering it swaps the detail and status lines for
// its courses so you can go straight into one year. The courses sit over that area rather than
// adding height, so every card stays the same size. Touch screens, which cannot hover, always show them.
function SubjectCard({ area }) {
  const running = area.courses.filter((c) => c.classes_running).length
  // "Year 10 · Adv · Ext 1 · Ext 2" rather than repeating the subject's name in every track.
  const summary = courseSummary(area)
    .split(" · ")
    .map((name) => name.replace(/^Maths\s+/, "").replace(new RegExp(`\\s+${area.name}$`), ""))
    .join(" · ")
  const shown = "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto [@media(hover:none)]:opacity-100 [@media(hover:none)]:pointer-events-auto"
  const hidden = "group-hover:opacity-0 group-focus-within:opacity-0 [@media(hover:none)]:opacity-0"
  return (
    <div className="group relative flex min-h-[236px] flex-col rounded-2xl border border-ax-line bg-ax-surface p-7 transition-[border-color,background-color] duration-200 hover:border-ax-line-strong hover:bg-ax-surface-2">
      <Link href={`/areas/${area.slug}`} className="absolute inset-0 rounded-2xl" aria-label={`Open ${area.name}`} />
      <CardHead subject={area} code={subjectCode(area)} />
      <h3 className="mt-auto pt-8 text-[24px] font-semibold leading-[1.08] tracking-[-0.01em] text-ax-text">{area.name}</h3>
      <div className="relative mt-1.5">
        <div className={`transition-opacity duration-200 ${hidden}`}>
          <p className="truncate text-[14.5px] text-ax-text-2" title={summary}>{summary}</p>
          <div className="mt-6 flex items-center gap-x-4 whitespace-nowrap border-t border-ax-line pt-4 text-[13.5px] text-ax-muted">
            <span>{area.courses.length} {area.courses.length === 1 ? "course" : "courses"}</span>
            <span className="ml-auto">
              <StatusDot tone={running ? "on" : "off"}>{running ? `${running} running` : "Not running"}</StatusDot>
            </span>
          </div>
        </div>
        <div className={`absolute inset-x-0 bottom-0 flex flex-wrap content-end gap-1.5 transition-opacity duration-200 ${shown}`}>
          {orderedCourses(area).map((course) => (
            <Link
              key={course.id}
              href={`/subjects/${course.slug}`}
              title={course.title || course.name}
              className="rounded-full border border-ax-line-strong bg-ax-surface-2 px-2.5 py-1 text-[12.5px] text-ax-text-2 transition-colors hover:border-ax-peri/60 hover:text-ax-text focus-visible:border-ax-peri/60 focus-visible:text-ax-text focus-visible:outline-none"
            >
              {shortCourse(course, area)}
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}

function Section({ title, count, children }) {
  return (
    <section className="mt-16">
      <SectionTitle count={count}>{title}</SectionTitle>
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">{children}</div>
    </section>
  )
}

export default function DashboardPage() {
  const auth = useAuth()
  const { data: me, isLoading } = useOrgMe()
  const { data: inbox, mutate } = useSWR(auth.isAuthenticated ? "/api/org/announcements/" : null, fetcher, {
    revalidateOnFocus: false,
  })

  if (auth.isLoading || (isLoading && !me)) return <Loading />

  const areas = me?.areas || []
  const teaching = me?.teaching || []
  const learning = me?.learning || []
  const waiting = me?.waiting || []
  const covered = new Set([
    ...(me?.subjects || []).map((s) => s.slug),
    ...teaching.map((c) => c.course.slug),
    ...learning.map((c) => c.course.slug),
  ])
  // Older course-wide access that no class or hub covers yet.
  const other = (auth.subjectMemberships || []).filter((m) => !covered.has(m.subject.slug))
  const nothing = !areas.length && !teaching.length && !learning.length && !other.length
  const announcements = (inbox?.announcements || []).slice(0, 4)
  const organisation = me?.organizations?.[0]?.name
  const role = me?.head_coordinator ? "Head Coordinator" : teaching.length ? "Teacher" : learning.length ? "Student" : null

  return (
    <main className="min-h-[calc(100vh-64px)] bg-ax-page px-6 pb-20 pt-14 text-ax-text md:px-12 lg:px-16">
      <section className="ax-rise mx-auto w-full max-w-6xl">
        <p className="font-mono text-[12.5px] text-ax-muted" suppressHydrationWarning>
          {today()}
          {organisation ? ` · ${organisation}` : ""}
          {role ? ` · ${role}` : ""}
        </p>
        <h1 className="mt-4 text-[clamp(2.1rem,3.6vw,3rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-ax-text" suppressHydrationWarning>
          {greeting()} <span className="bg-gradient-to-r from-ax-peri-deep via-ax-peri-soft to-ax-peri-4 bg-clip-text text-transparent">{auth.username || "there"}.</span>
        </h1>
        {summary({ areas, teaching, learning, waiting }) && (
          <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-ax-text-2">{summary({ areas, teaching, learning, waiting })}</p>
        )}

        {!!waiting.length && (
          <div className="mt-12 flex gap-4 rounded-2xl border border-ax-line bg-ax-surface p-6">
            <span className="mt-2.5 size-2 shrink-0 rounded-full bg-ax-mark" aria-hidden />
            <div>
              <p className="text-[17px] text-ax-text font-semibold">You&apos;re signed up. Your class is on its way.</p>
              <p className="mt-1.5 max-w-2xl text-[14.5px] leading-relaxed text-ax-text-2">
                You joined {waiting.map((w) => w.title).join(", ")} from Canvas. Your teacher will add you to your class
                soon, and it will appear here.
              </p>
            </div>
          </div>
        )}

        {nothing && !waiting.length && (
          <EmptyState icon={GraduationCap} title="You are not in any class yet" className="mt-14">
            Your teacher adds you with your email address, or you join automatically when you open Atlas from your Canvas
            course.
          </EmptyState>
        )}

        {!!learning.length && (
          <Section title="Your classes">
            {learning.map((c) => (
              <Card
                key={c.id}
                href={`/classes/${c.id}`}
                subject={c.course}
                code={c.code}
                title={compactSubjectName(c.course.name)}
                detail={c.course.title}
              />
            ))}
          </Section>
        )}

        {!!teaching.length && (
          <Section title="Classes you teach" count={teaching.length}>
            {teaching.map((c) => (
              <Card
                key={c.id}
                href={`/classes/${c.id}`}
                subject={c.course}
                code={c.code}
                title={c.title}
                detail={c.course.title}
                footer={<StatusDot tone={c.is_live ? "on" : "off"}>{c.is_live ? "Running" : "Not running"}</StatusDot>}
              />
            ))}
          </Section>
        )}

        {!!areas.length && (
          <Section title={me?.head_coordinator ? "Subjects" : "Subjects you work on"}>
            {areas.map((area) => <SubjectCard key={area.id} area={area} />)}
          </Section>
        )}

        {!!other.length && (
          <Section title="Other subjects">
            {other.map((m) => (
              <Card
                key={m.subject.id}
                href={`/subjects/${m.subject.slug}`}
                subject={m.subject}
                code={yearLabel(m.subject) || "Course"}
                title={compactSubjectName(m.subject.title || m.subject.name)}
                detail="Whole course"
              />
            ))}
          </Section>
        )}

        {!nothing && (
          <section className="mt-16">
            <SectionTitle>Announcements</SectionTitle>
            <AnnouncementList items={announcements} empty="Nothing new from your classes." onChanged={mutate} />
          </section>
        )}
      </section>
    </main>
  )
}
