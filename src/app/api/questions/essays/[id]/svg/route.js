import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../../proxy"

// POST: an SVG made elsewhere, made safe to show while editing. Nothing is stored.
export async function POST(request, context) {
  const { id } = await context.params
  const response = await ApiProxy.post(`${DJANGO_API_ENDPOINT}/questions/essays/${encodeURIComponent(id)}/svg/`, await request.json(), true)
  return NextResponse.json(response.data, { status: response.status })
}
