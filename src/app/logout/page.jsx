"use client"

import { useRouter } from "next/navigation"

import { useAuth } from "@/components/authProvider"

const LOGOUT_URL = "/api/logout/"

export default function LogoutPage() {
  const auth = useAuth()
  const router = useRouter()

  async function handleClick(event) {
    event.preventDefault()
    const response = await fetch(LOGOUT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "jsonData",
    })
    if (response.ok) {
      auth.logout()
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-ax-page px-6 text-ax-text">
      <section className="ax-rise w-full max-w-[340px] text-center">
        <p className="font-mono text-[12.5px] text-ax-muted">Atlas</p>
        <h1 className="mt-3 text-[28px] font-semibold leading-tight text-ax-text">
          Sign out?
        </h1>
        <div className="mt-9 grid grid-cols-2 gap-3">
          <button
            className="h-11 rounded-xl border border-ax-line-strong text-[14.5px] font-medium text-ax-text-2 transition-colors hover:text-ax-text"
            onClick={() => router.back()}
            type="button"
          >
            Cancel
          </button>
          <button
            className="h-11 rounded-xl bg-ax-text text-[14.5px] font-medium text-ax-page transition-colors hover:bg-ax-text-max"
            onClick={handleClick}
            type="button"
          >
            Sign out
          </button>
        </div>
      </section>
    </main>
  )
}
