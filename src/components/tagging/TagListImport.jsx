"use client"

// Fill Layers 1-3 from a pasted list. Preview first (new vs already there, AI LaTeX in
// Layer 3), edit or remove anything, then create only the new tags. Micro-skills stay manual.

import { useState } from "react"
import useSWR from "swr"
import { ChevronDown, ChevronRight, FileUp, ListTree, Loader2, Pencil, Sparkles, X } from "lucide-react"

import MathText from "@/components/MathText"
import { formatCost, newCounts, removeNode, renameNode, totalCounts } from "@/lib/tagImport"
import fetcher from "@/lib/fetcher"
import { cn } from "@/lib/utils"

const API = "/api/questions/tag-imports/"
const BOX = "w-full rounded-xl border border-[#2E2C26] bg-white/[0.035] px-3 py-2 text-sm text-[#ECE8DF] outline-none focus:border-[#8D9AC4]/50"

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
    if (!window.confirm(`Create ${total} new tag${total === 1 ? "" : "s"} in ${subject.title || subject.name}? Existing tags are kept as they are.`)) return
    setBusy("apply")
    setError("")
    try {
      const data = await post("apply", { subject_id: subject.id, topics })
      setDone(data.created)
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

  return (
    <section className="rounded-2xl border border-[#2E2C26] bg-[#1F1D19]">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-3 px-5 py-4 text-left"
        aria-expanded={open}
      >
        <ListTree className="size-5 text-[#A7B1D4]" />
        <span className="flex-1">
          <span className="block text-[15px] font-semibold text-[#ECE8DF]">Import tags from a list</span>
          <span className="block text-[13px] text-[#8C877A]">
            Paste a topic list to fill Layers 1, 2 and 3 at once. You check everything before it is added.
          </span>
        </span>
        {open ? <ChevronDown className="size-4 text-[#8C877A]" /> : <ChevronRight className="size-4 text-[#8C877A]" />}
      </button>

      {open && (
        <div className="grid gap-4 border-t border-[#2E2C26] p-5">
          {done && (
            <p className="rounded-xl border border-[#8D9AC4]/30 bg-[#8D9AC4]/10 px-3 py-2 text-sm text-[#DDE1EE]">
              Added {done[1]} Layer 1, {done[2]} Layer 2 and {done[3]} Layer 3 tag{done[3] === 1 ? "" : "s"}.
            </p>
          )}

          {!preview && (
            <>
              <div className="grid gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="tag-list" className="text-[13px] font-medium text-[#B1ADA5]">The list</label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12.5px] text-[#A7B1D4] hover:underline">
                    <FileUp className="size-3.5" /> Open a .md or .txt file
                    <input type="file" accept=".md,.markdown,.txt,text/plain,text/markdown" className="hidden" onChange={readFile} />
                  </label>
                </div>
                <textarea
                  id="tag-list"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  rows={12}
                  placeholder={"## Linear Relationships\n### Graphing straight lines\n- Sketch from gradient-intercept form y = mx + c\n- Find and label x- and y-intercepts"}
                  className={cn(BOX, "font-mono text-[13px] leading-5")}
                />
                <p className="text-[12.5px] leading-5 text-[#8C877A]">
                  Headings, bullets or indentation: the three deepest levels become Layers 1, 2 and 3, and a title above them is left out.
                </p>
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="tag-instructions" className="text-[13px] font-medium text-[#B1ADA5]">
                  Instructions for the AI <span className="font-normal text-[#8C877A]">(optional)</span>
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

              <label className="flex items-start gap-2 text-[13px] text-[#B1ADA5]">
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
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-[#433F37]/55 px-4 text-sm text-[#A7B1D4] hover:bg-[#221F19] disabled:opacity-50"
                >
                  {busy === "preview" ? <Loader2 className="size-4 animate-spin" /> : useAi ? <Sparkles className="size-4" /> : <ListTree className="size-4" />}
                  {busy === "preview" ? (useAi ? "Reading the list and adding LaTeX…" : "Reading the list…") : "Preview tags"}
                </button>
              </div>
            </>
          )}

          {error && <p className="text-sm text-[#EDBDB5]">{error}</p>}

          {preview && (
            <div className="grid gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#B1ADA5]">
                <span>
                  {totals[1]} Layer 1 · {totals[2]} Layer 2 · {totals[3]} Layer 3
                </span>
                <span className="text-[#A7B1D4]">
                  {addingTotal} new ({adding[1]} · {adding[2]} · {adding[3]})
                </span>
                {preview.ai?.used && (
                  <span className="text-[#8C877A]">
                    AI: {preview.ai.restructured ? "laid out the list, " : ""}
                    LaTeX added to {preview.ai.latex_changes} name{preview.ai.latex_changes === 1 ? "" : "s"} · {formatCost(preview.ai.cost_usd)}
                  </span>
                )}
              </div>

              {preview.warnings?.length > 0 && (
                <ul className="grid gap-1 rounded-xl border border-[#FECA36]/25 bg-[#FECA36]/[0.06] px-3 py-2 text-[13px] leading-5 text-[#EADBB0]">
                  {preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              )}

              <p className="text-[12.5px] text-[#8C877A]">
                Click a name to edit it, or the cross to leave it out. Tags marked “already there” are reused, not changed.
              </p>

              <div className="max-h-[560px] overflow-y-auto rounded-xl border border-[#2E2C26] bg-[#1B1A16] p-2">
                {topics.map((topic, i) => (
                  <TreeNode key={`${topic.slug}-${i}`} node={topic} layer={1} path={[i]} topics={topics} setTopics={setTopics} />
                ))}
                {!topics.length && <p className="p-3 text-sm text-[#8C877A]">Nothing left to add.</p>}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={!addingTotal || Boolean(busy)}
                  onClick={create}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-[#8D9AC4] px-4 text-sm font-medium text-[#1B1A16] hover:bg-[#A7B1D4] disabled:opacity-50"
                >
                  {busy === "apply" && <Loader2 className="size-4 animate-spin" />}
                  {addingTotal ? `Create ${addingTotal} new tag${addingTotal === 1 ? "" : "s"}` : "Everything is already there"}
                </button>
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => {
                    setPreview(null)
                    setTopics([])
                  }}
                  className="h-10 rounded-full px-4 text-sm text-[#8C877A] hover:text-[#ECE8DF]"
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
  const children = layer === 1 ? node.subtopics : layer === 2 ? node.concepts : null

  function save() {
    setTopics(renameNode(topics, path, draft))
    setEditing(false)
  }

  return (
    <div className={cn(layer > 1 && "ml-5 border-l border-[#2E2C26] pl-2")}>
      <div className="group flex min-w-0 items-start gap-1.5 rounded-lg px-1.5 py-1 hover:bg-white/[0.03]">
        {children ? (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="mt-0.5 text-[#8C877A]"
            aria-label={expanded ? "Collapse" : "Expand"}
          >
            {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          </button>
        ) : (
          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[#433F37]" aria-hidden />
        )}
        <span className="mt-0.5 shrink-0 font-mono text-[11px] text-[#8C877A]">L{layer}</span>

        {editing ? (
          <form
            className="flex min-w-0 flex-1 gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              save()
            }}
          >
            <input
              autoFocus
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setDraft(node.name)
                  setEditing(false)
                }
              }}
              className="h-8 min-w-0 flex-1 rounded-lg border border-[#2E2C26] bg-white/[0.035] px-2 text-sm text-[#ECE8DF] outline-none focus:border-[#8D9AC4]/50"
            />
            <button type="submit" className="rounded-full border border-[#433F37]/55 px-3 text-xs text-[#A7B1D4]">Save</button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraft(node.name)
              setEditing(true)
            }}
            title={node.original ? `Was: ${node.original}` : "Edit"}
            className={cn(
              "min-w-0 flex-1 break-words text-left [overflow-wrap:anywhere]",
              layer === 1 ? "text-[14.5px] font-semibold text-[#ECE8DF]" : layer === 2 ? "text-sm font-medium text-[#DAD6CC]" : "text-sm text-[#C9C5BB]"
            )}
          >
            {layer === 3 ? <MathText>{node.name}</MathText> : node.name}
            {children && <span className="ml-2 text-[12px] font-normal text-[#8C877A]">{children.length}</span>}
          </button>
        )}

        {!editing && (
          <span className="flex shrink-0 items-center gap-1.5">
            {node.original && (
              <span className="rounded-full border border-[#8D9AC4]/30 px-1.5 text-[11px] text-[#A7B1D4]" title={`Was: ${node.original}`}>
                LaTeX
              </span>
            )}
            <span
              className={cn(
                "rounded-full px-1.5 text-[11px]",
                node.exists ? "bg-white/[0.05] text-[#8C877A]" : "bg-[#8D9AC4]/15 text-[#A7B1D4]"
              )}
            >
              {node.exists ? "already there" : "new"}
            </span>
            <Pencil className="size-3 text-[#8C877A] opacity-0 group-hover:opacity-100" aria-hidden />
            <button
              type="button"
              onClick={() => setTopics(removeNode(topics, path))}
              className="text-[#8C877A] hover:text-[#EDBDB5]"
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
