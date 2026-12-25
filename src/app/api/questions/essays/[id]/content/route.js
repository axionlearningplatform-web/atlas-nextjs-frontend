import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../../proxy"

// PUT: the whole essay as edited on its page (course coordinators of Year 12 Economics).
export async function PUT(request, context) {
  const { id } = await context.params
  const response = await ApiProxy.put(`${DJANGO_API_ENDPOINT}/questions/essays/${encodeURIComponent(id)}/content/`, await request.json(), true)
  return NextResponse.json(response.data, { status: response.status })
}
