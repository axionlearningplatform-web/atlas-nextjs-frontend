// One batch with every question in it, polled while it runs.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../../proxy"

export async function GET(request, { params }) {
  const { id, batchId } = await params
  const response = await ApiProxy.get(`${DJANGO_API_ENDPOINT}/automation/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}/`, true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}
