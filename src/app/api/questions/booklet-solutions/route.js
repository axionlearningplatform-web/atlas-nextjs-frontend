// Maths LaTeX workflow: worked solutions written into an ACE booklet ZIP.
// GET ?subject_id=: your recent runs in a subject. POST: forwards the ZIP to Django, which reads it
// and reports what it found. No AI runs on upload.

import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import { getToken } from "@/lib/auth"
import ApiProxy from "../../proxy"

export const runtime = "nodejs"
export const maxDuration = 60

const MAX_BYTES = 26 * 1024 * 1024

export async function GET(request) {
  const subjectId = new URL(request.url).searchParams.get("subject_id") || ""
  const response = await ApiProxy.get(`${DJANGO_API_ENDPOINT}/questions/booklet-solutions/?subject_id=${encodeURIComponent(subjectId)}`, true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}

export async function POST(request) {
  if (Number(request.headers.get("content-length") || 0) > MAX_BYTES) {
    return NextResponse.json({ detail: "This ZIP is larger than 25 MB." }, { status: 413 })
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
    upstream = await fetch(`${DJANGO_API_ENDPOINT}/questions/booklet-solutions/`, { method: "POST", headers, body })
  } catch {
    return NextResponse.json({ detail: "Cannot reach the API server." }, { status: 502 })
  }
  const data = await upstream.json().catch(() => ({ detail: `The server returned HTTP ${upstream.status}.` }))
  return NextResponse.json(data, { status: upstream.status, headers: { "Cache-Control": "no-store" } })
}
