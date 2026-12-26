// Import the next few ready questions of an upload. The page asks again while `left` is above 0.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../../../../proxy"

export async function POST(request, { params }) {
  const { id, uploadId } = await params
  const response = await ApiProxy.post(
    `${DJANGO_API_ENDPOINT}/automation/${encodeURIComponent(id)}/claude/uploads/${encodeURIComponent(uploadId)}/import/`, {}, true,
  )
  return NextResponse.json(response.data, { status: response.status })
}
