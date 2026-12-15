"use client"

import useSWR from "swr"
import { BarChart3, Loader2 } from "lucide-react"

import ClassFrame from "@/components/org/ClassFrame"
import { EmptyState, Page, SectionTitle, Stat, formatDate } from "@/components/org/OrgUI"
import fetcher from "@/lib/fetcher"

function Statistics({ cls }) {
  const { data, error } = useSWR(`/api/org/classes/${cls.id}/statistics/`, fetcher, { revalidateOnFocus: false })

  return (
    <Page eyebrow={`${cls.code} · Statistics`} title="Statistics" subtitle={data?.note}>
      {error && <p className="text-[14px] text-[#ffb4ab]">The numbers could not be loaded.</p>}
      {!data && !error && <Loader2 className="size-6 animate-spin text-[#8f8982]" />}
      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Students" value={data.students} />
            <Stat label="Active, 30 days" value={data.active_students_30_days} />
            <Stat label="Answers" value={data.answers} hint={`${data.answers_30_days} in the last 30 days`} />
            <Stat label="Average mark" value={data.average === null ? null : `${data.average}%`} hint="Marked answers only" />
          </div>
          <section className="mt-12">
            <SectionTitle>Students</SectionTitle>
            {data.answers ? (
              <div className="overflow-hidden rounded-2xl border border-white/[0.07]">
                <table className="w-full text-left text-[14px]">
                  <thead className="bg-white/[0.03] text-[11px] uppercase tracking-[0.14em] text-[#7b7067]">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Student</th>
                      <th className="px-5 py-3 font-semibold">Answers</th>
                      <th className="px-5 py-3 font-semibold">Average</th>
                      <th className="px-5 py-3 font-semibold">Last answer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.per_student.map((row) => (
                      <tr key={row.user.id} className="border-t border-white/[0.05] text-[#ddd5cd]">
                        <td className="px-5 py-3">{row.user.name}</td>
                        <td className="px-5 py-3 tabular-nums">{row.answers}</td>
                        <td className="px-5 py-3 tabular-nums">{row.average === null ? "—" : `${row.average}%`}</td>
                        <td className="px-5 py-3 text-[#8f847a]">{row.last_answer_at ? formatDate(row.last_answer_at, true) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState icon={BarChart3} title="No answers yet">
                Numbers appear here once students in this class answer questions from {cls.course.title}.
              </EmptyState>
            )}
          </section>
        </>
      )}
    </Page>
  )
}

export default function ClassStatisticsPage() {
  return <ClassFrame teacherOnly>{(cls) => <Statistics cls={cls} />}</ClassFrame>
}
