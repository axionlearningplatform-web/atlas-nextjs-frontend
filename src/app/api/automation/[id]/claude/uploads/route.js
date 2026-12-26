// A file of questions from Claude, checked without saving anything: { name, text } -> the upload with its report.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../../proxy"

export async function POST(request, { params }) {
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const response = await ApiProxy.post(
    `${DJANGO_API_ENDPOINT}/automation/${encodeURIComponent(id)}/claude/uploads/`, { name: body.name || "", text: body.text || "" }, true,
  )
  return NextResponse.json(response.data, { status: response.status })
}
