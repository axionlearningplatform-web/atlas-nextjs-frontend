"use client"

import ClassFrame from "@/components/org/ClassFrame"
import DailyPracticePage from "@/app/subjects/[slug]/practice/page"

// The class's Daily Practice: the same practice as the subject's, for this class's subject.
export default function ClassPracticePage() {
  return <ClassFrame>{(cls) => <DailyPracticePage slug={cls.course.slug} />}</ClassFrame>
}
