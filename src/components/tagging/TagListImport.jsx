"use client"

// Fill Layers 1-3 from a pasted list. Preview first (new vs already there, AI LaTeX in
// Layer 3), edit or remove anything, then create only the new tags. Micro-skills stay manual.

import { useState } from "react"
import useSWR from "swr"
import { ChevronDown, ChevronRight, FileUp, ListTree, Loader2, Pencil, Sparkles, X } from "lucide-react"

import MathText from "@/components/MathText"
import { describeNode, describedCount, formatCost, newCounts, removeNode, renameNode, totalCounts } from "@/lib/tagImport"
import fetcher from "@/lib/fetcher"
import { cn } from "@/lib/utils"

const API = "/api/questions/tag-imports/"
const BOX = "w-full rounded-xl border border-ax-line bg-ax-tint/[0.035] px-3 py-2 text-sm text-ax-text outline-none focus:border-ax-peri/50"

async function post(action, body) {
  const response = await fetch(`${API}${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.detail || `The server returned HTTP ${response.status}.`)
  return data
}

// Shown only to head coordinators (the server checks too).
export function TagListImport({ subject, onCreated }) {
  const { data: access } = useSWR(subject ? `${API}access?subject_id=${subject.id}` : null, fetcher)
  if (!access?.allowed) return null
  return <TagListImportPanel subject={subject} onCreated={onCreated} />
}

function TagListImportPanel({ subject, onCreated }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const [instructions, setInstructions] = useState("")
  const [useAi, setUseAi] = useState(true)
  const [preview, setPreview] = useState(null)
  const [topics, setTopics] = useState([])
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  const [done, setDone] = useState(null)

  async function readFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    setText(await file.text())
  }

  async function runPreview() {
    setBusy("preview")
    setError("")
    setDone(null)
    try {
      const data = await post("preview", { subject_id: subject.id, text, instructions, use_ai: useAi })
      setPreview(data)
      setTopics(data.topics)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy("")
    }
  }

  async function create() {
    const adding = newCounts(topics)
    const total = adding[1] + adding[2] + adding[3]
    const filling = describedCount(topics)
    const parts = [
      total && `create ${total} new tag${total === 1 ? "" : "s"}`,
      filling && `add descriptions to ${filling} existing tag${filling === 1 ? "" : "s"} that have none`,
    ].filter(Boolean)
    if (!window.confirm(`${parts.join(" and ").replace(/^./, (c) => c.toUpperCase())} in ${subject.title || subject.name}? Existing names and descriptions are kept as they are.`)) return
    setBusy("apply")
    setError("")
    try {
      const data = await post("apply", { subject_id: subject.id, topics })
      setDone({ ...data.created, described: data.described || 0 })
      setPreview(null)
      setTopics([])
      setText("")
      setInstructions("")
      onCreated?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy("")
    }
  }

  const adding = newCounts(topics)
  const totals = totalCounts(topics)
  const addingTotal = adding[1] + adding[2] + adding[3]
  const filling = describedCount(topics)

  return (
    <section className="rounded-2xl border border-ax-line bg-ax-surface">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-3 px-5 py-4 text-left"
        aria-expanded={open}
      >
        <ListTree className="size-5 text-ax-peri-soft" />
        <span className="flex-1">
          <span className="block text-[15px] font-semibold text-ax-text">Import tags from a list</span>
          <span className="block text-[13px] text-ax-muted">
            Paste a topic list to fill Layers 1, 2 and 3 at once. You check everything before it is added.
          </span>
        </span>
        {open ? <ChevronDown className="size-4 text-ax-muted" /> : <ChevronRight className="size-4 text-ax-muted" />}
      </button>

      {open && (
        <div className="grid gap-4 border-t border-ax-line p-5">
          {done && (
            <p className="rounded-xl border border-ax-peri/30 bg-ax-peri/10 px-3 py-2 text-sm text-ax-peri-5">
              Added {done[1]} Layer 1, {done[2]} Layer 2 and {done[3]} Layer 3 tag{done[3] === 1 ? "" : "s"}.
              {done.described > 0 && ` Filled in ${done.described} description${done.described === 1 ? "" : "s"}.`}
            </p>
          )}

          {!preview && (
            <>
              <div className="grid gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="tag-list" className="text-[13px] font-medium text-ax-text-2">The list</label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12.5px] text-ax-peri-soft hover:underline">
                    <FileUp className="size-3.5" /> Open a .md or .txt file
                    <input type="file" accept=".md,.markdown,.txt,text/plain,text/markdown" className="hidden" onChange={readFile} />
                  </label>
                </div>
                <textarea
                  id="tag-list"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  rows={12}
                  placeholder={"# Linear Relationships\n## Graphing straight lines\n### Sketch from gradient-intercept form y = mx + c\nDraw a line from its equation using the gradient and y-intercept.\n### Find and label x- and y-intercepts"}
                  className={cn(BOX, "font-mono text-[13px] leading-5")}
                />
                <p className="text-[12.5px] leading-5 text-ax-muted">
                  Headings, bullets or indentation: the three deepest levels become Layers 1, 2 and 3, and a title above them is left out.
                  Text under a heading becomes that tag&apos;s description, which the AI tagger reads to tell similar concepts apart.
                </p>
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="tag-instructions" className="text-[13px] font-medium text-ax-text-2">
                  Instructions for the AI <span className="font-normal text-ax-muted">(optional)</span>
                </label>
                <textarea
                  id="tag-instructions"
                  value={instructions}
                  onChange={(event) => setInstructions(event.target.value)}
                  rows={3}
                  placeholder={'e.g. "Bold lines are Layer 2", "Leave out the Circles topic", "Merge Rhombuses and Kites into one subtopic"'}
                  className={BOX}
                />
              </div>

              <label className="flex items-start gap-2 text-[13px] text-ax-text-2">
                <input type="checkbox" checked={useAi} onChange={(event) => setUseAi(event.target.checked)} className="mt-0.5" />
                <span>
                  Use AI to write the maths in Layer 3 names as LaTeX (e.g. y = mx + c becomes <MathText>{"$y = mx + c$"}</MathText>),
                  and to lay out lists whose layers are not clear. Costs a fraction of a cent.
                </span>
              </label>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={!text.trim() || Boolean(busy)}
                  onClick={runPreview}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-ax-line-strong/55 px-4 text-sm text-ax-peri-soft hover:bg-ax-surface-2 disabled:opacity-50"
                >
                  {busy === "preview" ? <Loader2 className="size-4 animate-spin" /> : useAi ? <Sparkles className="size-4" /> : <ListTree className="size-4" />}
                  {busy === "preview" ? (useAi ? "Reading the list and adding LaTeX…" : "Reading the list…") : "Preview tags"}
                </button>
              </div>
            </>
          )}

          {error && <p className="text-sm text-ax-bad-soft">{error}</p>}

          {preview && (
            <div className="grid gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ax-text-2">
                <span>
                  {totals[1]} Layer 1 · {totals[2]} Layer 2 · {totals[3]} Layer 3
                </span>
                <span className="text-ax-peri-soft">
                  {addingTotal} new ({adding[1]} · {adding[2]} · {adding[3]})
                </span>
                {filling > 0 && <span className="text-ax-peri-soft">{filling} description{filling === 1 ? "" : "s"} to fill in</span>}
                {preview.ai?.used && (
                  <span className="text-ax-muted">
                    AI: {preview.ai.restructured ? "laid out the list, " : ""}
                    LaTeX added to {preview.ai.latex_changes} name{preview.ai.latex_changes === 1 ? "" : "s"} · {formatCost(preview.ai.cost_usd)}
                  </span>
                )}
              </div>

              {preview.warnings?.length > 0 && (
                <ul className="grid gap-1 rounded-xl border border-ax-mark/25 bg-ax-mark/[0.06] px-3 py-2 text-[13px] leading-5 text-ax-cream">
                  {preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              )}

              <p className="text-[12.5px] text-ax-muted">
                Click a name to edit it and its description, or the cross to leave it out. Tags marked “already there” are reused, not renamed; one with no description yet gets the description from the list.
              </p>

              <div className="max-h-[560px] overflow-y-auto rounded-xl border border-ax-line bg-ax-page p-2">
                {topics.map((topic, i) => (
                  <TreeNode key={`${topic.slug}-${i}`} node={topic} layer={1} path={[i]} topics={topics} setTopics={setTopics} />
                ))}
                {!topics.length && <p className="p-3 text-sm text-ax-muted">Nothing left to add.</p>}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={(!addingTotal && !filling) || Boolean(busy)}
                  onClick={create}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-ax-peri px-4 text-sm font-medium text-ax-page hover:bg-ax-peri-soft disabled:opacity-50"
                >
                  {busy === "apply" && <Loader2 className="size-4 animate-spin" />}
                  {addingTotal
                    ? `Create ${addingTotal} new tag${addingTotal === 1 ? "" : "s"}`
                    : filling
                      ? `Fill in ${filling} description${filling === 1 ? "" : "s"}`
                      : "Everything is already there"}
                </button>
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => {
                    setPreview(null)
                    setTopics([])
                  }}
                  className="h-10 rounded-full px-4 text-sm text-ax-muted hover:text-ax-text"
                >
                  Back to the list
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function TreeNode({ node, layer, path, topics, setTopics }) {
  const [expanded, setExpanded] = useState(layer === 1)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(node.name)
  const [draftDescription, setDraftDescription] = useState(node.description || "")
  const children = layer === 1 ? node.subtopics : layer === 2 ? node.concepts : null

  function save() {
    setTopics(describeNode(renameNode(topics, path, draft), path, draftDescription))
    setEditing(false)
  }

  return (
    <div className={cn(layer > 1 && "ml-5 border-l border-ax-line pl-2")}>
      <div className="group flex min-w-0 items-start gap-1.5 rounded-lg px-1.5 py-1 hover:bg-ax-tint/[0.03]">
        {children ? (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="mt-0.5 text-ax-muted"
            aria-label={expanded ? "Collapse" : "Expand"}
          >
            {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          </button>
        ) : (
          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-ax-line-strong" aria-hidden />
        )}
        <span className="mt-0.5 shrink-0 font-mono text-[11px] text-ax-muted">L{layer}</span>

        {editing ? (
          <form
            className="grid min-w-0 flex-1 gap-1.5"
            onSubmit={(event) => {
              event.preventDefault()
              save()
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setDraft(node.name)
                setDraftDescription(node.description || "")
                setEditing(false)
              }
            }}
          >
            <div className="flex min-w-0 gap-2">
              <input
                autoFocus
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                className="h-8 min-w-0 flex-1 rounded-lg border border-ax-line bg-ax-tint/[0.035] px-2 text-sm text-ax-text outline-none focus:border-ax-peri/50"
              />
              <button type="submit" className="rounded-full border border-ax-line-strong/55 px-3 text-xs text-ax-peri-soft">Save</button>
            </div>
            <textarea
              value={draftDescription}
              onChange={(event) => setDraftDescription(event.target.value)}
              rows={2}
              placeholder="Description (optional): what this tag covers"
              className="min-w-0 resize-y rounded-lg border border-ax-line bg-ax-tint/[0.035] px-2 py-1.5 text-[13px] leading-5 text-ax-text-2 outline-none placeholder:text-ax-faint focus:border-ax-peri/50"
            />
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraft(node.name)
              setDraftDescription(node.description || "")
              setEditing(true)
            }}
            title={node.original ? `Was: ${node.original}` : "Edit"}
            className={cn(
              "min-w-0 flex-1 break-words text-left [overflow-wrap:anywhere]",
              layer === 1 ? "text-[14.5px] font-semibold text-ax-text" : layer === 2 ? "text-sm font-medium text-ax-text-b" : "text-sm text-ax-text-d"
            )}
          >
            {layer === 3 ? <MathText>{node.name}</MathText> : node.name}
            {children && <span className="ml-2 text-[12px] font-normal text-ax-muted">{children.length}</span>}
            {node.description && (
              <span className="mt-0.5 block text-[12.5px] font-normal leading-[1.45] text-ax-muted">
                <MathText>{node.description}</MathText>
              </span>
            )}
          </button>
        )}

        {!editing && (
          <span className="flex shrink-0 items-center gap-1.5">
            {node.original && (
              <span className="rounded-full border border-ax-peri/30 px-1.5 text-[11px] text-ax-peri-soft" title={`Was: ${node.original}`}>
                LaTeX
              </span>
            )}
            <span
              className={cn(
                "rounded-full px-1.5 text-[11px]",
                node.exists ? "bg-ax-tint/[0.05] text-ax-muted" : "bg-ax-peri/15 text-ax-peri-soft"
              )}
            >
              {node.exists ? "already there" : "new"}
            </span>
            {node.adds_description && (
              <span className="rounded-full bg-ax-peri/15 px-1.5 text-[11px] text-ax-peri-soft" title="This tag has no description yet; it gets this one">
                + description
              </span>
            )}
            <Pencil className="size-3 text-ax-muted opacity-0 group-hover:opacity-100" aria-hidden />
            <button
              type="button"
              onClick={() => setTopics(removeNode(topics, path))}
              className="text-ax-muted hover:text-ax-bad-soft"
              aria-label={`Leave out ${node.name}`}
              title={children?.length ? "Leave this out, with everything under it" : "Leave this out"}
            >
              <X className="size-3.5" />
            </button>
          </span>
        )}
      </div>

      {children && expanded && (
        <div>
          {children.map((child, i) => (
            <TreeNode
              key={`${child.slug}-${i}`}
              node={child}
              layer={layer + 1}
              path={[...path, i]}
              topics={topics}
              setTopics={setTopics}
            />
          ))}
        </div>
      )}
    </div>
  )
}
