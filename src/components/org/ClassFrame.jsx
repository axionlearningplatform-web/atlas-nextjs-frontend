"use client"

import { useParams } from "next/navigation"

import { Loading, NotAvailable, useClassDetail } from "@/components/org/OrgUI"

// Loads the class in the address and hands it to the page. teacherOnly pages show "not available"
// to students (Django refuses them anyway).
export default function ClassFrame({ teacherOnly = false, children }) {
  const params = useParams()
  const { data, error, isLoading, mutate } = useClassDetail(params.id)

  if (isLoading) return <Loading />
  if (error || !data || (teacherOnly && data.viewer !== "teacher")) return <NotAvailable />
  return children(data, mutate)
}
