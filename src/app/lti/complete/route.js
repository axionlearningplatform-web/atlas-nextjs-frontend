// The last step of opening Axion from Canvas. Django checked the launch and sent the browser here with a
// one-minute, single-use ticket; this swaps it for the usual login cookies. The tokens never appear in a URL.

import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import { setRefreshToken, setToken } from "@/lib/auth"
import { safeDestination } from "@/lib/orgPaths"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function page(title, message, destination = null) {
  const escape = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
  // Moving on from this page (instead of an HTTP redirect) makes the next request start on Axion itself,
  // so browsers send the strict login cookies with it.
  const go = destination
    ? `<meta http-equiv="refresh" content="0;url=${escape(destination)}"><script>window.location.replace(${JSON.stringify(destination)})</script>`
    : ""
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)} · Axion</title>${go}<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#16130f;color:#eee9e4;font-family:Georgia,serif}
main{max-width:30rem;padding:2rem;text-align:center}h1{font-weight:500;color:#c8864a}p{color:#a39588;font-family:system-ui,sans-serif;line-height:1.6}a{color:#c8864a}</style></head>
<body><main><h1>${escape(title)}</h1><p>${escape(message)}</p>${destination ? `<p><a href="${escape(destination)}">Continue</a></p>` : ""}</main></body></html>`
  return new NextResponse(html, {
    status: destination ? 200 : 400,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  })
}

export async function GET(request) {
  const ticket = new URL(request.url).searchParams.get("ticket") || ""
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(ticket)) {
    return page("Cannot open Axion", "This link has expired. Open Axion from Canvas again.")
  }
  let response
  try {
    response = await fetch(`${DJANGO_API_ENDPOINT}/lti/exchange/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ ticket }),
      cache: "no-store",
    })
  } catch {
    return page("Cannot open Axion", "The Axion server could not be reached. Open Axion from Canvas again in a minute.")
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.access || !data.refresh) {
    return page("Cannot open Axion", "This link has expired or was already used. Open Axion from Canvas again.")
  }
  await setToken(data.access)
  await setRefreshToken(data.refresh)
  const destination = safeDestination(data.destination)
  return page("Opening Axion…", "You are signed in.", destination)
}
