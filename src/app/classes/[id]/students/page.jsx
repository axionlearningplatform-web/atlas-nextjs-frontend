"use client"

import { useState } from "react"
import useSWR from "swr"
import { Check, Loader2, Plus, Search, UserPlus, Users } from "lucide-react"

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

const inputCls =
  "w-full rounded-xl border border-white/[0.09] bg-[#1b1713] px-4 py-2.5 text-[14px] text-[#eee9e4] outline-none placeholder:text-[#5f564f] focus:border-[#c8864a]/50"

/** Students on the course's list (from Canvas) who are not in this class yet: tick or add one at a time. */
function FromCourse({ cls, onAdded }) {
  const { data, mutate } = useSWR(`/api/org/classes/${cls.id}/course-students/`, fetcher, { revalidateOnFocus: false })
  const [query, setQuery] = useState("")
  const [onlyFree, setOnlyFree] = useState(true)
  const [picked, setPicked] = useState(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const all = (data?.students || []).filter((s) => !s.classes.some((c) => c.id === cls.id))
  const q = query.trim().toLowerCase()
  const shown = all.filter(
    (s) => (!onlyFree || !s.classes.length) && (!q || `${s.user.name} ${s.user.email} ${s.user.username}`.toLowerCase().includes(q)),
  )

  function toggle(id) {
    const next = new Set(picked)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setPicked(next)
  }

  async function add(ids) {
    setBusy(true)
    setError("")
    for (const id of ids) {
      try {
        await sendJson(`/api/org/classes/${cls.id}/members/`, "POST", { user_id: id, role: "student" })
      } catch (err) {
        setError(err.message)
      }
    }
    setPicked(new Set())
    setBusy(false)
    await Promise.all([mutate(), onAdded()])
  }

  return (
    <div className="rounded-2xl border border-[#c8864a]/25 bg-[#c8864a]/[0.04] p-6">
      <p className="font-serif text-[19px] text-[#eee9e4]">Add from {cls.course.title}</p>
      <p className="mt-1 text-[13px] leading-relaxed text-[#7b7067]">
        Students who joined the course from Canvas. Once you add them here they can use Axion through this class.
      </p>
      <div className="relative mt-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#5f564f]" />
        <input className={cn(inputCls, "pl-9")} placeholder="Search by name or email" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <label className="mt-3 inline-flex items-center gap-2 text-[13px] text-[#7b7067]">
        <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />
        Only students without a class
      </label>
      {error && <p className="mt-2 text-[13px] text-[#ffb4ab]">{error}</p>}
      {!data ? (
        <Loader2 className="mt-4 size-5 animate-spin text-[#8f8982]" />
      ) : !shown.length ? (
        <p className="mt-4 text-[13px] text-[#6c625a]">{all.length ? "Nobody matches." : "Everyone on the list is already in this class."}</p>
      ) : (
        <ul className="mt-3 max-h-[360px] divide-y divide-white/[0.05] overflow-auto rounded-xl border border-white/[0.06]">
          {shown.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
              <input type="checkbox" checked={picked.has(s.user.id)} onChange={() => toggle(s.user.id)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] text-[#eee9e4]">{s.user.name}</p>
                <p className="truncate text-[12px] text-[#6c625a]">
                  {s.user.email || s.user.username}
                  {!!s.classes.length && ` · in ${s.classes.map((c) => c.code).join(", ")}`}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => add([s.user.id])}
                className="rounded-lg p-1.5 text-[#c8864a] hover:bg-[#c8864a]/10 disabled:opacity-40"
                aria-label={`Add ${s.user.name}`}
              >
                <Plus className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!!shown.length && (
        <div className="mt-3 flex justify-end gap-2">
          {!!picked.size && (
            <Button disabled={busy} onClick={() => add([...picked])}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Add {picked.size} ticked
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

/** Coordinators: find a teacher by name or email and put them on this class. */
function AssignTeacher({ cls, onAdded }) {
  const [query, setQuery] = useState("")
  const [message, setMessage] = useState("")
  const term = query.trim()
  const { data } = useSWR(term.length >= 2 ? `/api/org/subjects/${cls.course.slug}/people/?q=${encodeURIComponent(term)}` : null, fetcher, {
    revalidateOnFocus: false,
    keepPreviousData: true,
  })

  async function assign(person) {
    setMessage("")
    try {
      const res = await sendJson(`/api/org/classes/${cls.id}/members/`, "POST", { user_id: person.id, role: "teacher" })
      setMessage(res.created ? `${person.name} now teaches ${cls.code}.` : `${person.name} already teaches ${cls.code}.`)
      setQuery("")
      await onAdded()
    } catch (err) {
      setMessage(err.message)
    }
  }

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6">
      <p className="font-serif text-[19px] text-[#eee9e4]">Assign a teacher</p>
      <p className="mt-1 text-[13px] text-[#7b7067]">Search anyone with an Axion account, including yourself.</p>
      <div className="relative mt-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#5f564f]" />
        <input className={cn(inputCls, "pl-9")} placeholder="Name or email" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {term.length >= 2 && (
        <ul className="mt-2 divide-y divide-white/[0.05] rounded-xl border border-white/[0.06]">
          {(data?.people || []).map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => assign(p)} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-white/[0.03]">
                <span className="min-w-0">
                  <span className="block truncate text-[14px] text-[#eee9e4]">{p.name}</span>
                  <span className="block truncate text-[12px] text-[#6c625a]">{p.email || p.username}</span>
                </span>
                <UserPlus className="size-4 shrink-0 text-[#c8864a]" />
              </button>
            </li>
          ))}
          {data && !data.people.length && <li className="px-3 py-2.5 text-[13px] text-[#6c625a]">Nobody found.</li>}
        </ul>
      )}
      {message && <p className="mt-3 text-[13px] text-[#9fc29a]">{message}</p>}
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
            Add them from the course list on the right, or by email.
          </EmptyState>
        )}
        <div className="mt-10">
          <SectionTitle>Teachers · {teachers.filter((m) => m.is_active).length}</SectionTitle>
          {teachers.length ? <Table rows={teachers} cls={cls} busy={busy} onRemove={remove} /> : <p className="text-[14px] text-[#6c625a]">No teacher assigned to this class directly.</p>}
        </div>
      </div>
      <div className="grid content-start gap-5">
        <FromCourse cls={cls} onAdded={mutate} />
        {cls.can_add_teachers && <AssignTeacher cls={cls} onAdded={mutate} />}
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
