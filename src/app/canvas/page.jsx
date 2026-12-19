"use client"

import { useState } from "react"
import useSWR from "swr"
import { Check, Copy, Link2, Loader2, RefreshCw } from "lucide-react"

import { Button, EmptyState, Loading, NotAvailable, Page, Pill, SectionTitle, formatDate, sendJson } from "@/components/org/OrgUI"
import fetcher from "@/lib/fetcher"
import { cn } from "@/lib/utils"

const URL_ = "/api/org/canvas/"
const field =
  "w-full rounded-xl border border-white/[0.09] bg-[#1b1713] px-4 py-2.5 text-[14px] text-[#eee9e4] outline-none placeholder:text-[#5f564f] focus:border-[#c8864a]/50"

function Step({ n, title, who, done, children }) {
  return (
    <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={cn(
            "grid size-7 place-items-center rounded-full text-[13px] font-semibold",
            done ? "bg-[#9fc29a]/20 text-[#9fc29a]" : "bg-[#c8864a]/15 text-[#e0a46c]",
          )}
        >
          {done ? <Check className="size-4" /> : n}
        </span>
        <h2 className="font-serif text-[21px] text-[#eee9e4]">{title}</h2>
        <Pill tone={who.startsWith("In Canvas") ? "quiet" : "accent"}>{who}</Pill>
      </div>
      <div className="mt-4 text-[14px] leading-relaxed text-[#a99d92]">{children}</div>
    </section>
  )
}

function CopyRow({ label, value }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-center gap-3 border-t border-white/[0.05] py-2.5 first:border-t-0">
      <span className="w-56 shrink-0 text-[13px] text-[#7b7067]">{label}</span>
      <code className="min-w-0 flex-1 truncate font-mono text-[13px] text-[#eee9e4]">{value}</code>
      <button
        type="button"
        className="rounded-lg p-1.5 text-[#c8864a] hover:bg-[#c8864a]/10"
        aria-label={`Copy ${label}`}
        onClick={async () => {
          await navigator.clipboard?.writeText(value)
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        }}
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      </button>
    </div>
  )
}

function Connect({ onDone }) {
  const [canvasUrl, setCanvasUrl] = useState("")
  const [clientId, setClientId] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError("")
    try {
      await sendJson(`${URL_}connect/`, "POST", { canvas_url: canvasUrl, client_id: clientId })
      await onDone()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="mt-2 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
      <input className={field} placeholder="yourschool.instructure.com" value={canvasUrl} onChange={(e) => setCanvasUrl(e.target.value)} />
      <input className={cn(field, "font-mono")} placeholder="Client ID, e.g. 10000000000123" value={clientId} onChange={(e) => setClientId(e.target.value)} />
      <Button type="submit" disabled={busy || !canvasUrl.trim() || !clientId.trim()}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />} Connect
      </Button>
      {error && <p className="text-[13px] text-[#ffb4ab] sm:col-span-3">{error}</p>}
    </form>
  )
}

