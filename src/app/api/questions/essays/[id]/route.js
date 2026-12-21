import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../proxy"

const target = (id) => `${DJANGO_API_ENDPOINT}/questions/essays/${encodeURIComponent(id)}/`

export async function GET(_request, context) {
  const { id } = await context.params
  const response = await ApiProxy.get(target(id), true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}

// PATCH: the source, question, marks or number.
export async function PATCH(request, context) {
  const { id } = await context.params
  const response = await ApiProxy.patch(target(id), await request.json(), true)
  return NextResponse.json(response.data, { status: response.status })
}

export async function DELETE(_request, context) {
  const { id } = await context.params
  const response = await ApiProxy.delete(target(id), true)
  return NextResponse.json(response.data, { status: response.status })
}
