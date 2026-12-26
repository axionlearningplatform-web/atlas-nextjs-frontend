// A new brief for Claude on the web: { count } -> { name, text, brief }.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../../proxy"

export async function POST(request, { params }) {
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const response = await ApiProxy.post(`${DJANGO_API_ENDPOINT}/automation/${encodeURIComponent(id)}/claude/briefs/`, { count: body.count }, true)
  return NextResponse.json(response.data, { status: response.status })
}
