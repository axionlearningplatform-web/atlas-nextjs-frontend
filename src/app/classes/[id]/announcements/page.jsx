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
          subtitle="Everything this class sees: posts for the class, its group, its subject and the whole school."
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
