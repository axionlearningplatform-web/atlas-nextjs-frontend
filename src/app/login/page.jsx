"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useState } from "react"

import { useAuth } from "@/components/authProvider"
import AuthFrame, { AUTH_LABEL, AUTH_LINK, AUTH_SUBMIT, AuthInput } from "@/components/layout/AuthFrame"

const LOGIN_URL = "/api/login"

function GoogleIcon() {
  return (
    <svg className="size-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"
        fill="currentColor"
      />
    </svg>
  )
}

export default function LoginPage() {
  const auth = useAuth()
  const searchParams = useSearchParams()
  const [message, setMessage] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setMessage("")
    setIsSubmitting(true)

    const formData = new FormData(event.currentTarget)
    const payload = Object.fromEntries(formData)

    try {
      const response = await fetch(LOGIN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (response.ok) {
        await auth.login(searchParams.get("next"))
        return
      }

      setMessage("Could not sign in with those details.")
    } catch {
      setMessage("Could not reach login server.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthFrame
      title="Welcome back."
      subtitle="Sign in to continue."
      footer={<>Don&apos;t have an account? <Link className={AUTH_LINK} href="/signup">Create one</Link></>}
    >
      <form className="mt-9 grid gap-5" onSubmit={handleSubmit}>
        <button
          type="button"
          disabled
          className="flex h-12 w-full cursor-not-allowed items-center justify-center gap-3 rounded-xl border border-[#2E2C26] text-[14.5px] font-medium text-[#8C877A] opacity-70"
        >
          <GoogleIcon />
          Continue with Google
        </button>

        <div className="flex items-center gap-3 text-[12.5px] text-[#6B675D]" aria-hidden>
          <span className="h-px flex-1 bg-[#2E2C26]" />or<span className="h-px flex-1 bg-[#2E2C26]" />
        </div>

        <label className="grid gap-2">
          <span className={AUTH_LABEL}>Username or email</span>
          <AuthInput autoComplete="username" name="username" placeholder="m@example.com" required />
        </label>

        <label className="grid gap-2">
          <span className="flex items-center justify-between gap-3">
            <span className={AUTH_LABEL}>Password</span>
            <a className="text-[13px] text-[#8C877A] hover:text-[#ADA898]" href="#">
              Forgot password?
            </a>
          </span>
          <AuthInput autoComplete="current-password" name="password" required type="password" />
        </label>

        {message && <p className="text-[13px] text-[#EDBDB5]" role="alert">{message}</p>}

        <button className={AUTH_SUBMIT} disabled={isSubmitting} type="submit">
          {isSubmitting ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </AuthFrame>
  )
}
