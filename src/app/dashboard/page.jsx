"use client"

import Link from "next/link"
import useSWR from "swr"
import { ArrowUpRight, BookOpen, GraduationCap, Layers, Presentation } from "lucide-react"

import { useAuth } from "@/components/authProvider"
import { AnnouncementList, EmptyState, Loading, SectionTitle, useOrgMe } from "@/components/org/OrgUI"
import fetcher from "@/lib/fetcher"
import { courseSummary, subjectMark } from "@/lib/subjectMarks"

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning,"
  if (hour < 18) return "Good afternoon,"
  return "Good evening,"
}

function Card({ href, mark, eyebrow, title, detail }) {
  return (
    <Link
      href={href}
      className="group relative flex min-h-[168px] flex-col rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6 transition-colors hover:border-[#c8864a]/40 hover:bg-white/[0.035]"
    >
      <div className="flex items-start justify-between">
        <span className="flex size-11 items-center justify-center rounded-xl border border-[#c8864a]/15 bg-[#c8864a]/[0.07] font-serif text-[17px] text-[#e0a46c]">
          {mark}
        </span>
        <ArrowUpRight className="size-4 text-[#5f564f] transition-colors group-hover:text-[#c8864a]" />
      </div>
      <p className="mt-auto pt-6 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7b7067]">{eyebrow}</p>
      <h3 className="mt-1.5 font-serif text-[22px] leading-tight text-[#eee9e4]">{title}</h3>
      {detail && <p className="mt-1 text-[13px] text-[#7b7067]">{detail}</p>}
    </Link>
  )
}

function Section({ icon: Icon, title, children }) {
  return (
    <section className="mt-12">
      <SectionTitle>
        <span className="inline-flex items-center gap-2">
          <Icon className="size-3.5" /> {title}
        </span>
      </SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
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

  return (
    <main className="min-h-[calc(100vh-64px)] bg-[#16130f] px-6 py-14 text-[#eee9e4] md:px-12 lg:px-16">
      <section className="mx-auto w-full max-w-6xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#c8864a]/60">
          My Axion{organisation ? ` · ${organisation}` : ""}
          {me?.head_coordinator ? " · Head Coordinator" : ""}
        </p>
        <h1 className="mt-5 font-serif text-[clamp(2.6rem,4.6vw,4.4rem)] font-medium leading-[1] text-[#eee9e4]">
          {greeting()}
          <span className="block italic text-[#c8864a]">{auth.username || "there"}.</span>
        </h1>

        {!!waiting.length && (
          <div className="mt-14 rounded-2xl border border-[#c8864a]/25 bg-[#c8864a]/[0.06] p-6">
            <p className="font-serif text-[20px] text-[#eee9e4]">You&apos;re signed up. Your class is on its way.</p>
            <p className="mt-2 text-[14px] leading-relaxed text-[#a99d92]">
              You joined {waiting.map((w) => w.title).join(", ")} from Canvas. Your teacher will add you to your class
              soon, and it will appear here.
            </p>
          </div>
        )}

        {nothing && !waiting.length && (
          <EmptyState icon={GraduationCap} title="You are not in any class yet" className="mt-14">
            Your teacher adds you with your email address, or you join automatically when you open Axion from your Canvas
            course.
          </EmptyState>
        )}

        {!!learning.length && (
          <Section icon={GraduationCap} title="Your classes">
            {learning.map((c) => (
              <Card
                key={c.id}
                href={`/classes/${c.id}`}
                mark={subjectMark(c.course)}
                eyebrow={c.code}
                title={c.course.name}
                detail={c.course.title}
              />
            ))}
          </Section>
        )}

        {!!teaching.length && (
          <Section icon={Presentation} title="Classes you teach">
            {teaching.map((c) => (
              <Card
                key={c.id}
                href={`/classes/${c.id}`}
                mark={subjectMark(c.course)}
                eyebrow={c.code}
                title={c.title}
                detail={c.course.title}
              />
            ))}
          </Section>
        )}

        {!!areas.length && (
          <Section icon={Layers} title={me?.head_coordinator ? "Subjects" : "Subjects you work on"}>
            {areas.map((area) => (
              <Card
                key={area.id}
                href={`/areas/${area.slug}`}
                mark={subjectMark(area)}
                eyebrow={courseSummary(area)}
                title={area.name}
              />
            ))}
          </Section>
        )}

        {!!other.length && (
          <Section icon={BookOpen} title="Other subjects">
            {other.map((m) => (
              <Card
                key={m.subject.id}
                href={`/subjects/${m.subject.slug}`}
                mark={subjectMark(m.subject)}
                eyebrow="Whole course"
                title={m.subject.title || m.subject.name}
              />
            ))}
          </Section>
        )}

        {!nothing && (
          <section className="mt-14">
            <SectionTitle>Announcements</SectionTitle>
            <AnnouncementList items={announcements} empty="Nothing new from your classes." onChanged={mutate} />
          </section>
        )}
      </section>
    </main>
  )
}
