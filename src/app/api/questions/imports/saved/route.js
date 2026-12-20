import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../proxy"

// GET /api/questions/imports/saved?subject_id=: your saved imports in a subject that still have questions to send.
export async function GET(request) {
  const subjectId = new URL(request.url).searchParams.get("subject_id") || ""
  const response = await ApiProxy.get(`${DJANGO_API_ENDPOINT}/questions/imports/saved/?subject_id=${encodeURIComponent(subjectId)}`, true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}
