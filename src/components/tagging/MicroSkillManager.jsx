"use client"

// Tags admin: Micro-Skill Attributes. Independent of the Layer 1 -> 2 -> 3 hierarchy:
// no parent, no layer, usable on any question of the subject (or every subject, if shared).

import { useState } from "react"
import useSWR from "swr"
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react"

import MathText from "@/components/MathText"
import fetcher from "@/lib/fetcher"
import { hasInlineMath } from "@/lib/inlineMath"

const API = "/api/questions/micro-skills/"

export function MicroSkillManager({ subject }) {
  const url = subject ? `${API}?subject_id=${subject.id}` : null
  const { data: skills = [], mutate, isLoading } = useSWR(url, fetcher)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [editing, setEditing] = useState(null) // { id, name, description }
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)

  async function send(path, method, body) {
    setBusy(true)
    setMessage("")
    try {
      const response = await fetch(path, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setMessage(data.detail || "Could not save that micro-skill.")
        return false
      }
      await mutate()
      return true
    } finally {
      setBusy(false)
    }
  }

  async function create(event) {
    event.preventDefault()
    if (!name.trim()) return
    if (await send(API, "POST", { subject_id: subject.id, name: name.trim(), description: description.trim() })) {
      setName("")
      setDescription("")
    }
  }

  return (
    <article className="rounded-3xl border border-ax-line/55 bg-ax-surface p-4 shadow-2xl shadow-ax-shadow/15">
      <div className="rounded-2xl border border-ax-tint/[0.055] bg-ax-tint/[0.025] p-4">
        <p className="text-[12px] font-medium text-ax-peri/60">Independent attributes</p>
        <h2 className="mt-2 text-[19px] font-semibold text-ax-text">Micro-Skills</h2>
        <p className="mt-2 max-w-3xl text-xs leading-5 text-ax-muted">
          Transferable techniques (equation rearrangement, graph interpretation, evaluating unfamiliar data…). They sit
          outside the Layer 1–3 hierarchy, so one micro-skill can apply to questions from any topic.
        </p>
      </div>

      <form onSubmit={create} className="mt-4 grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="New micro-skill"
          aria-label="Micro-skill name"
          className="h-10 rounded-xl border border-ax-line/55 bg-ax-tint/[0.035] px-4 text-sm text-ax-text outline-none focus:border-ax-peri-2/40"
        />
        <input
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Short definition (helps the AI suggest it accurately)"
          aria-label="Micro-skill description"
          className="h-10 rounded-xl border border-ax-line/55 bg-ax-tint/[0.035] px-4 text-sm text-ax-text outline-none focus:border-ax-peri-2/40"
        />
        <button
          type="submit"
          disabled={busy || !name.trim()}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-ax-line-strong/55 px-4 text-sm text-ax-peri-soft hover:bg-ax-surface-2 disabled:opacity-50"
        >
          <Plus className="size-4" /> Add
        </button>
      </form>
      <MathPreview name={name} description={description} />
      {message && <p className="mt-2 text-xs text-ax-bad-soft">{message}</p>}

      <ul className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {isLoading && (
          <li className="flex items-center gap-2 text-sm text-ax-muted">
            <Loader2 className="size-4 animate-spin" /> Loading micro-skills
          </li>
        )}
        {!isLoading && skills.length === 0 && <li className="text-sm text-ax-muted">No micro-skills yet.</li>}
        {skills.map((skill) =>
          editing?.id === skill.id ? (
            <li key={skill.id} className="grid gap-2 rounded-2xl border border-ax-line-strong/45 bg-ax-surface p-3">
              <input
                value={editing.name}
                onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                aria-label="Name"
                className="h-9 rounded-xl border border-ax-line/55 bg-ax-tint/[0.035] px-3 text-sm text-ax-text outline-none"
              />
              <textarea
                value={editing.description}
                onChange={(event) => setEditing({ ...editing, description: event.target.value })}
                aria-label="Description"
                rows={2}
                className="rounded-xl border border-ax-line/55 bg-ax-tint/[0.035] px-3 py-2 text-sm text-ax-text outline-none"
              />
              <MathPreview name={editing.name} description={editing.description} />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (await send(`${API}${skill.id}/`, "PATCH", { name: editing.name, description: editing.description })) setEditing(null)
                  }}
                  className="rounded-full border border-ax-line-strong/55 px-3 py-1 text-xs text-ax-peri-soft"
                >
                  Save
                </button>
                <button type="button" onClick={() => setEditing(null)} className="rounded-full px-3 py-1 text-xs text-ax-muted">
                  Cancel
                </button>
              </div>
            </li>
          ) : (
            <li key={skill.id} className="flex items-start gap-2 rounded-2xl border border-ax-line/55 bg-ax-surface p-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ax-text">
                  <MathText>{skill.name}</MathText>
                  {skill.subject_id == null && <span className="ml-2 text-[11.5px] font-normal text-ax-muted">shared</span>}
                </p>
                {skill.description && <p className="mt-1 text-xs leading-5 text-ax-muted"><MathText>{skill.description}</MathText></p>}
                <p className="mt-1 text-[12px] text-ax-muted">
                  {skill.question_count} question{skill.question_count === 1 ? "" : "s"}
                </p>
              </div>
              {skill.subject_id != null && (
                <>
                  <button
                    type="button"
                    onClick={() => setEditing({ id: skill.id, name: skill.name, description: skill.description || "" })}
                    className="rounded-full p-1.5 text-ax-muted hover:text-ax-peri-soft"
                    aria-label={`Edit ${skill.name}`}
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Delete "${skill.name}"? It is removed from ${skill.question_count} question(s).`)) {
                        send(`${API}${skill.id}/`, "DELETE")
                      }
                    }}
                    className="rounded-full p-1.5 text-ax-muted hover:text-ax-bad-soft"
                    aria-label={`Delete ${skill.name}`}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </>
              )}
            </li>
          )
        )}
      </ul>
    </article>
  )
}

// Shows how $maths$ in a name or description will look, only once there is some.
function MathPreview({ name, description }) {
  if (!hasInlineMath(name) && !hasInlineMath(description)) return null
  return (
    <div className="mt-2 rounded-xl border border-ax-line/55 bg-ax-tint/[0.02] px-3 py-2 text-xs text-ax-muted">
      <span className="mr-2 text-[11.5px] uppercase tracking-wide">Preview</span>
      {name && <MathText className="text-sm font-semibold text-ax-text">{name}</MathText>}
      {description && (
        <p className="mt-1 leading-5">
          <MathText>{description}</MathText>
        </p>
      )}
    </div>
  )
}
