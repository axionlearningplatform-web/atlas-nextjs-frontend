"use client"

import { useState } from "react"
import { useParams } from "next/navigation"
import useSWR from "swr"

import { QuestionEditor } from "@/components/question-editor"
import { Page } from "@/components/org/OrgUI"
import { TaggingRunNotice } from "@/components/tagging/TaggingRunNotice"
import fetcher from "@/lib/fetcher"

const QUESTIONS_API_URL = "/api/questions/"
const SUBJECTS_API_URL = "/api/subjects/"

export default function Questions() {

  const [message, setMessage] = useState("")
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState("idle")
  const [createdId, setCreatedId] = useState(null)
  const params = useParams()
  const { data: subjects = [] } = useSWR(SUBJECTS_API_URL, fetcher)
  const lockedSubject = subjects.find(
    (subject) => subject.slug === params?.slug
  )

  async function handleSubmit(payload) {

    setErrors({})
    setMessage("")

    setStatus("loading")

    const response = await fetch(
      QUESTIONS_API_URL,
      {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    )

    const responseData = await response.json()

    if (response.ok) {

      // Entering moderation: the server suggests curriculum tags in the background; show its progress.
      setCreatedId(responseData.id)

      setTimeout(() => {

        setStatus("success")
        setMessage("Question submitted")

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
        setMessage("Failed to submit")

        setTimeout(() => {

          setStatus("idle")
          setMessage("")

        }, 2200)

      }, 800)
    }
  }

  return (

    <Page
      wide
      eyebrow={lockedSubject ? `${lockedSubject.name} · Question bank` : "Question bank"}
      title="Question Creator"
    >

      <div className="flex flex-col gap-8">

        <QuestionEditor
          subjects={subjects}
          lockedSubject={lockedSubject}
          taggingMode="hidden"

          submitLabel="Create Question"

          statusLabels={{
            loading: "Creating question...",
            success: "Question created",
            error: "Failed to create question",
          }}

          onSubmit={handleSubmit}

          errors={errors}

          message={message}

          status={status}

          onClearErrors={() => setErrors({})}
        />

        {createdId && <TaggingRunNotice key={createdId} questionId={createdId} />}

      </div>

    </Page>
  )
}
