// Start a batch of new ACE questions: {targets: [{concept_id, count, levels, formats, stimulus}], note}.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../proxy"

export async function POST(request, { params }) {
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const response = await ApiProxy.post(`${DJANGO_API_ENDPOINT}/automation/${encodeURIComponent(id)}/batches/`, body, true)
  return NextResponse.json(response.data, { status: response.status })
}
