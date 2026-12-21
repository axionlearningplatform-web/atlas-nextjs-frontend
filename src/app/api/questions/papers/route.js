// POST /api/questions/papers: forwards a paper PDF (and its answers PDF) to Django, which reads them and
// returns the preview. Nothing is created and no AI runs here.

import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import { getToken } from "@/lib/auth"

export const runtime = "nodejs"
export const maxDuration = 120

const MAX_BYTES = 82 * 1024 * 1024

export async function POST(request) {
  if (Number(request.headers.get("content-length") || 0) > MAX_BYTES) {
    return NextResponse.json({ detail: "These PDFs are larger than 80 MB together." }, { status: 413 })
  }
  let body
  try {
    body = await request.formData()
  } catch {
    return NextResponse.json({ detail: "The upload was incomplete. Try again." }, { status: 400 })
  }
  const headers = { Accept: "application/json" }
  const token = await getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let upstream
  try {
    upstream = await fetch(`${DJANGO_API_ENDPOINT}/questions/papers/`, { method: "POST", headers, body })
  } catch {
    return NextResponse.json({ detail: "Cannot reach the API server." }, { status: 502 })
  }
  const data = await upstream.json().catch(() => ({ detail: `The server returned HTTP ${upstream.status}.` }))
  return NextResponse.json(data, { status: upstream.status, headers: { "Cache-Control": "no-store" } })
}
