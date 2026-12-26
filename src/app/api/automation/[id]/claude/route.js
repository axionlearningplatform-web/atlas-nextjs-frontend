// Writing ACE questions with Claude on the web: the briefs, uploads and what still needs tags or a level.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../proxy"

export async function GET(request, { params }) {
  const { id } = await params
  const response = await ApiProxy.get(`${DJANGO_API_ENDPOINT}/automation/${encodeURIComponent(id)}/claude/`, true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}
