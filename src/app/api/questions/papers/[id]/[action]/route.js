import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import { proxyImage } from "@/lib/binaryProxy"
import ApiProxy from "../../../../proxy"

// edit: changes one question (text, marks, options, answer, diagrams, essay bank or moderation).
// source: renames where the paper is from.
// split / join: makes separate questions of a question's parts (economics), or puts them back together.
// advanced: runs the advanced scrape (again, after it failed). Year 12 Economics only; paid.
const POSTS = new Set(["edit", "source", "split", "join", "advanced"])

const target = (id, action) => `${DJANGO_API_ENDPOINT}/questions/papers/${encodeURIComponent(id)}/${action}/`
const notFound = () => NextResponse.json({ detail: "Not found." }, { status: 404 })

// GET .../page?page=3 (a page as a PNG) or ?visual=q6-d1 (the picture of that diagram as a JPEG).
export async function GET(request, context) {
  const { id, action } = await context.params
  if (action !== "page") return notFound()
  const query = new URLSearchParams()
  const params = new URL(request.url).searchParams
  for (const name of ["page", "role", "visual", "zoom"]) if (params.get(name)) query.set(name, params.get(name))
  if (!query.get("page")) query.set("page", "1")
  return proxyImage(`${target(id, "page")}?${query}`)
}

export async function POST(request, context) {
  const { id, action } = await context.params
  if (!POSTS.has(action)) return notFound()
  const response = await ApiProxy.post(target(id, action), await request.json().catch(() => ({})), true)
  return NextResponse.json(response.data, { status: response.status })
}
