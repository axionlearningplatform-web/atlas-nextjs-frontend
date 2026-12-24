// A course's AI costs, for its coordinators. GET ?period=today|7d|30d|all
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../proxy"

export async function GET(request, { params }) {
  const { id } = await params
  const period = new URL(request.url).searchParams.get("period") || "30d"
  const response = await ApiProxy.get(`${DJANGO_API_ENDPOINT}/costs/${encodeURIComponent(id)}/?period=${encodeURIComponent(period)}`, true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}
