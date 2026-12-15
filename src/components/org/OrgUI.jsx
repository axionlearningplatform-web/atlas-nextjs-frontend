"use client"

import Link from "next/link"
import { useState } from "react"
import useSWR from "swr"
import { ArrowRight, Loader2, Megaphone } from "lucide-react"

import fetcher from "@/lib/fetcher"
import { cn } from "@/lib/utils"

export const ORG_ME_URL = "/api/org/me/"

// Classes, subjects and organisations this person can open. SWR shares one request between the
// sidebar and the page.
export function useOrgMe() {
  return useSWR(ORG_ME_URL, fetcher, { revalidateOnFocus: false })
}

export function useClassDetail(classId) {
  return useSWR(classId ? `/api/org/classes/${classId}/` : null, fetcher, { revalidateOnFocus: false })
}

export async function sendJson(url, method, body) {
  const response = await fetch(url, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(typeof data.detail === "string" ? data.detail : "That did not work. Try again.")
    error.status = response.status
    throw error
  }
  return data
}

export function formatDate(value, withTime = false) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  })
}

export function Page({ eyebrow, title, accent, subtitle, actions, children, wide = false }) {
  return (
    <main className="min-h-[calc(100vh-64px)] bg-[#16130f] px-6 py-12 text-[#eee9e4] md:px-12 lg:px-16">
      <section className={cn("mx-auto w-full", wide ? "max-w-7xl" : "max-w-6xl")}>
        <header className="flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0">
            {eyebrow && (
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#c8864a]/60">{eyebrow}</p>
            )}
            <h1 className="mt-4 font-serif text-[clamp(2.1rem,3.6vw,3.4rem)] font-medium leading-[1.02] text-[#eee9e4]">
              {title}
              {accent && <span className="italic text-[#c8864a]"> {accent}</span>}
            </h1>
            {subtitle && <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-[#8f847a]">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
        </header>
        <div className="my-10 h-px bg-white/[0.07]" />
        {children}
      </section>
    </main>
  )
}

export function Loading() {
  return (
    <main className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-[#16130f] text-[#8f8982]">
      <Loader2 className="size-7 animate-spin" />
    </main>
  )
}

export function NotAvailable({ title = "Not available", children }) {
  return (
    <Page title={title}>
      <p className="max-w-xl text-[15px] leading-relaxed text-[#8f847a]">
        {children || "This page does not exist, or your account cannot open it. If you think it should, ask your coordinator."}
      </p>
      <Link href="/dashboard" className="mt-6 inline-flex items-center gap-2 text-[15px] font-semibold text-[#c8864a] hover:text-[#e0a46c]">
        Back to My Axion <ArrowRight className="size-4" />
      </Link>
    </Page>
  )
}

export function SectionTitle({ children, action }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-4">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8f847a]">{children}</h2>
      {action}
    </div>
  )
}

export function Panel({ className, children }) {
  return <div className={cn("rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6", className)}>{children}</div>
}

export function EmptyState({ icon: Icon, title, children, className }) {
  return (
    <div className={cn("rounded-2xl border border-dashed border-white/[0.09] px-6 py-10 text-center", className)}>
      {Icon && (
        <span className="mx-auto mb-4 flex size-11 items-center justify-center rounded-xl bg-[#c8864a]/[0.08] text-[#c8864a]/80">
          <Icon className="size-5" />
        </span>
      )}
      <p className="font-serif text-[19px] text-[#ddd5cd]">{title}</p>
      {children && <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-[#7b7067]">{children}</p>}
    </div>
  )
}

export function Stat({ label, value, hint }) {
  const empty = value === null || value === undefined
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-5 py-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7b7067]">{label}</p>
      <p className={cn("mt-3 font-serif text-[34px] leading-none", empty ? "text-[#4f4740]" : "text-[#eee9e4]")}>
        {empty ? "—" : value}
      </p>
      {hint && <p className="mt-2 text-[12px] text-[#6c625a]">{hint}</p>}
    </div>
  )
}

export function Pill({ children, tone = "muted" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em]",
        tone === "accent" && "bg-[#c8864a]/[0.12] text-[#e0a46c]",
        tone === "muted" && "bg-white/[0.05] text-[#8f847a]",
        tone === "quiet" && "border border-white/[0.08] text-[#6c625a]"
      )}
    >
      {children}
    </span>
  )
}

