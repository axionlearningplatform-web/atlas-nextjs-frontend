// Write a dropped, failed or cancelled question again.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../../../proxy"

export async function POST(request, { params }) {
  const { id, itemId } = await params
  const response = await ApiProxy.post(`${DJANGO_API_ENDPOINT}/automation/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}/retry/`, {}, true)
  return NextResponse.json(response.data, { status: response.status })
}
