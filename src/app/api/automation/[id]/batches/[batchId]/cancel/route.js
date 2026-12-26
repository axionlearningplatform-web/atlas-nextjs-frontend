// Stop a batch: questions not yet finished are cancelled.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../../../proxy"

export async function POST(request, { params }) {
  const { id, batchId } = await params
  const response = await ApiProxy.post(`${DJANGO_API_ENDPOINT}/automation/${encodeURIComponent(id)}/batches/${encodeURIComponent(batchId)}/cancel/`, {}, true)
  return NextResponse.json(response.data, { status: response.status })
}