export function Button({ children, variant = "primary", className, ...props }) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[14px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-[#c8864a] text-[#1a130d] hover:bg-[#d8975b]",
        variant === "ghost" && "border border-white/[0.09] text-[#ddd5cd] hover:border-[#c8864a]/40 hover:text-[#eee9e4]",
        variant === "danger" && "text-[#d79b8f] hover:bg-[#d79b8f]/10",
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
}

const SCOPE_LABEL = { organization: "Everyone", subject: "Subject", academic_group: "Group", class: "Class" }

export function AnnouncementList({ items = [], empty = "No announcements yet.", onChanged, showAudience = true }) {
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState("")

  async function setStatus(item, status) {
    setBusy(item.id)
    setError("")
    try {
      await sendJson(`/api/org/announcements/${item.id}/`, "PATCH", { status })
      await onChanged?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  if (!items.length) return <EmptyState icon={Megaphone} title={empty} />

  return (
    <div className="grid gap-3">
      {error && <p className="text-[13px] text-[#ffb4ab]">{error}</p>}
      {items.map((item) => (
        <article key={item.id} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-6 py-5">
          <div className="flex flex-wrap items-center gap-2">
            {showAudience && (
              <Pill tone="accent">
                {SCOPE_LABEL[item.scope]}
                {item.audience && item.scope !== "organization" ? ` · ${item.audience}` : ""}
              </Pill>
            )}
            {item.status !== "published" && <Pill tone="quiet">{item.status}</Pill>}
            <span className="text-[12px] text-[#6c625a]">
              {item.author}
              {item.author ? " · " : ""}
              {formatDate(item.published_at || item.created_at, true)}
            </span>
          </div>
          <h3 className="mt-3 font-serif text-[21px] leading-snug text-[#eee9e4]">{item.title}</h3>
          <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-[#b3a89e]">{item.body}</p>
          {item.can_edit && onChanged && (
            <div className="mt-4 flex gap-2">
              {item.status !== "published" && (
                <Button variant="ghost" disabled={busy === item.id} onClick={() => setStatus(item, "published")}>
                  Publish
                </Button>
              )}
              {item.status !== "archived" && (
                <Button variant="danger" disabled={busy === item.id} onClick={() => setStatus(item, "archived")}>
                  Archive
                </Button>
              )}
            </div>
          )}
        </article>
      ))}
    </div>
  )
}

// targets: [{ scope, id, label }] — the places this person may post to, first one chosen.
export function AnnouncementComposer({ targets = [], onPosted }) {
  const [open, setOpen] = useState(false)
  const [target, setTarget] = useState(0)
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  if (!targets.length) return null

  async function post(publish) {
    setBusy(true)
    setError("")
    try {
      const chosen = targets[target]
      await sendJson("/api/org/announcements/", "POST", { scope: chosen.scope, target_id: chosen.id, title, body, publish })
      setTitle("")
      setBody("")
      setOpen(false)
      await onPosted?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <Button variant="ghost" onClick={() => setOpen(true)}>
        <Megaphone className="size-4" /> New announcement
      </Button>
    )
  }

  const field =
    "w-full rounded-xl border border-white/[0.09] bg-[#1b1713] px-4 py-3 text-[15px] text-[#eee9e4] outline-none placeholder:text-[#5f564f] focus:border-[#c8864a]/50"

  return (
    <Panel className="w-full">
      <div className="grid gap-3">
        {targets.length > 1 && (
          <label className="grid gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-[#7b7067]">
            Send to
            <select className={field} value={target} onChange={(event) => setTarget(Number(event.target.value))}>
              {targets.map((item, index) => (
                <option key={`${item.scope}-${item.id}`} value={index}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {targets.length === 1 && <p className="text-[13px] text-[#7b7067]">Sent to {targets[0].label}</p>}
        <input className={field} maxLength={200} placeholder="Title" value={title} onChange={(event) => setTitle(event.target.value)} />
        <textarea
          className={cn(field, "min-h-[130px] resize-y")}
          maxLength={10000}
          placeholder="What do people need to know?"
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
        {error && <p className="text-[13px] text-[#ffb4ab]">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="danger" disabled={busy} onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button variant="ghost" disabled={busy || !title.trim() || !body.trim()} onClick={() => post(false)}>
            Save draft
          </Button>
          <Button disabled={busy || !title.trim() || !body.trim()} onClick={() => post(true)}>
            {busy && <Loader2 className="size-4 animate-spin" />} Publish
          </Button>
        </div>
      </div>
    </Panel>
  )
}
