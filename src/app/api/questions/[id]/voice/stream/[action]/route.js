// POST /api/questions/[id]/voice/stream/{session|reply|check|voice|usage} — voice pipeline "stream".
// Passes the request to Django with the student's login. "reply" may come back as NDJSON
// (its verdict first, then the words), which is passed through as it is written.

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import { getToken } from "@/lib/auth"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 30

const ACTIONS = new Set(["session", "reply", "check", "voice", "usage"])

export async function POST(request, context) {
  const { id, action } = await context.params
  if (!ACTIONS.has(action)) return Response.json({ detail: "Not found." }, { status: 404 })
  const body = await request.text()
  const headers = { "Content-Type": "application/json", Accept: "application/json, application/x-ndjson" }
  const token = await getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let upstream
  try {
    upstream = await fetch(`${DJANGO_API_ENDPOINT}/questions/${encodeURIComponent(id)}/voice/stream/${action}/`, {
      method: "POST",
      headers,
      body: body || "{}",
      cache: "no-store",
      signal: request.signal, // a reply nobody needs any more stops on the server too
    })
  } catch {
    if (request.signal.aborted) return new Response(null, { status: 499 })
    return Response.json({ detail: "Could not reach the voice tutor." }, { status: 502 })
  }
  const type = upstream.headers.get("content-type") || ""
  if (!type.includes("json")) return Response.json({ detail: "The voice tutor had a problem." }, { status: 502 })
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      "Content-Type": type,
      "Cache-Control": "no-store, no-transform",
      "Content-Encoding": "none", // never gzip-buffer the stream
      "X-Accel-Buffering": "no",
    },
  })
}
