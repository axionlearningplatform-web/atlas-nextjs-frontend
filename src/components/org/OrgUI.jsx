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

// eyebrow is a short line of context ("EC012 · Course"); codes in it read best in mono, so it is set small
// and quiet rather than in wide-spaced capitals. aside sits to the right of the title (a figure, usually).
export function Page({ eyebrow, title, accent, subtitle, actions, aside, children, wide = false }) {
  return (
    <main className="min-h-[calc(100vh-64px)] bg-ax-page px-6 pb-20 pt-12 text-ax-text md:px-12 lg:px-16">
      <section className={cn("ax-rise mx-auto w-full", wide ? "max-w-7xl" : "max-w-6xl")}>
        <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <div className="min-w-0 max-w-3xl">
            {eyebrow && <p className="font-mono text-[12.5px] tracking-[0.01em] text-ax-muted">{eyebrow}</p>}
            <h1 className="mt-3 text-[clamp(1.85rem,2.8vw,2.4rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-ax-text">
              {title}
              {accent && <span className="text-ax-peri-soft"> {accent}</span>}
            </h1>
            {subtitle && <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-ax-text-2">{subtitle}</p>}
            {actions && <div className="mt-7 flex flex-wrap gap-3">{actions}</div>}
          </div>
          {aside && <div className="hidden shrink-0 lg:block">{aside}</div>}
        </header>
        <div className="mb-12 mt-10 h-px bg-ax-line" />
        {children}
      </section>
    </main>
  )
}

export function Loading() {
  return (
    <main className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-ax-page text-ax-muted">
      <Loader2 className="size-6 animate-spin" />
    </main>
  )
}

export function NotAvailable({ title = "Not available", children }) {
  return (
    <Page title={title}>
      <p className="max-w-xl text-[15px] leading-relaxed text-ax-text-2">
        {children || "This page does not exist, or your account cannot open it. If you think it should, ask your coordinator."}
      </p>
      <Link href="/dashboard" className="mt-6 inline-flex items-center gap-2 text-[15px] font-medium text-ax-peri-soft hover:text-ax-peri-4">
        Back to My Atlas <ArrowRight className="size-4" />
      </Link>
    </Page>
  )
}

// Sections use a sentence-case serif heading. count sits beside it in small muted figures.
export function SectionTitle({ children, action, count }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <h2 className="flex items-baseline gap-3 text-[21px] font-semibold leading-tight tracking-[-0.01em] text-ax-text">
        {children}
        {count !== undefined && count !== null && <span className="font-sans text-[14px] tabular-nums text-ax-muted">{count}</span>}
      </h2>
      {action}
    </div>
  )
}

export function Panel({ className, children }) {
  return <div className={cn("rounded-2xl border border-ax-line bg-ax-surface p-6", className)}>{children}</div>
}

export function EmptyState({ icon: Icon, title, children, className }) {
  return (
    <div className={cn("rounded-2xl border border-dashed border-ax-line px-6 py-12 text-center", className)}>
      {Icon && (
        <span className="mx-auto mb-4 flex size-10 items-center justify-center rounded-full border border-ax-line text-ax-muted">
          <Icon className="size-[18px]" strokeWidth={1.6} />
        </span>
      )}
      <p className="text-[16.5px] text-ax-text font-semibold">{title}</p>
      {children && <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-ax-muted">{children}</p>}
    </div>
  )
}

// One figure. Stats in a row share borders (see StatRow) so they read as a single instrument panel.
export function Stat({ label, value, hint, accent = false }) {
  const empty = value === null || value === undefined
  return (
    <div className="rounded-2xl border border-ax-line bg-ax-surface px-6 py-5">
      <StatBody label={label} value={value} hint={hint} empty={empty} accent={accent} />
    </div>
  )
}

function StatBody({ label, value, hint, empty, accent }) {
  return (
    <>
      <p className="text-[13.5px] text-ax-text-2">{label}</p>
      <p className={cn("mt-2 text-[32px] leading-none tracking-[-0.01em] font-semibold", empty ? "text-ax-muted" : accent ? "text-ax-peri-soft" : "text-ax-text")}>
        {empty ? "—" : value}
      </p>
      {hint && <p className="mt-2.5 text-[12.5px] text-ax-muted">{hint}</p>}
    </>
  )
}

export function StatRow({ items }) {
  return (
    <div className="grid overflow-hidden rounded-2xl border border-ax-line bg-ax-surface sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item, index) => (
        <div
          key={item.label}
          className={cn(
            "px-6 py-5",
            index > 0 && "border-t border-ax-line sm:border-t-0",
            index % 2 === 1 && "sm:border-l",
            index >= 2 && "sm:border-t lg:border-t-0",
            index > 0 && "lg:border-l"
          )}
        >
          <StatBody {...item} empty={item.value === null || item.value === undefined} />
        </div>
      ))}
    </div>
  )
}

