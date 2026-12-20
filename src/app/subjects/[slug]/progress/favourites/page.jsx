"use client"

import FavouritesTable from "@/components/favourites/FavouritesTable"
import { useAuth } from "@/components/authProvider"
import { Loading, NotAvailable, Page } from "@/components/org/OrgUI"
import { useParams } from "next/navigation"

export default function SubjectFavouritesPage() {
  const params = useParams()
  const auth = useAuth()
  const membership = auth.subjectMemberships?.find(
    (item) => item.subject.slug === params.slug
  )
  const subject = membership?.subject

  if (auth.isLoading) return <Loading />

  if (!subject) {
    return <NotAvailable title="Subject not available">This subject is not available to your account.</NotAvailable>
  }

  return (
    <Page eyebrow={subject.title || subject.name} title="Progress" wide>
      <FavouritesTable subject={subject} />
    </Page>
  )
}
