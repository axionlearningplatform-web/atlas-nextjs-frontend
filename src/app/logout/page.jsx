"use client"

import { useRouter } from "next/navigation"

import { useAuth } from "@/components/authProvider"
import BrandMark from "@/components/layout/BrandMark"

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
    <main className="flex min-h-svh items-center justify-center bg-[#1B1A16] px-6 text-[#ECE8DF]">
      <section className="ax-rise w-full max-w-[340px] text-center">
        <BrandMark size="lg" className="mx-auto" />
        <h1 className="mt-8 text-[28px] font-semibold leading-tight text-[#ECE8DF]">
          Sign out?
        </h1>
        <div className="mt-9 grid grid-cols-2 gap-3">
          <button
            className="h-11 rounded-xl border border-[#433F37] text-[14.5px] font-medium text-[#ADA898] transition-colors hover:text-[#ECE8DF]"
            onClick={() => router.back()}
            type="button"
          >
            Cancel
          </button>
          <button
            className="h-11 rounded-xl bg-[#ECE8DF] text-[14.5px] font-medium text-[#1B1A16] transition-colors hover:bg-[#F7F4EE]"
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
