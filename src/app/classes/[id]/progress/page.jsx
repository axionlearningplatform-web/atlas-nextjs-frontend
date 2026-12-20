"use client"

import FavouritesTable from "@/components/favourites/FavouritesTable"
import ClassFrame from "@/components/org/ClassFrame"
import { Page } from "@/components/org/OrgUI"

export default function ClassProgressPage() {
  return (
    <ClassFrame>
      {(cls) => (
        <Page eyebrow={`${cls.course.title} · ${cls.code}`} title="Progress" wide>
          <FavouritesTable subject={cls.course} />
        </Page>
      )}
    </ClassFrame>
  )
}
