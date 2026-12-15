"use client"

import Link from "next/link"
import { BarChart3, CalendarDays, ClipboardList, Megaphone, Users } from "lucide-react"

import { useAuth } from "@/components/authProvider"
import ClassFrame from "@/components/org/ClassFrame"
import { AnnouncementComposer, AnnouncementList, Page, SectionTitle, Stat } from "@/components/org/OrgUI"

function Tile({ href, icon: Icon, label, title, cta }) {
  return (
    <Link
      href={href}
      className="group flex flex-col rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6 transition-colors hover:border-[#c8864a]/40"
    >
      <span className="flex size-10 items-center justify-center rounded-xl bg-[#c8864a]/[0.08] text-[#e0a46c]">
        <Icon className="size-[18px]" />
      </span>
      <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7b7067]">{label}</p>
      <h3 className="mt-1.5 font-serif text-[21px] leading-snug text-[#eee9e4]">{title}</h3>
      <p className="mt-5 text-[14px] font-semibold text-[#c8864a]">{cta}</p>
    </Link>
  )
}

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning,"
  if (hour < 18) return "Good afternoon,"
  return "Good evening,"
}

function TeacherOverview({ cls, mutate }) {
  const base = `/classes/${cls.id}`
  return (
    <Page
      eyebrow={`${cls.course.area.name} · ${cls.course.title}`}
      title={cls.code}
      subtitle={cls.teachers.length ? `Taught by ${cls.teachers.join(", ")}` : "No teacher assigned yet."}
      actions={<AnnouncementComposer targets={[{ scope: "class", id: cls.id, label: cls.code }]} onPosted={mutate} />}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Students" value={cls.students} />
        <Stat label="Teachers" value={cls.teachers.length} />
        <Stat label="Announcements" value={cls.announcements.length} />
        <Stat label="Status" value={cls.is_live ? "Live" : "Paused"} />
      </div>
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        <Tile href={`${base}/students`} icon={Users} label="Students" title="Who is in this class" cta="Manage →" />
        <Tile href={`${base}/statistics`} icon={BarChart3} label="Statistics" title="How the class is going" cta="Open →" />
        <Tile href={`${base}/prescriptions`} icon={ClipboardList} label="Prescriptions" title="Question sets" cta="Open →" />
      </div>
      <section className="mt-14">
        <SectionTitle>Announcements</SectionTitle>
        <AnnouncementList items={cls.announcements} onChanged={mutate} empty="Nothing posted to this class yet." />
      </section>
    </Page>
  )
}

function StudentOverview({ cls, mutate }) {
  const auth = useAuth()
  const base = `/classes/${cls.id}`
  return (
    <Page eyebrow={`${cls.course.title} · ${cls.code}`} title={greeting()} accent={`${auth.username || "there"}.`}>
      <div className="grid gap-4 md:grid-cols-2">
        <Tile href={`${base}/practice`} icon={CalendarDays} label="Daily Practice" title="Keep your streak alive." cta="Begin session →" />
        <Tile href={`${base}/progress`} icon={BarChart3} label="Progress" title="Questions you saved and answered." cta="Open →" />
      </div>
      <section className="mt-14">
        <SectionTitle>
          <span className="inline-flex items-center gap-2">
            <Megaphone className="size-3.5" /> From your teachers
          </span>
        </SectionTitle>
        <AnnouncementList items={cls.announcements} onChanged={mutate} empty="No announcements yet." />
      </section>
      {!!cls.teachers.length && (
        <p className="mt-10 text-[13px] text-[#6c625a]">Your teachers: {cls.teachers.join(", ")}</p>
      )}
    </Page>
  )
}

export default function ClassPage() {
  return (
    <ClassFrame>
      {(cls, mutate) =>
        cls.viewer === "teacher" ? <TeacherOverview cls={cls} mutate={mutate} /> : <StudentOverview cls={cls} mutate={mutate} />
      }
    </ClassFrame>
  )
}
