"use client"

import Link from "next/link"
import { BarChart3, ChevronRight, ClipboardList, Users } from "lucide-react"

import ClassFrame from "@/components/org/ClassFrame"
import { AnnouncementComposer, AnnouncementList, Page, SectionTitle, StatRow } from "@/components/org/OrgUI"
import StudentHome from "@/components/org/StudentHome"

function Tile({ href, icon: Icon, title, detail }) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-4 rounded-2xl border border-[#2E2C26] bg-[#1F1D19] px-6 py-5 transition-colors hover:border-[#433F37]"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#2E2C26] text-[#8C877A] transition-colors group-hover:text-[#A7B1D4]">
        <Icon className="size-[18px]" strokeWidth={1.6} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16.5px] text-[#ECE8DF] font-semibold">{title}</span>
        <span className="block truncate text-[13.5px] text-[#8C877A]">{detail}</span>
      </span>
      <ChevronRight className="size-4 text-[#5B5850] transition-colors group-hover:text-[#ECE8DF]" strokeWidth={1.6} />
    </Link>
  )
}

function TeacherOverview({ cls, mutate }) {
  const base = `/classes/${cls.id}`
  return (
    <Page
      eyebrow={`${cls.code} · ${cls.course.title}`}
      title={cls.title || cls.code}
      subtitle={cls.teachers.length ? `Taught by ${cls.teachers.join(", ")}.` : "No teacher assigned yet."}
      actions={<AnnouncementComposer targets={[{ scope: "class", id: cls.id, label: cls.code }]} onPosted={mutate} />}
    >
      <StatRow
        items={[
          { label: "Students", value: cls.students },
          { label: "Teachers", value: cls.teachers.length },
          { label: "Announcements", value: cls.announcements.length },
          { label: "Status", value: cls.is_live ? "Live" : "Paused", accent: cls.is_live },
        ]}
      />
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <Tile href={`${base}/students`} icon={Users} title="Students" detail="Who is in this class" />
        <Tile href={`${base}/statistics`} icon={BarChart3} title="Statistics" detail="How the class is going" />
        <Tile href={`${base}/prescriptions`} icon={ClipboardList} title="Prescriptions" detail="Question sets" />
      </div>
      <section className="mt-16">
        <SectionTitle>Announcements</SectionTitle>
        <AnnouncementList items={cls.announcements} onChanged={mutate} empty="Nothing posted to this class yet." />
      </section>
    </Page>
  )
}

function StudentOverview({ cls, mutate }) {
  const base = `/classes/${cls.id}`
  return (
    <StudentHome
      subject={cls.course}
      courseTitle={cls.course.title}
      code={cls.code}
      practiceHref={`${base}/practice`}
      progressHref={`${base}/progress`}
    >
      <section className="mt-16">
        <SectionTitle>From your teachers</SectionTitle>
        <AnnouncementList items={cls.announcements} onChanged={mutate} empty="No announcements yet." />
      </section>
      {!!cls.teachers.length && (
        <p className="mt-8 text-[13.5px] text-[#8C877A]">Your teachers: {cls.teachers.join(", ")}</p>
      )}
    </StudentHome>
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
