"use client"

import DailyPracticePage from "@/app/subjects/[slug]/practice/page"

// Teachers try the course's published questions exactly as students see them. Nothing is kept
// unless they press "Save to Test log".
export default function TestingPage() {
  return <DailyPracticePage testing />
}
