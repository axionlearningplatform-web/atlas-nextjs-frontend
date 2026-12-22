import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import { getToken } from "@/lib/auth"
import ApiProxy from "../../../../proxy"

// start: writes the solutions (only the ones still missing, unless { fresh: true }). cancel: stops.
const POSTS = new Set(["start", "cancel"])

export const runtime = "nodejs"
export const maxDuration = 60

const target = (id, action) => `${DJANGO_API_ENDPOINT}/questions/booklet-solutions/${encodeURIComponent(id)}/${action}/`
const notFound = () => NextResponse.json({ detail: "Not found." }, { status: 404 })

export async function POST(request, context) {
  const { id, action } = await context.params
  if (!POSTS.has(action)) return notFound()
  const body = await request.json().catch(() => ({}))
  const response = await ApiProxy.post(target(id, action), body, true)
  return NextResponse.json(response.data, { status: response.status })
}

// GET download: the finished booklet ZIP, passed through as it is.
export async function GET(_request, context) {
  const { id, action } = await context.params
  if (action !== "download") return notFound()
  const headers = {}
  const token = await getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let upstream
  try {
    upstream = await fetch(target(id, action), { headers, cache: "no-store" })
  } catch {
    return NextResponse.json({ detail: "Cannot reach the API server." }, { status: 502 })
  }
  const type = upstream.headers.get("content-type") || ""
  if (!upstream.ok || type !== "application/zip") {
    const data = await upstream.json().catch(() => ({ detail: `The server returned HTTP ${upstream.status}.` }))
    return NextResponse.json(data, { status: upstream.ok ? 502 : upstream.status })
  }
  return new NextResponse(await upstream.arrayBuffer(), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": upstream.headers.get("content-disposition") || 'attachment; filename="booklet_Solutions.zip"',
      "Cache-Control": "no-store",
    },
  })
}
