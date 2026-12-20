"use client"

import { useMemo, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import useSWR from "swr"

import { useAuth } from "@/components/authProvider"
import fetcher from "@/lib/fetcher"
import { QuestionEditor } from "@/components/question-editor"
import { Loading, NotAvailable, Page as OrgPage } from "@/components/org/OrgUI"
import { TaggingRunNotice } from "@/components/tagging/TaggingRunNotice"

const QUESTIONS_API_URL = "/api/questions/"

function membershipMatchesSubject(membership, subjectId) {
  if (subjectId == null || membership?.subject?.id == null) return false
  return String(membership.subject.id) === String(subjectId)
}

export default function Page() {
  const params = useParams()
  const lookupId = params.id

  const [message, setMessage] = useState("")
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState("idle")

  const router = useRouter()

  const [deleting, setDeleting] = useState(false)
  const [taggingRun, setTaggingRun] = useState(0)

  const {
    data,
    error: fetchError,
    isLoading,
    mutate: mutateQuestion,
  } = useSWR(lookupId ? `${QUESTIONS_API_URL}${lookupId}/` : null, fetcher)

  const auth = useAuth()
  const { data: subjects = [] } = useSWR("/api/subjects/", fetcher)
  const lockedSubject = subjects.find((subject) => subject.slug === params?.slug)

  const isHeadCoordinatorSubject =
    data?.subject_id != null &&
    (auth.subjectMemberships?.some(
      (m) => membershipMatchesSubject(m, data.subject_id) && m.role === "head_coordinator"
    ) ?? false)

  const taggingMode = isHeadCoordinatorSubject ? "full" : "hidden"

  const canDeleteQuestion = useMemo(() => {
    if (!data?.subject_id) return false
    if (isHeadCoordinatorSubject) return true
    if (data.moderation_status !== "rejected") return false
    const uid = auth.user?.id
    if (uid == null || data.user_id == null) return false
    if (String(uid) !== String(data.user_id)) return false
    return (
      auth.subjectMemberships?.some(
        (m) =>
          membershipMatchesSubject(m, data.subject_id) && m.role === "teacher_analyst"
      ) ?? false
    )
  }, [auth.subjectMemberships, auth.user?.id, data, isHeadCoordinatorSubject])

  async function handleSubmit(payload) {
    setErrors({})
    setMessage("")
    setStatus("loading")

    const response = await fetch(`${QUESTIONS_API_URL}${lookupId}/`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify(payload),
    })

    const responseData = await response.json()

    if (response.ok) {
      // A (re)submission whose content changed is queued for fresh tag suggestions: run them here.
      if (!isHeadCoordinatorSubject && responseData.ai_tagging?.status === "pending") {
        setTaggingRun((count) => count + 1)
      }
      await mutateQuestion()
      setTimeout(() => {
        setStatus("success")
        setMessage("Question updated")

        setTimeout(() => {
          setStatus("idle")
          setMessage("")
        }, 2500)
      }, 1000)
    } else {
      console.log(responseData)

      setErrors(responseData)

      setTimeout(() => {
        setStatus("error")
        setMessage("Failed to update")

        setTimeout(() => {
          setStatus("idle")
          setMessage("")
        }, 2200)
      }, 800)
    }
  }

  async function handleDelete() {
    const confirmed = window.confirm("Delete this question permanently?")

    if (!confirmed) return

    setDeleting(true)

    try {
      const response = await fetch(`${QUESTIONS_API_URL}${lookupId}/`, {
        method: "DELETE",
        credentials: "include",
      })

      if (response.ok) {
        router.push(lockedSubject ? `/subjects/${lockedSubject.slug}/questions` : "/questions")
      } else {
        alert("Failed to delete question")
      }
    } catch (error) {
      console.log(error)

      alert("Something went wrong")
    }

    setDeleting(false)
  }

  if (isLoading) {
    return <Loading />
  }

  if (fetchError) {
    return <NotAvailable title="Could not load this question">Check your connection and try again. If it keeps happening, the question may have been removed.</NotAvailable>
  }

  if (!data) {
    return <NotAvailable title="No question found" />
  }

  return (
    <OrgPage
      wide
      eyebrow={lockedSubject ? `${lockedSubject.name} · Question bank` : "Question bank"}
      title="Question Editor"
    >
      <div className="flex flex-col gap-6">

        {data?.moderation_status === "needs_revision" && taggingMode === "hidden" && (
          <div className="rounded-xl border border-[#433F37] bg-[#24221E] px-5 py-4 text-sm leading-relaxed text-[#ECE8DF]/95">
            <p className="flex items-center gap-2 font-medium text-[#ECE8DF]"><span className="size-1.5 rounded-full bg-[#FECA36]" aria-hidden />Changes requested</p>
            <p className="mt-2 text-[#ECE8DF]/80">
              Saving sends it back to the moderation queue.
            </p>
          </div>
        )}

        {data?.moderation_status === "rejected" && taggingMode === "hidden" && (
          <div className="rounded-xl border border-[#E5A49B]/35 bg-[#E5A49B]/10 px-5 py-4 text-sm leading-relaxed text-[#F2D3CE]/95">
            <p className="font-medium text-[#EDBDB5]">Rejected</p>
            <p className="mt-2 text-[#F2D3CE]/85">
              This question was rejected by a head coordinator. You can edit it and save to send it back to the
              moderation queue, or delete it permanently if you no longer want it in the database.
            </p>
          </div>
        )}

        <QuestionEditor
          initialData={data}
          subjects={subjects}
          lockedSubject={lockedSubject}
          taggingMode={taggingMode}
          submitLabel="Save Changes"
          statusLabels={{
            loading: "Saving changes...",
            success: "Question updated",
            error: "Failed to update",
          }}
          onSubmit={handleSubmit}
          onDelete={canDeleteQuestion ? handleDelete : null}
          deleting={deleting}
          errors={errors}
          message={message}
          status={status}
          onClearErrors={() => setErrors({})}
        />

        {taggingRun > 0 && <TaggingRunNotice key={taggingRun} questionId={lookupId} />}
      </div>
    </OrgPage>
  )
}
