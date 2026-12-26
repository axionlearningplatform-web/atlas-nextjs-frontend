// The Automation page (Year 12 Economics, course coordinators): coverage of the bank, estimates and recent batches.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../proxy"

export async function GET(request, { params }) {
  const { id } = await params
  const response = await ApiProxy.get(`${DJANGO_API_ENDPOINT}/automation/${encodeURIComponent(id)}/`, true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}
