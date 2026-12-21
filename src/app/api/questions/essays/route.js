import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../proxy"

// GET /api/questions/essays?subject_id=1: the subject's essay bank, HSC first.
export async function GET(request) {
  const subject = new URL(request.url).searchParams.get("subject_id") || ""
  const response = await ApiProxy.get(`${DJANGO_API_ENDPOINT}/questions/essays/?subject_id=${encodeURIComponent(subject)}`, true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}
