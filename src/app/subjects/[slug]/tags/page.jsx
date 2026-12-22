"use client"

import { useMemo, useState } from "react"
import { useParams } from "next/navigation"
import ReactMarkdown from "react-markdown"
import remarkMath from "remark-math"

import { protectMathDollars } from "@/lib/questionText"
import rehypeKatex from "rehype-katex"
import useSWR from "swr"
import { ChevronRight, Loader2, Plus, Trash2 } from "lucide-react"

import NextSyllabusBanner from "@/components/syllabus/NextSyllabusBanner"
import { MicroSkillManager } from "@/components/tagging/MicroSkillManager"
import { TagListImport } from "@/components/tagging/TagListImport"
import fetcher from "@/lib/fetcher"
import { cn } from "@/lib/utils"

const SUBJECTS_API_URL = "/api/subjects/"
const TAGS_API_URL = "/api/questions/tags/"
const LAYERS = [
  { id: 1, title: "Topics", hint: "Organic, Inorganic, Physical", kind: "taxonomy" },
  { id: 2, title: "Subtopics", hint: "Alkanes, equations, equilibrium", kind: "taxonomy" },
  { id: 3, title: "Concepts", hint: "Solution types, method categories, content areas", kind: "taxonomy" },
]

function childrenOf(tags, parentId) {
  return tags.filter((tag) => (tag.parent_id || null) === (parentId || null))
}

function supportsRichTag(tagOrLayer) {
  const layer = typeof tagOrLayer === "number" ? tagOrLayer : tagOrLayer?.layer
  return layer === 3
}

function MarkdownInline({ value, fallback = "" }) {
  const content = String(value || fallback || "").trim()
  if (!content) return null

  return (
    <span className="atlas-question-math min-w-0 break-words [overflow-wrap:anywhere] [&_.katex]:whitespace-normal">
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          p: ({ children }) => <>{children}</>,
          strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
          em: ({ children }) => <em className="italic">{children}</em>,
        }}
      >
        {protectMathDollars(content)}
      </ReactMarkdown>
    </span>
  )
}

function TagDetailCard({ tag }) {
  if (!tag || !supportsRichTag(tag)) return null

  return (
    <div className="mt-2 min-w-0 rounded-xl border border-ax-line bg-ax-page p-4">
      <p className="text-[12.5px] text-ax-muted">
        Concept preview
      </p>
      <div className="mt-2 min-w-0 break-words text-[18px] leading-snug text-ax-text [overflow-wrap:anywhere]">
        <MarkdownInline value={tag.name} />
      </div>
      {tag.description && (
        <div className="mt-3 grid gap-2 text-sm leading-6 text-ax-text-2">
          <MarkdownInline value={tag.description} />
        </div>
      )}
    </div>
  )
}