// Small status words. "running" and "published" carry a dot, the way the course lists show them.
export function Pill({ children, tone = "muted" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-medium",
        tone === "accent" && "bg-ax-peri/[0.12] text-ax-peri-2",
        tone === "muted" && "bg-ax-raised text-ax-text-2",
        tone === "quiet" && "border border-ax-line text-ax-muted",
        tone === "good" && "bg-ax-good/[0.1] text-ax-good"
      )}
    >
      {children}
    </span>
  )
}

export function StatusDot({ tone = "off", children, className }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-[13.5px]", tone === "on" ? "text-ax-peri-soft" : tone === "good" ? "text-ax-good" : "text-ax-muted", className)}>
      <span
        className={cn(
          "size-1.5 rounded-full",
          tone === "on" && "bg-ax-peri",
          tone === "good" && "bg-ax-good",
          tone === "off" && "border border-ax-muted bg-transparent",
          tone === "mark" && "bg-ax-mark"
        )}
      />
      {children}
    </span>
  )
}

// Ivory primary, outlined secondary, plain danger. Colour is kept for links and state, not buttons.
export function Button({ children, variant = "primary", className, ...props }) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[14px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45",
        variant === "primary" && "bg-ax-text text-ax-page hover:bg-ax-text-max",
        variant === "ghost" && "border border-ax-line-strong text-ax-text hover:border-ax-faint-2 hover:bg-ax-raised",
        variant === "danger" && "text-ax-bad hover:bg-ax-bad/10",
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

  if (!items.length) {
    return (
      <div className="flex items-center gap-4 rounded-2xl border border-ax-line bg-ax-surface px-6 py-5">
        <Megaphone className="size-[18px] shrink-0 text-ax-muted" strokeWidth={1.6} />
        <p className="text-[15.5px] text-ax-text-2">{empty}</p>
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-ax-line bg-ax-surface">
      {error && <p className="px-6 pt-4 text-[13px] text-ax-bad">{error}</p>}
      {items.map((item) => (
        <article key={item.id} className="border-t border-ax-line px-6 py-5 first:border-t-0">
          <div className="flex flex-wrap items-center gap-2">
            {showAudience && (
              <Pill tone="accent">
                {SCOPE_LABEL[item.scope]}
                {item.audience && item.scope !== "organization" ? ` · ${item.audience}` : ""}
              </Pill>
            )}
            {item.status !== "published" && <Pill tone="quiet">{item.status}</Pill>}
            <span className="text-[12.5px] text-ax-muted">
              {item.author}
              {item.author ? " · " : ""}
              {formatDate(item.published_at || item.created_at, true)}
            </span>
          </div>
          <h3 className="mt-2.5 text-[17px] leading-snug text-ax-text font-semibold">{item.title}</h3>
          <p className="mt-1.5 max-w-3xl whitespace-pre-line text-[15px] leading-relaxed text-ax-text-2">{item.body}</p>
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
    "w-full rounded-xl border border-ax-line bg-ax-page px-4 py-3 text-[15px] text-ax-text outline-none transition-colors placeholder:text-ax-faint focus:border-ax-peri/60"

  return (
    <Panel className="w-full">
      <div className="grid gap-3">
        {targets.length > 1 && (
          <label className="grid gap-1.5 text-[13px] font-medium text-ax-text-2">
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
        {targets.length === 1 && <p className="text-[13px] text-ax-muted">Sent to {targets[0].label}</p>}
        <input className={field} maxLength={200} placeholder="Title" value={title} onChange={(event) => setTitle(event.target.value)} />
        <textarea
          className={cn(field, "min-h-[130px] resize-y")}
          maxLength={10000}
          placeholder="What do people need to know?"
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
        {error && <p className="text-[13px] text-ax-bad">{error}</p>}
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

// A class's stream. Accelerated runs one term ahead of school (its course Term 1 starts in school Term 4).
export const STREAMS = [
  { value: "standard", label: "Standard", hint: "Follows the school terms" },
  { value: "accelerated", label: "Accelerated", hint: "One term ahead of school" },
]

export function streamLabel(value) {
  return STREAMS.find((s) => s.value === value)?.label || "Standard"
}

export function StreamPicker({ value, onChange, disabled = false, size = "md" }) {
  return (
    <div role="radiogroup" aria-label="Stream" className="inline-flex rounded-xl border border-ax-line bg-ax-page p-1">
      {STREAMS.map((s) => {
        const on = value === s.value
        return (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={on}
            title={s.hint}
            disabled={disabled}
            onClick={() => onChange(s.value)}
            className={cn(
              "rounded-lg font-medium transition-colors disabled:cursor-not-allowed",
              size === "sm" ? "px-3 py-1.5 text-[13px]" : "px-3.5 py-[7px] text-[13.5px]",
              on ? "bg-ax-raised text-ax-text shadow-[0_1px_2px_color-mix(in_srgb,var(--ax-shadow)_18%,transparent)]" : "text-ax-muted hover:text-ax-text"
            )}
          >
            {s.label}
          </button>
        )
      })}
    </div>
  )
}
