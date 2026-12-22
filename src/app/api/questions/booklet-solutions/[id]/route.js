import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../proxy"

const target = (id) => `${DJANGO_API_ENDPOINT}/questions/booklet-solutions/${encodeURIComponent(id)}/`

// GET /api/questions/booklet-solutions/[id]: what was found, and how far the writing has got.
export async function GET(_request, context) {
  const { id } = await context.params
  const response = await ApiProxy.get(target(id), true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}

// DELETE /api/questions/booklet-solutions/[id]: removes a run and its ZIPs.
export async function DELETE(_request, context) {
  const { id } = await context.params
  const response = await ApiProxy.delete(target(id), true)
  return NextResponse.json(response.data, { status: response.status })
}
