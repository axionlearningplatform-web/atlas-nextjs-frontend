"use client"

import { useParams } from "next/navigation"
import useSWR from "swr"

import { AnnouncementComposer, AnnouncementList, Loading, NotAvailable, Page } from "@/components/org/OrgUI"
import fetcher from "@/lib/fetcher"

export default function SubjectAnnouncementsPage() {
  const params = useParams()
  const { data: hub, error, isLoading, mutate } = useSWR(`/api/org/subjects/${params.slug}/`, fetcher, { revalidateOnFocus: false })

  if (isLoading) return <Loading />
  if (error || !hub) return <NotAvailable />

  const targets = [
    ...(hub.can_publish ? [{ scope: "course", id: hub.course.id, label: `Everyone in ${hub.course.title}` }] : []),
    ...(hub.can_publish_area ? [{ scope: "area", id: hub.area.id, label: `Every year of ${hub.area.name}` }] : []),
    ...(hub.can_publish_organization
      ? [{ scope: "organization", id: hub.organization.id, label: `All of ${hub.organization.name}` }]
      : []),
  ]

  return (
    <Page
      eyebrow={`${hub.course.title} · Announcements`}
      title="Announcements"
      subtitle="Posts for the course reach every class in it. Each class can post its own as well."
      actions={<AnnouncementComposer targets={targets} onPosted={mutate} />}
    >
      <AnnouncementList items={[...hub.drafts, ...hub.announcements]} onChanged={mutate} empty="No announcements for this course." />
    </Page>
  )
}
