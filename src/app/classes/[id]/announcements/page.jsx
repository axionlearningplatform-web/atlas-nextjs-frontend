"use client"

import ClassFrame from "@/components/org/ClassFrame"
import { AnnouncementComposer, AnnouncementList, Page } from "@/components/org/OrgUI"

export default function ClassAnnouncementsPage() {
  return (
    <ClassFrame>
      {(cls, mutate) => (
        <Page
          eyebrow={`${cls.code} · Announcements`}
          title="Announcements"
          actions={
            cls.viewer === "teacher" && (
              <AnnouncementComposer targets={[{ scope: "class", id: cls.id, label: cls.code }]} onPosted={mutate} />
            )
          }
        >
          <AnnouncementList items={cls.announcements} onChanged={mutate} empty="Nothing posted yet." />
        </Page>
      )}
    </ClassFrame>
  )
}
