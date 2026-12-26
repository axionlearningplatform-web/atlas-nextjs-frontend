// Tag and level the imported questions that still need it.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../../proxy"

export async function POST(request, { params }) {
  const { id } = await params
  const response = await ApiProxy.post(`${DJANGO_API_ENDPOINT}/automation/${encodeURIComponent(id)}/claude/follow-up/`, {}, true)
  return NextResponse.json(response.data, { status: response.status })
}
