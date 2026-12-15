"use client"

import { useState } from "react"
import useSWR from "swr"
import { Loader2, UserPlus, Users } from "lucide-react"

import ClassFrame from "@/components/org/ClassFrame"
import { Button, EmptyState, Page, Pill, SectionTitle, formatDate, sendJson } from "@/components/org/OrgUI"
import fetcher from "@/lib/fetcher"
import { cn } from "@/lib/utils"

function AddByEmail({ cls, onAdded }) {
  const [emails, setEmails] = useState("")
  const [role, setRole] = useState("student")
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState([])

  async function add() {
    const list = [...new Set(emails.split(/[\s,;]+/).map((e) => e.trim()).filter(Boolean))]
    if (!list.length) return
    setBusy(true)
    const done = []
    for (const email of list) {
      try {
        const data = await sendJson(`/api/org/classes/${cls.id}/members/`, "POST", { email, role })
        done.push({ email, ok: true, text: data.created ? "Added" : "Already in the class (switched back on if it had ended)" })
      } catch (err) {
        done.push({ email, ok: false, text: err.message })
      }
    }
    setResults(done)
    setEmails(done.filter((r) => !r.ok).map((r) => r.email).join("\n"))
    setBusy(false)
    await onAdded()
  }

  const field =
    "w-full rounded-xl border border-white/[0.09] bg-[#1b1713] px-4 py-3 text-[15px] text-[#eee9e4] outline-none placeholder:text-[#5f564f] focus:border-[#c8864a]/50"

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6">
      <p className="font-serif text-[19px] text-[#eee9e4]">Add people by email</p>
      <p className="mt-1 text-[13px] leading-relaxed text-[#7b7067]">
        They need an Axion account first. Nobody is created or invited here. Students from a linked Canvas course join
        on their own when they open Axion from Canvas.
      </p>
      <textarea
        className={cn(field, "mt-4 min-h-[96px] resize-y font-mono text-[13px]")}
        placeholder={"student@school.edu.au\nanother@school.edu.au"}
        value={emails}
        onChange={(event) => setEmails(event.target.value)}
      />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        {cls.can_add_teachers ? (
          <select className={cn(field, "w-auto py-2")} value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="student">as students</option>
            <option value="teacher">as teachers</option>
          </select>
        ) : (
          <span />
        )}
        <Button disabled={busy || !emails.trim()} onClick={add}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />} Add
        </Button>
      </div>
      {!!results.length && (
        <ul className="mt-4 grid gap-1 text-[13px]">
          {results.map((r) => (
            <li key={r.email} className={r.ok ? "text-[#9fc29a]" : "text-[#ffb4ab]"}>
              <span className="font-mono">{r.email}</span>: {r.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Row({ m, cls, busy, onRemove }) {
  const removable = m.is_active && (m.role === "student" || cls.can_add_teachers)
  return (
    <tr className={cn("border-t border-white/[0.05]", !m.is_active && "opacity-50")}>
      <td className="px-5 py-3">
        <p className="text-[#eee9e4]">{m.user.name}</p>
        <p className="text-[12px] text-[#6c625a]">{m.user.email || m.user.username}</p>
      </td>
      <td className="px-5 py-3">
        <Pill tone={m.source === "canvas" ? "accent" : "muted"}>{m.source === "canvas" ? "Canvas" : "Manual"}</Pill>
      </td>
      <td className="px-5 py-3 text-[13px] text-[#8f847a]">
        {m.is_active ? `Since ${formatDate(m.added_at)}` : `Left ${formatDate(m.ended_at)}`}
      </td>
      <td className="px-5 py-3 text-right">
        {removable && (
          <Button variant="danger" disabled={busy === m.id} onClick={() => onRemove(m)}>
            Remove
          </Button>
        )}
      </td>
    </tr>
  )
}

function Table({ rows, ...rest }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.07]">
      <table className="w-full text-left text-[14px]">
        <tbody>
          {rows.map((m) => (
            <Row key={m.id} m={m} {...rest} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Roster({ cls }) {
  const [showEnded, setShowEnded] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(null)
  const url = `/api/org/classes/${cls.id}/members/${showEnded ? "?include_ended=true" : ""}`
  const { data, mutate } = useSWR(url, fetcher, { revalidateOnFocus: false })
  const members = data?.members || []
  const students = members.filter((m) => m.role === "student")
  const teachers = members.filter((m) => m.role === "teacher")

  async function remove(member) {
    if (!window.confirm(`Remove ${member.user.name} from ${cls.code}? Their work stays in Axion.`)) return
    setBusy(member.id)
    setError("")
    try {
      await sendJson(`/api/org/classes/${cls.id}/members/${member.id}/remove/`, "POST", {})
      await mutate()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0">
        {error && <p className="mb-4 text-[13px] text-[#ffb4ab]">{error}</p>}
        <SectionTitle
          action={
            <label className="inline-flex items-center gap-2 text-[13px] text-[#7b7067]">
              <input type="checkbox" checked={showEnded} onChange={(event) => setShowEnded(event.target.checked)} />
              Show people who left
            </label>
          }
        >
          Students · {students.filter((m) => m.is_active).length}
        </SectionTitle>
        {!data ? (
          <Loader2 className="size-6 animate-spin text-[#8f8982]" />
        ) : students.length ? (
          <Table rows={students} cls={cls} busy={busy} onRemove={remove} />
        ) : (
          <EmptyState icon={Users} title="No students yet">
            Add them by email, or link this class to a Canvas course and they join when they open Axion from Canvas.
          </EmptyState>
        )}
        <div className="mt-10">
          <SectionTitle>Teachers · {teachers.filter((m) => m.is_active).length}</SectionTitle>
          {teachers.length ? <Table rows={teachers} cls={cls} busy={busy} onRemove={remove} /> : <p className="text-[14px] text-[#6c625a]">No teacher assigned to this class directly.</p>}
        </div>
      </div>
      <div>
        <AddByEmail cls={cls} onAdded={mutate} />
      </div>
    </div>
  )
}

export default function ClassStudentsPage() {
  return (
    <ClassFrame teacherOnly>
      {(cls) => (
        <Page eyebrow={`${cls.course.title} · ${cls.code}`} title="Students" wide>
          <Roster cls={cls} />
        </Page>
      )}
    </ClassFrame>
  )
}
