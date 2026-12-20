// Organisations, classes and announcements: forwards to Django /api/org/ and nowhere else.
// Django checks every permission; this only adds the login cookie as a Bearer token.

import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import { getToken } from "@/lib/auth"
import { djangoPath, orgPathAllowed } from "@/lib/orgPaths"

export const runtime = "nodejs"

async function forward(request, context, method) {
  const path = (await context.params).path.join("/")
  if (!orgPathAllowed(method, path)) return NextResponse.json({ detail: "Not found." }, { status: 404 })

  const headers = { Accept: "application/json" }
  const token = await getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let body
  if (method !== "GET") {
    body = await request.text()
    headers["Content-Type"] = "application/json"
  }
  const query = new URL(request.url).search
  let upstream
  try {
    upstream = await fetch(`${DJANGO_API_ENDPOINT}/${djangoPath(path)}${query}`, { method, headers, body, cache: "no-store" })
  } catch {
    return NextResponse.json({ detail: "The Atlas server could not be reached. Try again." }, { status: 502 })
  }
  const data = await upstream.json().catch(() => ({ detail: `The server returned HTTP ${upstream.status}.` }))
  return NextResponse.json(data, { status: upstream.status, headers: { "Cache-Control": "no-store" } })
}

export const GET = (request, context) => forward(request, context, "GET")
export const POST = (request, context) => forward(request, context, "POST")
export const PATCH = (request, context) => forward(request, context, "PATCH")
