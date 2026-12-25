// Publishing a course's whole moderation queue at once (course coordinators). POST: publish what passes the
// publishing rules; the answer says how many were published and why the others were left.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../proxy"

export const maxDuration = 120

export async function POST(request, { params }) {
  const { id } = await params
  const response = await ApiProxy.post(`${DJANGO_API_ENDPOINT}/questions/publish-all/${encodeURIComponent(id)}/`, {}, true)
  return NextResponse.json(response.data, { status: response.status })
}