function TagEditPanel({ tag, onUpdated }) {
  const [name, setName] = useState(tag.name)
  const [description, setDescription] = useState(tag.description || "")
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")

  async function saveTag(event) {
    event.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    setMessage("")

    const body = { name: name.trim() }
    if (supportsRichTag(tag)) {
      body.description = description.trim()
    }

    const response = await fetch(`${TAGS_API_URL}${tag.id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    const data = await response.json()
    setSaving(false)

    if (!response.ok) {
      setMessage(data.detail || "Could not update tag.")
      return
    }

    onUpdated()
  }

  return (
    <form
      className="mt-3 rounded-2xl border border-ax-line/55 bg-ax-sidebar p-3"
      onSubmit={saveTag}
    >
      <p className="text-[12px] font-medium text-ax-muted">
        Edit tag
      </p>
      <div className="mt-2 grid gap-2">
        {supportsRichTag(tag) ? (
          <textarea
            className="min-h-[72px] w-full resize-y rounded-xl border border-ax-line bg-ax-tint/[0.035] px-3 py-2 text-sm text-ax-text outline-none focus:border-ax-peri/50"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        ) : (
          <input
            className="h-10 w-full rounded-xl border border-ax-line bg-ax-tint/[0.035] px-3 text-sm text-ax-text outline-none focus:border-ax-peri/50"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        )}
        {supportsRichTag(tag) && (
          <textarea
            className="min-h-[72px] w-full resize-y rounded-xl border border-ax-line bg-ax-tint/[0.03] px-3 py-2 text-sm text-ax-text outline-none focus:border-ax-peri/50"
            placeholder="Descriptor"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        )}
      </div>
      {message && <p className="mt-2 text-xs text-ax-bad-soft">{message}</p>}
      <button
        type="submit"
        disabled={saving || !name.trim()}
        className="mt-3 inline-flex w-full items-center justify-center rounded-xl border border-ax-text bg-ax-text py-2 text-sm font-medium text-ax-page transition-colors hover:bg-ax-text-max disabled:opacity-50"
      >
        {saving ? <Loader2 className="size-4 animate-spin" /> : "Save changes"}
      </button>
    </form>
  )
}

function TagPill({ tag, active, deleting, onClick, onDelete }) {
  const terminalTag = supportsRichTag(tag)

  return (
    <button
      type="button"
      disabled={deleting}
      onClick={onClick}
      className={cn(
        "group flex w-full min-w-0 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
        active
          ? "border-ax-peri/50 bg-ax-peri/10 text-ax-text"
          : "border-transparent text-ax-text-b hover:bg-ax-raised",
        deleting && "cursor-wait opacity-70"
      )}
    >
      <span className="min-w-0 flex-1 overflow-hidden">
        <span className="block min-w-0 whitespace-normal break-words text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">
          {supportsRichTag(tag) ? <MarkdownInline value={tag.name} /> : tag.name}
        </span>
        <span className="mt-1 block text-[12px] text-ax-muted">
          Layer {tag.layer}
          {!terminalTag && <> · {tag.children_count || 0} child tags</>}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <span
          className="inline-flex size-7 items-center justify-center rounded-full text-ax-muted opacity-0 transition-opacity hover:bg-ax-bad/10 hover:text-ax-bad-soft group-hover:opacity-100"
          onClick={(event) => {
            event.stopPropagation()
            if (!deleting) onDelete()
          }}
        >
          {deleting ? (
            <Loader2 className="size-3.5 animate-spin text-ax-peri" />
          ) : (
            <Trash2 className="size-3.5" />
          )}
        </span>
        <ChevronRight className="size-4 text-ax-peri/70" />
      </span>
    </button>
  )
}

function CreateTagForm({ layer, kind = "taxonomy", parent, subjectId, onCreated }) {
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [previewOpen, setPreviewOpen] = useState(false)
  const [message, setMessage] = useState("")
  const [saving, setSaving] = useState(false)
  const rich = supportsRichTag(layer)

  async function createTag(event) {
    event.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    setMessage("")

    const response = await fetch(TAGS_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        subject_id: subjectId,
        parent_id: parent?.id || null,
        layer,
        tag_kind: kind,
        description: rich ? description.trim() : "",
        visual: "",
      }),
    })
    const data = await response.json()
    setSaving(false)

    if (!response.ok) {
      setMessage(data.detail || "Could not create tag.")
      return
    }

    setName("")
    setDescription("")
    onCreated()
  }

  return (
    <form className="mt-4" onSubmit={createTag}>
      <p className="text-[12px] font-medium text-ax-muted">
        {parent ? `Under ${parent.name}` : "Root topic"}
      </p>
      <div className="mt-3 flex gap-2">
        {rich ? (
          <textarea
            className="min-h-10 min-w-0 flex-1 resize-y rounded-xl border border-ax-line bg-ax-tint/[0.035] px-3 py-2 text-sm leading-6 text-ax-text outline-none transition-colors placeholder:text-ax-faint focus:border-ax-peri/50"
            placeholder="New concept with LaTeX, e.g. $\\arg(z)$"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        ) : (
          <input
            className="h-10 min-w-0 flex-1 rounded-xl border border-ax-line bg-ax-tint/[0.035] px-3 text-sm text-ax-text outline-none transition-colors placeholder:text-ax-faint focus:border-ax-peri/50"
            placeholder={`New ${LAYERS[layer - 1].title.replace(/s$/, "").toLowerCase()}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        )}
        <button
          type="submit"
          disabled={saving || !name.trim()}
          className="inline-flex size-10 items-center justify-center rounded-xl border border-ax-line-strong text-ax-text transition-colors hover:bg-ax-raised disabled:opacity-50"
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
        </button>
      </div>
      {rich && (
        <textarea
          className="mt-2 min-h-20 w-full resize-y rounded-xl border border-ax-line bg-ax-tint/[0.03] px-3 py-2 text-sm leading-6 text-ax-text outline-none placeholder:text-ax-faint focus:border-ax-peri/50"
          placeholder="Optional"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      )}
      {rich && (
        <>
          <button
            type="button"
            className="mt-2 rounded-lg border border-ax-line-strong px-3 py-1.5 text-[12.5px] text-ax-text-2 transition-colors hover:text-ax-text"
            onClick={() => setPreviewOpen((open) => !open)}
          >
            {previewOpen ? "Hide preview" : "Preview"}
          </button>
          {previewOpen && (
            <div className="mt-2 rounded-xl border border-ax-line/55 bg-ax-well p-3 text-ax-text">
              <div className="text-[16px]">
                <MarkdownInline value={name} fallback="Tag name preview" />
              </div>
              {description && (
                <div className="mt-2 grid gap-1 text-sm text-ax-text-2">
                  <MarkdownInline value={description} />
                </div>
              )}
            </div>
          )}
        </>
      )}
      {message && <p className="mt-2 text-xs text-ax-bad-soft">{message}</p>}
    </form>
  )
}

