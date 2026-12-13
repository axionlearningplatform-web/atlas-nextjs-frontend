// Marking of written answers: forwards to Django /questions/marking/ and nowhere else.
//   [questionId]/text · [questionId]/drawing · [questionId]/photos (files) · responses/[id]/reread
// The models and their keys live on the Django server.

import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import { getToken } from "@/lib/auth"

export const runtime = "nodejs"
export const maxDuration = 120

const PATHS = /^(\d+\/(text|drawing|photos)|responses\/\d+\/reread)$/

export async function POST(request, context) {
  const path = (await context.params).path.join("/")
  if (!PATHS.test(path)) return NextResponse.json({ detail: "Not found." }, { status: 404 })

  const headers = { Accept: "application/json" }
  const token = await getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let body
  try {
    if (path.endsWith("/photos")) body = await request.formData()
    else {
      body = await request.text()
      headers["Content-Type"] = "application/json"
    }
  } catch {
    return NextResponse.json({ detail: "Your work could not be sent. Try fewer or smaller pages." }, { status: 400 })
  }
  let upstream
  try {
    upstream = await fetch(`${DJANGO_API_ENDPOINT}/questions/marking/${path}/`, { method: "POST", headers, body, cache: "no-store" })
  } catch {
    return NextResponse.json({ detail: "The marking server could not be reached. Your work is still here: try again." }, { status: 502 })
  }
  const data = await upstream.json().catch(() => ({ detail: `The server returned HTTP ${upstream.status}.` }))
  return NextResponse.json(data, { status: upstream.status, headers: { "Cache-Control": "no-store" } })
}
