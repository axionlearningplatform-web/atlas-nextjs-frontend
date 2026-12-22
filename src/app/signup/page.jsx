"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"

import { useAuth } from "@/components/authProvider"
import AuthFrame, { AUTH_LABEL, AUTH_LINK, AUTH_SUBMIT, AuthInput } from "@/components/layout/AuthFrame"

const SIGNUP_URL = "/api/signup"

function getFieldError(errors, field) {
  return errors?.[field]?.[0]?.message
}

export default function SignupPage() {
  const auth = useAuth()
  const router = useRouter()
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setErrors({})
    setMessage("")
    setIsSubmitting(true)

    const formData = new FormData(event.currentTarget)
    const payload = Object.fromEntries(formData)
    payload.password_confirm = payload.password
    delete payload.school
    delete payload.year

    try {
      const response = await fetch(SIGNUP_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      const data = await response.json()

      if (!response.ok) {
        setErrors(data)
        setMessage(data?.detail || "Could not create account.")
        return
      }

      await auth.refreshUser()
      router.replace("/dashboard")
    } catch {
      setMessage("Could not reach signup server.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthFrame
      title="Create your account."
      subtitle="Your teacher adds you to your subjects."
      footer={<>Already have an account? <Link className={AUTH_LINK} href="/login">Sign in</Link></>}
    >
      <form className="mt-9 grid gap-5" onSubmit={handleSubmit}>
        <label className="grid gap-2">
          <span className={AUTH_LABEL}>Username</span>
          <AuthInput autoComplete="username" name="username" placeholder="shadowsethio2009" required />
          {getFieldError(errors, "username") && (
            <span className="text-[13px] text-ax-bad-soft">{getFieldError(errors, "username")}</span>
          )}
        </label>

        <label className="grid gap-2">
          <span className={AUTH_LABEL}>Email</span>
          <AuthInput autoComplete="email" name="email" placeholder="m@example.com" required type="email" />
          {getFieldError(errors, "email") && (
            <span className="text-[13px] text-ax-bad-soft">{getFieldError(errors, "email")}</span>
          )}
        </label>

        <label className="grid gap-2">
          <span className={AUTH_LABEL}>Password</span>
          <AuthInput autoComplete="new-password" name="password" required type="password" />
          {getFieldError(errors, "password") && (
            <span className="text-[13px] text-ax-bad-soft">{getFieldError(errors, "password")}</span>
          )}
        </label>

        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_110px]">
          <label className="grid gap-2">
            <span className={AUTH_LABEL}>School</span>
            <AuthInput name="school" placeholder="School name" />
          </label>
          <label className="grid gap-2">
            <span className={AUTH_LABEL}>Year</span>
            <AuthInput name="year" placeholder="12" />
          </label>
        </div>

        {message && <p className="text-[13px] text-ax-bad-soft" role="alert">{message}</p>}

        <button className={AUTH_SUBMIT} disabled={isSubmitting} type="submit">
          {isSubmitting ? "Creating account…" : "Create account"}
        </button>
      </form>
    </AuthFrame>
  )
}
