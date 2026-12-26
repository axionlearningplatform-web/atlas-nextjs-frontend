// A brief again: the same plan, with the syllabus and bank as they are now.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../../../proxy"

export async function GET(request, { params }) {
  const { id, code } = await params
  const response = await ApiProxy.get(`${DJANGO_API_ENDPOINT}/automation/${encodeURIComponent(id)}/claude/briefs/${encodeURIComponent(code)}/`, true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}
