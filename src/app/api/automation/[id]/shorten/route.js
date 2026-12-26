// Shortening the stems of ACE questions written before the length rules. GET: the summary. POST: start it.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../proxy"

const target = (id) => `${DJANGO_API_ENDPOINT}/automation/${encodeURIComponent(id)}/shorten/`

export async function GET(request, { params }) {
  const { id } = await params
  const response = await ApiProxy.get(target(id), true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}

export async function POST(request, { params }) {
  const { id } = await params
  const response = await ApiProxy.post(target(id), {}, true)
  return NextResponse.json(response.data, { status: response.status })
}
