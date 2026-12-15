"use client"

import { useParams } from "next/navigation"
import useSWR from "swr"
import { ClipboardList } from "lucide-react"

import ClassFrame from "@/components/org/ClassFrame"
import { EmptyState, Page, Pill, formatDate } from "@/components/org/OrgUI"
import fetcher from "@/lib/fetcher"

function Prescriptions({ cls }) {
  const params = useParams()
  const { data } = useSWR(`/api/org/classes/${params.id}/prescriptions/`, fetcher, { revalidateOnFocus: false })
  const items = data?.prescriptions || []

  return (
    <Page
      eyebrow={`${cls.code} · Prescriptions`}
      title="Prescriptions"
      subtitle="Sets of questions a teacher assigns to the class, a group or one student."
    >
      {items.length ? (
        <div className="grid gap-3">
          {items.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.025] px-6 py-4">
              <div>
                <p className="font-serif text-[19px] text-[#eee9e4]">{p.title}</p>
                <p className="text-[13px] text-[#7b7067]">
                  {p.questions} questions{p.due_at ? ` · due ${formatDate(p.due_at)}` : ""}
                </p>
              </div>
              <Pill tone={p.status === "published" ? "accent" : "quiet"}>{p.status}</Pill>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState icon={ClipboardList} title="Prescriptions are coming">
          Axion already stores them, but there is no way to create one on this website yet. A Head Coordinator can
          add one in Django Admin for testing.
        </EmptyState>
      )}
    </Page>
  )
}

export default function ClassPrescriptionsPage() {
  return <ClassFrame teacherOnly>{(cls) => <Prescriptions cls={cls} />}</ClassFrame>
}
