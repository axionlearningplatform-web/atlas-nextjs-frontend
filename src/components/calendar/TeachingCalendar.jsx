"use client"

/**
 * Teaching calendar: when each concept (Layer 3 tag) of a course is taught.
 *
 * Each term ends with a reserved exam week. Concepts are dragged
 * from the tray on the right into a week, between weeks, or back to the tray. Faster for many at once:
 * click concepts to select them, then click a week. Every change saves straight away (one request per
 * change, in order) and can be undone with ⌘Z / Ctrl+Z.
 *
 * Terms are the course's own, the same for Standard and Accelerated classes.
 */

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  TouchSensor,
  closestCenter,
  getFirstCollision,
  pointerWithin,
  rectIntersection,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Check, ChevronDown, CircleAlert, GripVertical, Loader2, NotebookPen, Search, Undo2, X } from "lucide-react"

import MathText from "@/components/MathText"
import { cn } from "@/lib/utils"

const TRAY = "tray"
const weekId = (term, week) => `t${term}w${week}`
const parseWeek = (id) => {
  const m = /^t(\d+)w(\d+)$/.exec(id)
  return m ? { term: Number(m[1]), week: Number(m[2]) } : null
}

// Topic colours: one hue per topic, mid lightness so the dots read on light and dark paper alike.
const HUES = [265, 28, 158, 82, 328, 212, 122, 2, 292, 52, 186, 240]
const topicColour = (index) => `oklch(0.67 0.12 ${HUES[index % HUES.length]})`

// Tray concepts never reorder (the tray is sorted by topic), so they never shift while something is dragged.
const noShift = () => null

function buildLayout(data) {
  const layout = { [TRAY]: [] }
  for (let t = 1; t <= data.terms; t++) {
    for (let w = 1; w < data.exam_week; w++) layout[weekId(t, w)] = []
  }
  const placed = data.concepts
    .filter((c) => c.slot && layout[weekId(c.slot.term, c.slot.week)])
    .sort((a, b) => a.slot.position - b.slot.position)
  for (const c of placed) layout[weekId(c.slot.term, c.slot.week)].push(c.id)
  const placedIds = new Set(placed.map((c) => c.id))
  layout[TRAY] = data.concepts.filter((c) => !placedIds.has(c.id)).map((c) => c.id)
  return layout
}

function containerOf(layout, id) {
  if (id in layout) return id
  return Object.keys(layout).find((key) => layout[key].includes(id)) || null
}

function sameList(a = [], b = []) {
  return a.length === b.length && a.every((x, i) => x === b[i])
}

/** The request that turns `before` into `after`: whole weeks that changed, and concepts sent back to the tray. */
function diffLayouts(before, after) {
  const cells = []
  for (const key of Object.keys(after)) {
    if (key === TRAY || sameList(before[key], after[key])) continue
    cells.push({ ...parseWeek(key), tag_ids: after[key] })
  }
  const wasInTray = new Set(before[TRAY])
  const unplaced = after[TRAY].filter((id) => !wasInTray.has(id))
  return cells.length || unplaced.length ? { cells, unplaced } : null
}

function moveTo(layout, ids, target) {
  const moving = new Set(ids)
  const next = {}
  for (const key of Object.keys(layout)) next[key] = layout[key].filter((id) => !moving.has(id))
  next[target] = [...next[target], ...ids]
  return next
}

