// The course calendar: which week of which term each concept (Layer 3 tag) is taught.
// GET ?subject_id=: terms, concepts and their weeks. PUT: set the concepts of some weeks.

import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../proxy"

const noStore = { "Cache-Control": "no-store" }

export async function GET(request) {
  const subjectId = new URL(request.url).searchParams.get("subject_id") || ""
  const response = await ApiProxy.get(`${DJANGO_API_ENDPOINT}/questions/calendar/?subject_id=${encodeURIComponent(subjectId)}`, true)
  return NextResponse.json(response.data, { status: response.status, headers: noStore })
}

export async function PUT(request) {
  const body = await request.json().catch(() => null)
  if (!body) return NextResponse.json({ detail: "Nothing to save." }, { status: 400 })
  const response = await ApiProxy.put(`${DJANGO_API_ENDPOINT}/questions/calendar/`, body, true)
  return NextResponse.json(response.data, { status: response.status, headers: noStore })
}
