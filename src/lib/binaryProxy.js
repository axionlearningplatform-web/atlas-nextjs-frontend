// Images from Django (pages of an imported paper, pictures of essays), passed through with the
// signed-in user's token. Only image types are passed on.

import { NextResponse } from "next/server"

import { getToken } from "@/lib/auth"

export async function proxyImage(url) {
  const headers = {}
  const token = await getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let upstream
  try {
    upstream = await fetch(url, { headers, cache: "no-store" })
  } catch {
    return new NextResponse(null, { status: 502 })
  }
  const type = upstream.headers.get("content-type") || ""
  if (!upstream.ok || !/^image\/(png|jpeg)$/.test(type)) return new NextResponse(null, { status: upstream.ok ? 502 : upstream.status })
  return new NextResponse(await upstream.arrayBuffer(), {
    status: 200,
    headers: { "Content-Type": type, "Cache-Control": upstream.headers.get("cache-control") || "private, max-age=3600" },
  })
}