// ─────────────────────────────────────────────────────────────────────────────
// Concept chips
// ─────────────────────────────────────────────────────────────────────────────
function ChipBody({ concept, colour, overlay = false, selected = false, dimmed = false, flash = false, onRemove, compact = false }) {
  return (
    <div
      title={concept.subtopic ? `${concept.topic?.name ? `${concept.topic.name} › ` : ""}${concept.subtopic.name}` : undefined}
      className={cn(
        "group/chip relative flex w-full items-start gap-2 rounded-lg border text-left transition-[border-color,background-color,box-shadow,opacity] duration-150",
        compact ? "px-2 py-1.5" : "px-2.5 py-[7px]",
        overlay
          ? "cursor-grabbing border-ax-peri/50 bg-ax-raised shadow-[0_14px_34px_-10px_color-mix(in_srgb,var(--ax-shadow)_55%,transparent)]"
          : selected
            ? "border-ax-peri/70 bg-ax-peri/[0.09] shadow-[0_0_0_1px_color-mix(in_srgb,var(--ax-peri)_35%,transparent)]"
            : "border-ax-line bg-ax-surface hover:border-ax-line-strong",
        dimmed && !overlay && "opacity-30",
        flash && "ax-calendar-flash"
      )}
    >
      <span className="mt-[6px] size-[7px] shrink-0 rounded-full" style={{ background: colour }} aria-hidden />
      <span className={cn("min-w-0 flex-1 break-words text-[12.5px] leading-[1.4]", selected || overlay ? "text-ax-text" : "text-ax-text-2")}>
        <MathText>{concept.name}</MathText>
      </span>
      {onRemove && !overlay && (
        <button
          type="button"
          aria-label={`Take ${concept.name} off the calendar`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
          className="-mr-1 -mt-0.5 grid size-5 shrink-0 place-items-center rounded-md text-ax-faint opacity-0 transition-opacity hover:bg-ax-tint/[0.06] hover:text-ax-text focus-visible:opacity-100 group-hover/chip:opacity-100"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}

function SortableChip({ id, disabled, onSelect, ...chip }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled })
  return (
    <div
      ref={setNodeRef}
      id={`concept-${id}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("touch-manipulation outline-none", !disabled && "cursor-grab", isDragging && "opacity-30")}
      {...attributes}
      {...listeners}
      onClick={disabled ? undefined : (e) => onSelect(id, e)}
      onKeyDown={(e) => {
        listeners?.onKeyDown?.(e)
        if (!disabled && e.key === "Enter") onSelect(id, e)
      }}
    >
      <ChipBody {...chip} />
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Weeks
// ─────────────────────────────────────────────────────────────────────────────
function WeekCell({ id, term, week, ids, byId, colours, editable, dragging, selection, onSelect, onPlaceSelected, onRemove, query, matches, flashId }) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: !editable })
  const placing = editable && selection.size > 0 && !dragging
  const activeHere = isOver || (dragging != null && ids.includes(dragging))
  return (
    <div
      ref={setNodeRef}
      role={placing ? "button" : undefined}
      tabIndex={placing ? 0 : undefined}
      aria-label={`Term ${term} week ${week}${placing ? `: place ${selection.size} here` : ""}`}
      onClick={placing ? () => onPlaceSelected(id) : undefined}
      onKeyDown={placing ? (e) => e.key === "Enter" && onPlaceSelected(id) : undefined}
      className={cn(
        "group/week relative flex min-h-[54px] min-w-0 flex-col rounded-[10px] border p-1.5 transition-[border-color,background-color,box-shadow] duration-150",
        activeHere && dragging != null
          ? "border-ax-peri/60 bg-ax-peri/[0.07] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--ax-peri)_30%,transparent)]"
          : dragging != null
            ? "border-dashed border-ax-line-strong/80 bg-ax-page/50"
            : ids.length
              ? "border-ax-line bg-ax-page/50"
              : "border-ax-line/70 bg-transparent",
        placing && "cursor-pointer hover:border-ax-peri/60 hover:bg-ax-peri/[0.05]"
      )}
    >
      <SortableContext id={id} items={ids} strategy={verticalListSortingStrategy}>
        <div className="flex flex-1 flex-col gap-1">
          {ids.map((cid) => {
            const concept = byId.get(cid)
            if (!concept) return null
            return (
              <SortableChip
                key={cid}
                id={cid}
                disabled={!editable}
                concept={concept}
                colour={colours.get(concept.topic?.id)}
                selected={selection.has(cid)}
                dimmed={Boolean(query) && !matches.has(cid)}
                flash={flashId === cid}
                onSelect={onSelect}
                onRemove={editable ? () => onRemove(cid) : undefined}
                compact
              />
            )
          })}
        </div>
      </SortableContext>
      {placing && (
        // Over the cell, not in it: selecting never changes the height of a row.
        <span className="pointer-events-none absolute -right-1.5 -top-1.5 z-[1] rounded-full bg-ax-peri px-1.5 py-px text-[10.5px] font-medium tabular-nums text-ax-page opacity-0 shadow-sm transition-opacity group-hover/week:opacity-100">
          +{selection.size}
        </span>
      )}
    </div>
  )
}

const HATCH = {
  backgroundImage:
    "repeating-linear-gradient(135deg, transparent 0 8px, color-mix(in srgb, var(--ax-mark) 8%, transparent) 8px 9px)",
}

function ExamCell() {
  return (
    <div className="flex h-[46px] items-center justify-center gap-2 rounded-[10px] border border-ax-mark/30" style={HATCH}>
      <NotebookPen className="size-3.5 text-ax-mark" strokeWidth={1.8} />
      <span className="text-[12.5px] font-medium text-ax-text-2">Exams</span>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Tray
// ─────────────────────────────────────────────────────────────────────────────
function Tray({ data, layout, byId, colours, editable, selection, onSelect, query, setQuery, matches, onLocate, showAll, setShowAll }) {
  const { setNodeRef, isOver } = useDroppable({ id: TRAY, disabled: !editable })
  const [closed, setClosed] = useState(() => new Set())
  const inTray = useMemo(() => new Set(layout[TRAY]), [layout])
  const placeOf = useMemo(() => {
    const map = new Map()
    for (const [key, ids] of Object.entries(layout)) {
      if (key === TRAY) continue
      const w = parseWeek(key)
      for (const id of ids) map.set(id, w)
    }
    return map
  }, [layout])

  // Topic → subtopic → concepts, in the course's order.
  const groups = useMemo(() => {
    const topics = []
    const topicIndex = new Map()
    for (const c of data.concepts) {
      if (!showAll && !inTray.has(c.id)) continue
      if (query && !matches.has(c.id)) continue
      const tKey = c.topic?.id ?? "none"
      if (!topicIndex.has(tKey)) {
        topicIndex.set(tKey, topics.length)
        topics.push({ key: tKey, topic: c.topic, subs: [], subIndex: new Map(), count: 0 })
      }
      const t = topics[topicIndex.get(tKey)]
      const sKey = c.subtopic?.id ?? "none"
      if (!t.subIndex.has(sKey)) {
        t.subIndex.set(sKey, t.subs.length)
        t.subs.push({ key: sKey, subtopic: c.subtopic, concepts: [] })
      }
      t.subs[t.subIndex.get(sKey)].concepts.push(c)
      t.count += 1
    }
    return topics
  }, [data.concepts, inTray, matches, query, showAll])

  const trayOrder = useMemo(
    () => groups.flatMap((g) => g.subs.flatMap((s) => s.concepts.filter((c) => inTray.has(c.id)).map((c) => c.id))),
    [groups, inTray]
  )
  const left = layout[TRAY].length

  function toggle(key) {
    setClosed((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  if (!data.concepts.length) {
    return (
      <aside className="rounded-2xl border border-dashed border-ax-line p-6">
        <p className="text-[15px] text-ax-text">No concepts yet</p>
        <p className="mt-2 text-[14px] text-ax-muted">
          The calendar is filled with Layer 3 tags. Add them in{" "}
          <Link href={`/subjects/${data.course.slug}/tags`} className="text-ax-peri-soft hover:text-ax-peri-4">
            Syllabus tags
          </Link>
          .
        </p>
      </aside>
    )
  }

  return (
    <aside
      ref={setNodeRef}
      className={cn(
        "flex min-h-[420px] flex-col overflow-hidden rounded-2xl border bg-ax-surface transition-[border-color,box-shadow] duration-150 lg:sticky lg:top-[136px] lg:max-h-[calc(100vh-160px)] max-lg:max-h-[70vh]",
        isOver ? "border-ax-peri/55 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--ax-peri)_25%,transparent)]" : "border-ax-line"
      )}
    >
      <div className="border-b border-ax-line px-4 pb-3.5 pt-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[14px] font-medium text-ax-text">Concepts</p>
          <p className="text-[12.5px] tabular-nums text-ax-muted">{left ? `${left} to place` : "All placed"}</p>
        </div>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ax-faint" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a concept"
            className="h-9 w-full rounded-lg border border-ax-line bg-ax-page pl-8 pr-8 text-[13px] text-ax-text outline-none transition-colors placeholder:text-ax-faint focus:border-ax-peri/60"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-2 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded text-ax-faint hover:text-ax-text">
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <div className="mt-2.5 inline-flex rounded-lg border border-ax-line bg-ax-page p-0.5 text-[12px]">
          {[
            [false, "To place"],
            [true, "All"],
          ].map(([value, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => setShowAll(value)}
              className={cn("rounded-md px-2.5 py-1 transition-colors", showAll === value ? "bg-ax-raised text-ax-text" : "text-ax-muted hover:text-ax-text")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3 pt-1">
        <SortableContext id={TRAY} items={trayOrder} strategy={noShift}>
          {groups.map((g) => {
            const open = !closed.has(g.key) || Boolean(query)
            return (
              <section key={g.key} className="mt-1.5">
                <button
                  type="button"
                  onClick={() => toggle(g.key)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-ax-tint/[0.035]"
                >
                  <span className="size-2 shrink-0 rounded-full" style={{ background: colours.get(g.topic?.id) }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ax-text">
                    <MathText>{g.topic?.name || "Other"}</MathText>
                  </span>
                  <span className="text-[11.5px] tabular-nums text-ax-faint">{g.count}</span>
                  <ChevronDown className={cn("size-3.5 text-ax-faint transition-transform duration-200", !open && "-rotate-90")} />
                </button>
                {open && (
                  <div className="ml-[11px] border-l border-ax-line pl-2.5">
                    {g.subs.map((s) => (
                      <div key={s.key} className="pb-1.5 pt-1">
                        <p className="mb-1.5 px-1 text-[11.5px] text-ax-muted">
                          <MathText>{s.subtopic?.name || "Other"}</MathText>
                        </p>
                        <div className="flex flex-col gap-1.5">
                          {s.concepts.map((c) =>
                            inTray.has(c.id) ? (
                              <SortableChip
                                key={c.id}
                                id={c.id}
                                disabled={!editable}
                                concept={c}
                                colour={colours.get(c.topic?.id)}
                                selected={selection.has(c.id)}
                                onSelect={onSelect}
                              />
                            ) : (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => onLocate(c.id)}
                                className="flex items-start gap-2 rounded-lg px-2.5 py-[7px] text-left transition-colors hover:bg-ax-tint/[0.035]"
                              >
                                <Check className="mt-[3px] size-3 shrink-0 text-ax-peri-soft" strokeWidth={2.5} />
                                <span className="min-w-0 flex-1 text-[12.5px] leading-[1.4] text-ax-muted">
                                  <MathText>{c.name}</MathText>
                                </span>
                                <span className="mt-px shrink-0 font-mono text-[11px] text-ax-faint">
                                  T{placeOf.get(c.id)?.term} W{placeOf.get(c.id)?.week}
                                </span>
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </SortableContext>
        {!groups.length && (
          <div className="grid h-full min-h-48 place-items-center px-6 text-center text-[13px] leading-relaxed text-ax-muted">
            {query ? "No concept matches." : left === 0 ? (
              <span>
                <Check className="mx-auto mb-2 size-5 text-ax-peri-soft" />
                Every concept has a week.
              </span>
            ) : null}
          </div>
        )}
      </div>
      {editable && (
        <p className="border-t border-ax-line px-4 py-2.5 text-[11.5px] leading-relaxed text-ax-faint">
          Drag into a week, or click several then click a week. Drop back here to take one off.
        </p>
      )}
    </aside>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Board
// ─────────────────────────────────────────────────────────────────────────────
export default function TeachingCalendar({ data, subjectId, onSaveFailed }) {
  const editable = Boolean(data.can_edit)
  const [layout, setLayout] = useState(() => buildLayout(data))
  const [activeId, setActiveId] = useState(null)
  const [selection, setSelection] = useState(() => new Set())
  const [query, setQuery] = useState("")
  const [showAll, setShowAll] = useState(false)
  const [undoStack, setUndoStack] = useState([])
  const [pending, setPending] = useState(0)
  const [error, setError] = useState("")
  const [flashId, setFlashId] = useState(null)
  const snapshot = useRef(null)
  const lastOverId = useRef(null)
  const queue = useRef(Promise.resolve())
  const layoutRef = useRef(layout)
  useEffect(() => {
    layoutRef.current = layout
  }, [layout])

  const byId = useMemo(() => new Map(data.concepts.map((c) => [c.id, c])), [data.concepts])
  const colours = useMemo(() => {
    const map = new Map()
    for (const c of data.concepts) {
      const key = c.topic?.id
      if (!map.has(key)) map.set(key, topicColour(map.size))
    }
    return map
  }, [data.concepts])
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return new Set()
    return new Set(
      data.concepts
        .filter((c) => `${c.name} ${c.subtopic?.name || ""} ${c.topic?.name || ""}`.toLowerCase().includes(q))
        .map((c) => c.id)
    )
  }, [data.concepts, query])

  const total = data.concepts.length
  const placedCount = total - layout[TRAY].length
  const terms = useMemo(() => Array.from({ length: data.terms }, (_, i) => i + 1), [data.terms])
  const teachingWeeks = useMemo(() => Array.from({ length: data.exam_week - 1 }, (_, i) => i + 1), [data.exam_week])

  // ── saving ────────────────────────────────────────────────────────────────
  const send = useCallback(
    (body) => {
      setPending((n) => n + 1)
      setError("")
      queue.current = queue.current
        .then(async () => {
          const response = await fetch("/api/questions/calendar", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ subject_id: subjectId, ...body }),
          })
          if (!response.ok) {
            const detail = await response.json().catch(() => ({}))
            throw new Error(typeof detail.detail === "string" ? detail.detail : "Could not save that change.")
          }
        })
        .catch((err) => {
          setError(`${err.message} The calendar was reloaded.`)
          onSaveFailed?.()
        })
        .finally(() => setPending((n) => n - 1))
    },
    [onSaveFailed, subjectId]
  )

  const commit = useCallback(
    (before, after, { recordUndo = true } = {}) => {
      const body = diffLayouts(before, after)
      if (!body) return
      if (recordUndo) setUndoStack((stack) => [...stack.slice(-49), before])
      send(body)
    },
    [send]
  )

  const apply = useCallback(
    (next) => {
      const before = layoutRef.current
      layoutRef.current = next
      setLayout(next)
      commit(before, next)
    },
    [commit]
  )

  const undo = useCallback(() => {
    if (!undoStack.length) return
    const previous = undoStack[undoStack.length - 1]
    const current = layoutRef.current
    setUndoStack(undoStack.slice(0, -1))
    layoutRef.current = previous
    setLayout(previous)
    commit(current, previous, { recordUndo: false })
  }, [commit, undoStack])

  // ── selection & quick actions ─────────────────────────────────────────────
  const onSelect = useCallback((id) => {
    setSelection((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const placeSelected = useCallback(
    (target) => {
      if (!selection.size) return
      // Keep the order they appear in (tray order, then calendar order), not the order they were clicked.
      const order = Object.values(layoutRef.current).flat()
      const ids = order.filter((id) => selection.has(id))
      apply(moveTo(layoutRef.current, ids, target))
      setSelection(new Set())
    },
    [apply, selection]
  )

  const removeOne = useCallback((id) => apply(moveTo(layoutRef.current, [id], TRAY)), [apply])

  const locate = useCallback((id) => {
    const node = document.getElementById(`concept-${id}`)
    if (!node) return
    node.scrollIntoView({ behavior: "smooth", block: "center" })
    setFlashId(id)
    window.setTimeout(() => setFlashId((current) => (current === id ? null : current)), 1600)
  }, [])

  useEffect(() => {
    function onKey(e) {
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, [contenteditable=true]")
      if (typing) return
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z" && editable) {
        e.preventDefault()
        undo()
      } else if (e.key === "Escape") {
        setSelection(new Set())
      } else if ((e.key === "Backspace" || e.key === "Delete") && selection.size && editable) {
        const placed = [...selection].filter((id) => !layoutRef.current[TRAY].includes(id))
        if (placed.length) {
          e.preventDefault()
          apply(moveTo(layoutRef.current, placed, TRAY))
          setSelection(new Set())
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [apply, editable, selection, undo])

  // ── drag and drop ─────────────────────────────────────────────────────────
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  // Pointer first (most precise), then overlap; inside a week aim at its closest concept.
  const collisionDetection = useCallback(
    (args) => {
      const pointer = pointerWithin(args)
      const hits = pointer.length ? pointer : rectIntersection(args)
      let overId = getFirstCollision(hits, "id")
      if (overId != null) {
        const items = layout[overId]
        if (items && overId !== TRAY && items.length) {
          const inner = closestCenter({
            ...args,
            droppableContainers: args.droppableContainers.filter((c) => c.id !== overId && items.includes(c.id)),
          })
          overId = inner[0]?.id ?? overId
        }
        lastOverId.current = overId
        return [{ id: overId }]
      }
      return lastOverId.current != null ? [{ id: lastOverId.current }] : []
    },
    [layout]
  )

  function onDragStart({ active }) {
    snapshot.current = layout
    setActiveId(active.id)
  }

  function onDragOver({ active, over }) {
    if (!over) return
    setLayout((prev) => {
      const from = containerOf(prev, active.id)
      const to = containerOf(prev, over.id)
      if (!from || !to || from === to) return prev
      const toItems = prev[to].filter((id) => id !== active.id)
      let index = toItems.length
      if (over.id !== to && to !== TRAY) {
        const overIndex = toItems.indexOf(over.id)
        const translated = active.rect.current.translated
        const below = translated && translated.top > over.rect.top + over.rect.height / 2
        if (overIndex >= 0) index = overIndex + (below ? 1 : 0)
      }
      toItems.splice(index, 0, active.id)
      return { ...prev, [from]: prev[from].filter((id) => id !== active.id), [to]: toItems }
    })
  }

  function onDragEnd({ active, over }) {
    const before = snapshot.current
    snapshot.current = null
    setActiveId(null)
    lastOverId.current = null
    if (!before) return
    if (!over) {
      setLayout(before)
      return
    }
    let next = layout
    const container = containerOf(next, active.id)
    if (container && container !== TRAY && over.id !== active.id) {
      const items = next[container]
      const from = items.indexOf(active.id)
      const to = items.indexOf(over.id)
      if (from >= 0 && to >= 0) next = { ...next, [container]: arrayMove(items, from, to) }
    }
    setLayout(next)
    commit(before, next)
  }

  function onDragCancel() {
    if (snapshot.current) setLayout(snapshot.current)
    snapshot.current = null
    setActiveId(null)
    lastOverId.current = null
  }

  const active = activeId != null ? byId.get(activeId) : null

  return (
    <DndContext
      sensors={editable ? sensors : undefined}
      collisionDetection={collisionDetection}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
      accessibility={{
        screenReaderInstructions: {
          draggable: "Press space to pick up a concept, arrow keys to move it between weeks, space again to drop, escape to cancel.",
        },
      }}
    >
      {/* Toolbar: progress, term jumps, saving state, undo. */}
      <div className="sticky top-[64px] z-20 -mx-2 mb-5 flex flex-wrap items-center gap-x-6 gap-y-3 bg-ax-page/90 px-2 py-3 backdrop-blur-md">
        <div className="flex min-w-[220px] flex-1 items-center gap-3">
          <div className="h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-ax-line">
            <div className="h-full rounded-full bg-ax-peri transition-[width] duration-500 ease-out" style={{ width: `${total ? (placedCount / total) * 100 : 0}%` }} />
          </div>
          <p className="whitespace-nowrap text-[13px] tabular-nums text-ax-text-2">
            {placedCount} <span className="text-ax-muted">of {total} placed</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex min-w-[64px] items-center justify-end gap-1.5 text-[12.5px] text-ax-muted" aria-live="polite">
            {pending > 0 ? (
              <>
                <Loader2 className="size-3.5 animate-spin" /> Saving
              </>
            ) : error ? (
              <CircleAlert className="size-3.5 text-ax-bad" />
            ) : undoStack.length ? (
              <>
                <Check className="size-3.5 text-ax-peri-soft" /> Saved
              </>
            ) : null}
          </span>
          {editable && (
            <button
              type="button"
              onClick={undo}
              disabled={!undoStack.length}
              title="Undo (⌘Z)"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-ax-line px-2.5 text-[12.5px] text-ax-text-2 transition-colors hover:border-ax-line-strong hover:text-ax-text disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Undo2 className="size-3.5" /> Undo
            </button>
          )}
        </div>
        {error && <p className="w-full text-[12.5px] text-ax-bad">{error}</p>}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Wall planner: a column per term, a row per week, exams along the bottom. */}
        <div className="min-w-0 rounded-2xl border border-ax-line bg-ax-surface">
          <div className="px-3 pb-3" style={{ "--cols": `40px repeat(${data.terms}, minmax(0, 1fr))` }}>
            <div className="sticky top-[118px] z-10 grid grid-cols-[var(--cols)] gap-1.5 rounded-t-2xl bg-ax-surface pb-2 pt-4">
              <span />
              {terms.map((t) => {
                const count = teachingWeeks.reduce((n, w) => n + layout[weekId(t, w)].length, 0)
                return (
                  <div key={t} className="flex items-baseline justify-between gap-2 border-b border-ax-line px-1.5 pb-2.5">
                    <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-ax-text">Term {t}</h2>
                    <span className="text-[11.5px] tabular-nums text-ax-muted">
                      {count ? `${count} ${count === 1 ? "concept" : "concepts"}` : "—"}
                    </span>
                  </div>
                )
              })}
            </div>
            <div className="grid grid-cols-[var(--cols)] gap-1.5">
              {teachingWeeks.map((w) => (
                <Fragment key={w}>
                  <div className="pt-[17px] text-right font-mono text-[11px] text-ax-faint">W{w}</div>
                  {terms.map((t) => {
                    const id = weekId(t, w)
                    return (
                      <WeekCell
                        key={id}
                        id={id}
                        term={t}
                        week={w}
                        ids={layout[id]}
                        byId={byId}
                        colours={colours}
                        editable={editable}
                        dragging={activeId}
                        selection={selection}
                        onSelect={onSelect}
                        onPlaceSelected={placeSelected}
                        onRemove={removeOne}
                        query={query.trim()}
                        matches={matches}
                        flashId={flashId}
                      />
                    )
                  })}
                </Fragment>
              ))}
              <div className="pt-[15px] text-right font-mono text-[11px] text-ax-faint">W{data.exam_week}</div>
              {terms.map((t) => (
                <ExamCell key={t} />
              ))}
            </div>
          </div>
        </div>

        <Tray
          data={data}
          layout={layout}
          byId={byId}
          colours={colours}
          editable={editable}
          selection={selection}
          onSelect={onSelect}
          query={query.trim()}
          setQuery={setQuery}
          matches={matches}
          onLocate={locate}
          showAll={showAll}
          setShowAll={setShowAll}
        />
      </div>

      <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }}>
        {active ? (
          <div className="w-full rotate-[1.2deg] scale-[1.03]">
            <ChipBody concept={active} colour={colours.get(active.topic?.id)} overlay />
          </div>
        ) : null}
      </DragOverlay>

      {/* Click-to-place bar */}
      <div
        className={cn(
          "pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center transition-all duration-200",
          selection.size ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
        )}
        aria-hidden={!selection.size}
      >
        <div className="pointer-events-auto flex items-center gap-4 rounded-2xl border border-ax-line-strong bg-ax-raised py-2.5 pl-4 pr-2.5 text-[13px] shadow-[0_18px_44px_-14px_color-mix(in_srgb,var(--ax-shadow)_60%,transparent)]">
          <span className="flex items-center gap-2 text-ax-text">
            <GripVertical className="size-3.5 text-ax-peri-soft" />
            {selection.size} selected
          </span>
          <span className="text-ax-muted">Click a week to place them</span>
          {[...selection].some((id) => !layout[TRAY].includes(id)) && (
            <button
              type="button"
              onClick={() => {
                const placed = [...selection].filter((id) => !layout[TRAY].includes(id))
                apply(moveTo(layout, placed, TRAY))
                setSelection(new Set())
              }}
              className="rounded-lg px-2.5 py-1.5 text-ax-text-2 transition-colors hover:bg-ax-tint/[0.05] hover:text-ax-text"
            >
              Take off
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelection(new Set())}
            className="rounded-lg border border-ax-line px-2.5 py-1.5 text-ax-text-2 transition-colors hover:border-ax-line-strong hover:text-ax-text"
          >
            Clear <span className="ml-1 font-mono text-[11px] text-ax-faint">esc</span>
          </button>
        </div>
      </div>
    </DndContext>
  )
}
