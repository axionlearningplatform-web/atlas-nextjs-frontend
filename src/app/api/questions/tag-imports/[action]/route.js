import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../proxy"

const ACTIONS = new Set(["preview", "apply"])

// GET /api/questions/tag-imports/access?subject_id=1: may this user import (head coordinators only)?
export async function GET(request, { params }) {
  const { action } = await params
  if (action !== "access") return NextResponse.json({ detail: "Not found." }, { status: 404 })
  const subject = new URL(request.url).searchParams.get("subject_id") || ""
  const response = await ApiProxy.get(`${DJANGO_API_ENDPOINT}/questions/tag-imports/access/?subject_id=${encodeURIComponent(subject)}`, true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}

// POST /api/questions/tag-imports/preview | apply: fill the syllabus tags from a pasted list.
export async function POST(request, { params }) {
  const { action } = await params
  if (!ACTIONS.has(action)) return NextResponse.json({ detail: "Not found." }, { status: 404 })
  const body = await request.json()
  const response = await ApiProxy.post(`${DJANGO_API_ENDPOINT}/questions/tag-imports/${action}/`, body, true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}