function CanvasCourseRow({ item, courses, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const classLinked = !!item.class

  async function link(courseId) {
    setBusy(true)
    setMessage("")
    try {
      await sendJson(`${URL_}courses/${item.id}/`, "POST", { course_id: courseId ? Number(courseId) : null })
      await onChanged()
    } catch (err) {
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function sync() {
    setBusy(true)
    setMessage("")
    try {
      const { counts } = await sendJson(`${URL_}courses/${item.id}/sync/`, "POST", {})
      setMessage(`Synced: ${counts.added} new, ${counts.already_in} already there, ${counts.ended} removed.`)
      await onChanged()
    } catch (err) {
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <tr className="border-t border-white/[0.05] align-top">
      <td className="px-5 py-4">
        <p className="text-[#eee9e4]">{item.title}</p>
        <p className="text-[12px] text-[#6c625a]">
          {item.canvas_course_id ? `Canvas course ${item.canvas_course_id} · ` : ""}first opened {formatDate(item.first_seen_at)}
        </p>
      </td>
      <td className="px-5 py-4">
        {classLinked ? (
          <p className="text-[13px] text-[#a99d92]">
            Linked to class <span className="font-mono text-[#e0a46c]">{item.class.code}</span> (older setup)
          </p>
        ) : (
          <select className={cn(field, "w-auto py-2")} disabled={busy} value={item.course?.id || ""} onChange={(e) => link(e.target.value)}>
            <option value="">Not linked</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        )}
        {message && <p className="mt-2 text-[12px] text-[#a99d92]">{message}</p>}
      </td>
      <td className="px-5 py-4 text-right">
        {(item.course || classLinked) && (
          <Button variant="ghost" disabled={busy || !item.can_sync} onClick={sync} title={item.can_sync ? "" : "Turn on Names and Roles in the developer key, then open Axion once from this course"}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Pull students now
          </Button>
        )}
      </td>
    </tr>
  )
}

export default function CanvasPage() {
  const { data, error, isLoading, mutate } = useSWR(URL_, fetcher, { revalidateOnFocus: false })
  if (isLoading) return <Loading />
  if (error || !data) return <NotAvailable>Only Head Coordinators can set up Canvas.</NotAvailable>

  const connected = data.connections.length > 0
  const opened = data.canvas_courses.length > 0
  const linked = data.canvas_courses.some((c) => c.course || c.class)

  return (
    <Page eyebrow="Head Coordinator" title="Canvas" subtitle="Connect Canvas once, then link each Canvas stream to an Axion course." wide>
      <div className="grid gap-5">
        <Step n={1} title="Create the Axion key" who="In Canvas · admin · once" done={connected}>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>
              Go to <b>Admin → Developer Keys</b> and click <b>+ Developer Key → + LTI Key</b>.
            </li>
            <li>
              Paste <b>link A</b> into <b>Redirect URIs</b>.
            </li>
            <li>
              Set <b>Method</b> to <b>Enter URL</b>, paste <b>link B</b>, and click <b>Save</b>.
            </li>
            <li>
              Switch the new key to <b>ON</b>, then copy the number in its <b>Details</b> column (the Client ID) into step 2.
            </li>
          </ol>
          <div className="mt-4 rounded-xl border border-white/[0.06] px-4">
            <CopyRow label="A · Redirect URIs" value={data.axion.redirect_uri} />
            <CopyRow label="B · Enter URL" value={data.axion.config_url} />
          </div>
          <details className="mt-3 text-[13px] text-[#7b7067]">
            <summary className="cursor-pointer">Typing the key in by hand (Manual Entry)? Use these too</summary>
            <div className="mt-2 rounded-xl border border-white/[0.06] px-4">
              <CopyRow label="Target Link URI" value={data.axion.target_link_uri} />
              <CopyRow label="OpenID Connect Initiation Url" value={data.axion.login_url} />
              <CopyRow label="Public JWK URL" value={data.axion.jwk_url} />
            </div>
          </details>
        </Step>

        <Step n={2} title="Connect it to Axion" who="Here · once" done={connected}>
          {connected ? (
            data.connections.map((c) => (
              <p key={c.id}>
                Connected to <b>{c.canvas_url}</b> · Client ID <span className="font-mono">{c.client_id}</span>
              </p>
            ))
          ) : (
            <>
              <p>Paste your school&apos;s Canvas address and the Client ID from step 1.</p>
              <Connect onDone={mutate} />
            </>
          )}
        </Step>

        <Step n={3} title="Add Axion to a Canvas course" who="In Canvas · teacher · each course" done={opened}>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>
              In the Canvas course, go to <b>Settings → Apps → + App</b>.
            </li>
            <li>
              Choose <b>By Client ID</b>, paste{" "}
              {connected ? <span className="font-mono text-[#eee9e4]">{data.connections[0]?.client_id}</span> : "the Client ID"}, and click{" "}
              <b>Submit</b>, then <b>Install</b>.
            </li>
            <li>
              Click <b>Axion</b> in the course menu on the left. The course then appears below.
            </li>
          </ol>
        </Step>

        <Step n={4} title="Choose its Axion course" who="Here · each course" done={linked}>
          <p>
            Pick the Axion course next to the Canvas course below. That&apos;s it: students who click <b>Axion</b> in Canvas
            land on that course&apos;s list, ready for their teacher to add them to a class.
          </p>
        </Step>
      </div>

      <section className="mt-12">
        <SectionTitle>Canvas courses · {data.canvas_courses.length}</SectionTitle>
        {opened ? (
          <div className="overflow-hidden rounded-2xl border border-white/[0.07]">
            <table className="w-full text-left text-[14px]">
              <tbody>
                {data.canvas_courses.map((item) => (
                  <CanvasCourseRow key={item.id} item={item} courses={data.courses} onChanged={mutate} />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={Link2} title="No Canvas courses yet">
            A Canvas course shows up here the first time someone opens Axion from it.
          </EmptyState>
        )}
      </section>
    </Page>
  )
}
