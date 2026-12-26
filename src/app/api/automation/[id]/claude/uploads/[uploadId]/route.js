// One upload with every question's result.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../../../proxy"

export async function GET(request, { params }) {
  const { id, uploadId } = await params
  const response = await ApiProxy.get(
    `${DJANGO_API_ENDPOINT}/automation/${encodeURIComponent(id)}/claude/uploads/${encodeURIComponent(uploadId)}/`, true,
  )
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}
