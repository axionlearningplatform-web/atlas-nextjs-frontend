// POST /api/questions/answers/assist: the AI writes a sample solution, marking criteria or both for the
// question in the editor. Returns {id, status}; poll GET .../assist/[jobId]. The API key stays on the server.

import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../proxy"

export const dynamic = "force-dynamic"

export async function POST(request) {
  let upstream
  try {
    upstream = await fetch(`${DJANGO_API_ENDPOINT}/questions/answers/assist/`, {
      method: "POST",
      headers: await ApiProxy.getHeaders(true),
      body: await request.text(),
    })
  } catch {
    return NextResponse.json({ detail: "Cannot reach the API server." }, { status: 502 })
  }
  const data = await upstream.json().catch(() => ({ detail: `The server returned HTTP ${upstream.status}.` }))
  return NextResponse.json(data, { status: upstream.status, headers: { "Cache-Control": "no-store" } })
}