export default function SubjectTagsPage() {
  const params = useParams()
  const { data: subjects = [] } = useSWR(SUBJECTS_API_URL, fetcher)
  const subject = subjects.find((item) => item.slug === params.slug)
  const tagsUrl = subject ? `${TAGS_API_URL}?subject_id=${subject.id}` : null
  const { data: tags = [], mutate, isLoading } = useSWR(tagsUrl, fetcher)
  const [selected, setSelected] = useState({})
  const [deletingTagId, setDeletingTagId] = useState(null)

  const visibleByLayer = useMemo(() => {
    const layer1 = tags.filter((tag) => tag.layer === 1)
    const layer2 = selected[1]
      ? childrenOf(tags, selected[1].id).filter((tag) => tag.layer === 2)
      : []
    const layer3 = selected[2]
      ? childrenOf(tags, selected[2].id).filter((tag) => tag.layer === 3)
      : []
    return { 1: layer1, 2: layer2, 3: layer3 }
  }, [selected, tags])

  function selectTag(layer, tag) {
    setSelected((current) => {
      const alreadySelected = current[layer]?.id === tag.id
      const next = { ...current }
      if (alreadySelected) {
        delete next[layer]
      } else {
        next[layer] = tag
      }
      if (layer === 1) {
        delete next[2]
        delete next[3]
      }
      if (layer === 2) {
        delete next[3]
      }
      return next
    })
  }

  async function deleteTag(tag) {
    if (deletingTagId) return
    setDeletingTagId(tag.id)
    try {
      const response = await fetch(`${TAGS_API_URL}${tag.id}/`, { method: "DELETE" })
      if (response.ok) {
        setSelected((current) => {
          const next = { ...current }
          Object.entries(next).forEach(([layer, value]) => {
            if (value.id === tag.id) delete next[layer]
          })
          return next
        })
        mutate()
      }
    } finally {
      setDeletingTagId(null)
    }
  }

  if (!subject) {
    return (
      <main className="min-h-[calc(100vh-64px)] bg-ax-page p-10 text-ax-text-e">
        Loading subject tags...
      </main>
    )
  }

  return (
    <main className="min-h-[calc(100vh-64px)] bg-ax-page px-6 pb-20 pt-12 text-ax-text md:px-12 lg:px-16">
      <section className="ax-rise mx-auto flex w-full max-w-[1500px] flex-col gap-10">
        <div>
          <p className="font-mono text-[12.5px] text-ax-muted">
            {subject.title || subject.name} · Syllabus
          </p>
          <h1 className="mt-3 text-[clamp(1.85rem,2.8vw,2.4rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-ax-text">
            Syllabus tags
          </h1>
        </div>

        <NextSyllabusBanner subject={subject} />

        <TagListImport subject={subject} onCreated={mutate} />

        <div className="grid min-w-0 overflow-hidden rounded-2xl border border-ax-line bg-ax-surface xl:grid-cols-3 xl:divide-x xl:divide-ax-line max-xl:divide-y max-xl:divide-ax-line">
          {LAYERS.map((layer) => {
            const parent = layer.id === 1 ? null : selected[layer.id - 1]
            const locked = layer.id > 1 && !parent
            const items = visibleByLayer[layer.id] || []

            return (
              <article
                key={layer.id}
                className={cn(
                  "min-w-0 overflow-hidden p-5 xl:min-h-[520px]",
                  locked && "bg-ax-page/60"
                )}
              >
                <div className={cn("border-b border-ax-line pb-4", locked && "opacity-55")}>
                  <p className="font-mono text-[12px] text-ax-muted">
                    Layer {layer.id}
                  </p>
                  <h2 className="mt-1.5 text-[19px] font-semibold text-ax-text">
                    {layer.title}
                  </h2>
                  <p className="mt-1 text-[13px] leading-5 text-ax-muted">e.g. {layer.hint}</p>
                </div>

                {locked ? (
                  <div className="mt-4 rounded-xl border border-dashed border-ax-line p-4 text-[14px] leading-6 text-ax-muted">
                    Select a layer {layer.id - 1} tag first.
                  </div>
                ) : (
                  <>
                    <CreateTagForm
                      layer={layer.id}
                      kind={layer.kind}
                      parent={parent}
                      subjectId={subject.id}
                      onCreated={mutate}
                    />
                    <div className="mt-4 grid min-w-0 gap-2">
                      {isLoading && layer.id === 1 && (
                        <div className="flex items-center gap-2 rounded-2xl border border-ax-line/55 bg-ax-surface px-4 py-3 text-sm text-ax-muted">
                          <Loader2 className="size-4 animate-spin" />
                          Loading tags
                        </div>
                      )}
                      {items.map((tag) => (
                        <div key={tag.id}>
                          <TagPill
                            tag={tag}
                            active={selected[layer.id]?.id === tag.id}
                            deleting={deletingTagId === tag.id}
                            onClick={() => selectTag(layer.id, tag)}
                            onDelete={() => deleteTag(tag)}
                          />
                          {selected[layer.id]?.id === tag.id && <TagDetailCard tag={tag} />}
                          {selected[layer.id]?.id === tag.id && (
                            <TagEditPanel key={`edit-${tag.id}`} tag={tag} onUpdated={mutate} />
                          )}
                        </div>
                      ))}
                      {!items.length && !isLoading && (
                        <div className="rounded-xl border border-dashed border-ax-line p-4 text-[14px] leading-6 text-ax-muted">
                          No tags here yet.
                        </div>
                      )}
                    </div>
                  </>
                )}
              </article>
            )
          })}
        </div>

        <MicroSkillManager subject={subject} />
      </section>
    </main>
  )
}
