// A course's next syllabus next to the current one (reference only). GET ?subject_id=
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../proxy"

export async function GET(request) {
  const subjectId = new URL(request.url).searchParams.get("subject_id") || ""
  const response = await ApiProxy.get(`${DJANGO_API_ENDPOINT}/questions/syllabus-plan/?subject_id=${encodeURIComponent(subjectId)}`, true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}
