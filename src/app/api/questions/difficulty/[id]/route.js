// A course's question levels against its difficulty standard. GET: the summary. POST: check the questions not checked yet.
import { NextResponse } from "next/server"

import { DJANGO_API_ENDPOINT } from "@/config/defaults"
import ApiProxy from "../../../proxy"

const target = (id) => `${DJANGO_API_ENDPOINT}/questions/difficulty/${encodeURIComponent(id)}/`

export async function GET(request, { params }) {
  const { id } = await params
  const response = await ApiProxy.get(target(id), true)
  return NextResponse.json(response.data, { status: response.status, headers: { "Cache-Control": "no-store" } })
}

export async function POST(request, { params }) {
  const { id } = await params
  const response = await ApiProxy.post(`${target(id)}run/`, {}, true)
  return NextResponse.json(response.data, { status: response.status })
}
