"use client"

/**
 * Teaching calendar: when each concept (Layer 3 tag) of a course is taught.
 *
 * A row per term and a column per week; each term ends with a reserved exam week. Weeks nest their concepts
 * under topic and subtopic, like the tray. Concepts are dragged
 * from the tray on the right into a week, between weeks, or back to the tray. Faster for many at once:
 * drag a whole topic or subtopic (from the tray, its concepts still to place go into that week), or
 * click concepts to select them, then click a week. Every change saves straight away (one request per
 * change, in order) and can be undone with ⌘Z / Ctrl+Z.
 *
 * Terms are the course's own, the same for Standard and Accelerated classes.
 */

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import Link from "next/link"
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Check, ChevronDown, CircleAlert, GripVertical, Loader2, NotebookPen, Search, Undo2, X } from "lucide-react"

import MathText from "@/components/MathText"
import { TRAY, buildLayout, containerOf, diffLayouts, groupConcepts, moveTo, parseWeek, weekId } from "@/lib/teachingCalendar"
import { cn } from "@/lib/utils"

// Topic colours: one hue per topic, mid lightness so the dots read on light and dark paper alike.
const HUES = [265, 28, 158, 82, 328, 212, 122, 2, 292, 52, 186, 240]
const topicColour = (index) => `oklch(0.67 0.12 ${HUES[index % HUES.length]})`

// Tray concepts never reorder (the tray is sorted by topic), so they never shift while something is dragged.
const noShift = () => null

const ARROWS = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }

/** Arrow keys while dragging: left and right change the week, up and down the term (or the order within a week). */
function keyboardCoordinates(event, { context: { over, droppableRects } }) {
  const step = ARROWS[event.code]
  if (!step) return undefined
  event.preventDefault()
  const inWeek = over?.data.current?.week
  const { items, index } = over?.data.current?.sortable || {}
  const at = over && parseWeek(inWeek ?? over.id)
  const sibling = inWeek && step[0] ? items?.[index + step[0]] : undefined
  const rect = droppableRects.get(sibling ?? (at ? weekId(at.term + step[0], at.week + step[1]) : weekId(1, 1)))
  return rect ? { x: rect.left, y: rect.top } : undefined
}

const contains = (rect, { x, y }, slack = 0) =>
  x >= rect.left - slack && x <= rect.right + slack && y >= rect.top - slack && y <= rect.bottom + slack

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
      {/* In a week the topic row above already shows the colour. */}
      {!compact && <span className="mt-[6px] size-[7px] shrink-0 rounded-full" style={{ background: colour }} aria-hidden />}
      <span className={cn("min-w-0 flex-1 break-words leading-[1.4]", compact ? "text-[11.5px]" : "text-[12.5px]", selected || overlay ? "text-ax-text" : "text-ax-text-2")}>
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
          className="absolute right-0.5 top-1 grid size-5 place-items-center rounded-md bg-ax-raised text-ax-muted opacity-0 transition-opacity hover:text-ax-text focus-visible:opacity-100 group-hover/chip:opacity-100"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}

function SortableChip({ id, week, disabled, onSelect, ...chip }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled, data: { week } })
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
// Topic and subtopic rows: click to open or close, drag to place everything in them
// ─────────────────────────────────────────────────────────────────────────────
function GroupRow({ id, name, colour, ids, count, open, onToggle, editable, compact = false, dimmed = false, onRemove }) {
  const disabled = !editable || !ids.length
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id,
    disabled,
    data: { group: { name, colour, ids } },
  })
  const isTopic = Boolean(colour)
  return (
    // The whole row drags by pointer. The keyboard picks it up from the grip, so Enter on the name still opens it.
    <div
      ref={setNodeRef}
      {...(disabled ? {} : listeners)}
      className={cn(
        "group/row relative flex w-full touch-manipulation select-none items-center rounded-lg transition-[background-color,opacity] hover:bg-ax-tint/[0.035]",
        !disabled && "cursor-grab",
        dimmed && "opacity-30",
        isDragging && "opacity-40"
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        title={compact ? name : undefined}
        className={cn(
          "flex min-w-0 flex-1 cursor-[inherit] items-center rounded-lg text-left",
          compact ? "gap-1.5 px-1 py-1" : cn("gap-2 pl-2", isTopic ? "py-2" : "py-1.5")
        )}
      >
        <ChevronDown className={cn("shrink-0 text-ax-faint transition-transform duration-200", compact ? "size-3" : "size-3.5", !open && "-rotate-90")} />
        {isTopic && <span className="size-2 shrink-0 rounded-full" style={{ background: colour }} aria-hidden />}
        <span
          className={cn(
            "min-w-0 flex-1 break-words",
            isTopic ? "font-medium text-ax-text" : "text-ax-text-2",
            compact ? "line-clamp-2 text-[11.5px] leading-[1.35]" : isTopic ? "truncate text-[13px]" : "text-[12.5px] leading-[1.4]"
          )}
        >
          <MathText>{name}</MathText>
        </span>
        <span className="text-[11.5px] tabular-nums text-ax-faint">{count}</span>
      </button>
      {onRemove && (
        <button
          type="button"
          aria-label={`Take all of ${name} off the calendar`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
          className="absolute right-0 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-md bg-ax-raised text-ax-muted opacity-0 transition-opacity hover:text-ax-text focus-visible:opacity-100 group-hover/row:opacity-100"
        >
          <X className="size-3.5" />
        </button>
      )}
      {disabled ? (
        !compact && <span className="w-7 shrink-0" />
      ) : (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          aria-label={`Move all of ${name}`}
          title="Drag into a week to place all of it"
          className={cn(
            "grid shrink-0 cursor-[inherit] place-items-center rounded-md text-ax-faint transition-opacity focus-visible:opacity-100",
            // No room for a grip in a week: it is there for the keyboard, and shows when focused.
            compact ? "pointer-events-none absolute right-0 top-1/2 size-5 -translate-y-1/2 bg-ax-raised opacity-0" : "h-7 w-7 opacity-60 group-hover/row:opacity-100"
          )}
        >
          <GripVertical className="size-3.5" />
        </button>
      )}
    </div>
  )
}

function GroupOverlay({ group }) {
  return (
    <div className="flex w-full cursor-grabbing items-center gap-2 rounded-lg border border-ax-peri/50 bg-ax-raised px-2.5 py-2 shadow-[0_14px_34px_-10px_color-mix(in_srgb,var(--ax-shadow)_55%,transparent)]">
      {group.colour && <span className="size-2 shrink-0 rounded-full" style={{ background: group.colour }} aria-hidden />}
      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ax-text">
        <MathText>{group.name}</MathText>
      </span>
      <span className="shrink-0 text-[11.5px] tabular-nums text-ax-muted">
        {group.ids.length} {group.ids.length === 1 ? "concept" : "concepts"}
      </span>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Weeks
// ─────────────────────────────────────────────────────────────────────────────
function WeekCell({ id, term, week, ids, byId, colours, editable, dragging, selection, onSelect, onPlaceSelected, onRemove, query, matches, flashId, isOpen, onToggle }) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: !editable })
  const placing = editable && selection.size > 0 && !dragging
  const topics = groupConcepts(ids.map((cid) => byId.get(cid)).filter(Boolean), new Set(ids))
  // While placing, a click anywhere in the week places the selection, so rows don't also open or close.
  const row = (group, name, openByDefault) => ({
    id: `${id}:${group.key}`,
    name,
    ids: group.toPlace,
    count: group.toPlace.length,
    open: isOpen(`${id}:${group.key}`, openByDefault) || (Boolean(query) && group.toPlace.some((cid) => matches.has(cid))),
    onToggle: () => !placing && onToggle(`${id}:${group.key}`, openByDefault),
    dimmed: Boolean(query) && !group.toPlace.some((cid) => matches.has(cid)),
    onRemove: editable ? () => onRemove(group.toPlace) : undefined,
    editable,
    compact: true,
  })
  return (
    <div
      ref={setNodeRef}
      role={placing ? "button" : undefined}
      tabIndex={placing ? 0 : undefined}
      aria-label={`Term ${term} week ${week}${placing ? `: place ${selection.size} here` : ""}`}
      onClick={placing ? () => onPlaceSelected(id) : undefined}
      onKeyDown={placing ? (e) => e.key === "Enter" && onPlaceSelected(id) : undefined}
      className={cn(
        "group/week relative flex min-h-[96px] min-w-0 flex-col rounded-[10px] border p-1 transition-[border-color,background-color,box-shadow] duration-150",
        isOver && dragging != null
          ? "border-ax-peri/60 bg-ax-peri/[0.07] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--ax-peri)_30%,transparent)]"
          : dragging != null
            ? "border-dashed border-ax-line-strong/80 bg-ax-page/50"
            : ids.length
              ? "border-ax-line bg-ax-page/50"
              : "border-ax-line/70 bg-transparent",
        placing && "cursor-pointer hover:border-ax-peri/60 hover:bg-ax-peri/[0.05]"
      )}
    >
      <div className="flex flex-1 flex-col gap-1">
        {topics.map((t) => {
          const topic = row(t, t.topic?.name || "Other", true)
          return (
            <div key={t.key}>
              <GroupRow {...topic} colour={colours.get(t.topic?.id)} />
              {topic.open && (
                <div className="ml-[9px] border-l border-ax-line pl-1">
                  {t.subs.map((s) => {
                    const subtopic = row(s, s.subtopic?.name || "Other", s.concepts.length === 1)
                    return (
                      <div key={s.key}>
                        <GroupRow {...subtopic} />
                        {subtopic.open && (
                          <SortableContext id={`${id}:${s.key}`} items={s.toPlace} strategy={verticalListSortingStrategy}>
                            <div className="flex flex-col gap-1 pb-1 pt-0.5">
                              {s.concepts.map((concept) => (
                                <SortableChip
                                  key={concept.id}
                                  id={concept.id}
                                  week={id}
                                  disabled={!editable}
                                  concept={concept}
                                  colour={colours.get(concept.topic?.id)}
                                  selected={selection.has(concept.id)}
                                  dimmed={Boolean(query) && !matches.has(concept.id)}
                                  flash={flashId === concept.id}
                                  onSelect={onSelect}
                                  onRemove={editable ? () => onRemove([concept.id]) : undefined}
                                  compact
                                />
                              ))}
                            </div>
                          </SortableContext>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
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
    <div className="flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-[10px] border border-ax-mark/30" style={HATCH}>
      <NotebookPen className="size-3.5 text-ax-mark" strokeWidth={1.8} />
      <span className="text-[11.5px] font-medium text-ax-text-2">Exam</span>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Tray
// ─────────────────────────────────────────────────────────────────────────────
function Tray({ data, layout, byId, colours, editable, selection, onSelect, query, setQuery, matches, onLocate, showAll, setShowAll }) {
  const { setNodeRef, isOver } = useDroppable({ id: TRAY, disabled: !editable })
  // Topics start open and subtopics closed, so the tray opens as an outline of the course.
  const [toggled, setToggled] = useState(() => new Set())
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

  const groups = useMemo(
    () => groupConcepts(data.concepts.filter((c) => (showAll || inTray.has(c.id)) && (!query || matches.has(c.id))), inTray),
    [data.concepts, inTray, matches, query, showAll]
  )

  const trayOrder = useMemo(
    () => groups.flatMap((g) => g.toPlace),
    [groups]
  )
  const left = layout[TRAY].length

  function toggle(key) {
    setToggled((prev) => {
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
            const open = !toggled.has(g.key) || Boolean(query)
            return (
              <section key={g.key} className="mt-1.5">
                <GroupRow
                  id={g.key}
                  name={g.topic?.name || "Other"}
                  colour={colours.get(g.topic?.id)}
                  ids={g.toPlace}
                  count={g.count}
                  open={open}
                  onToggle={() => toggle(g.key)}
                  editable={editable}
                />
                {open && (
                  <div className="ml-[15px] border-l border-ax-line pl-1.5">
                    {g.subs.map((s) => {
                      const subOpen = toggled.has(s.key) || Boolean(query)
                      return (
                        <div key={s.key}>
                          <GroupRow
                            id={s.key}
                            name={s.subtopic?.name || "Other"}
                            ids={s.toPlace}
                            count={s.concepts.length}
                            open={subOpen}
                            onToggle={() => toggle(s.key)}
                            editable={editable}
                          />
                          {subOpen && (
                            <div className="ml-[15px] flex flex-col gap-1.5 border-l border-ax-line pb-2 pl-2.5 pt-1">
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
                          )}
                        </div>
                      )
                    })}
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
          Drag a concept, subtopic or whole topic into a week, or click several concepts then click a week. Drop back here to take it off.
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
  // The topic or subtopic being dragged: { name, colour, ids }. Null when it is a single concept.
  const [activeGroup, setActiveGroup] = useState(null)
  const [selection, setSelection] = useState(() => new Set())
  const [query, setQuery] = useState("")
  const [showAll, setShowAll] = useState(false)
  const [undoStack, setUndoStack] = useState([])
  const [pending, setPending] = useState(0)
  const [error, setError] = useState("")
  const [flashId, setFlashId] = useState(null)
  // Topics and subtopics opened or closed by hand in a week; the rest follow their default.
  const [openRows, setOpenRows] = useState(() => new Map())
  const boardRef = useRef(null)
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

  const isOpen = useCallback((key, byDefault) => openRows.get(key) ?? byDefault, [openRows])
  const toggleRow = useCallback(
    (key, byDefault) => setOpenRows((prev) => new Map(prev).set(key, !(prev.get(key) ?? byDefault))),
    []
  )
  /** Open the rows a concept sits in, so it can be seen. */
  const reveal = useCallback(
    (id, week) => {
      const [topic] = groupConcepts([byId.get(id)], new Set())
      setOpenRows((prev) => new Map(prev).set(`${week}:${topic.key}`, true).set(`${week}:${topic.subs[0].key}`, true))
    },
    [byId]
  )

  /** Concepts already in the target stay as they are. A concept placed on its own is shown; a group stays folded. */
  const move = useCallback(
    (ids, target) => {
      const here = new Set(layoutRef.current[target])
      const moving = ids.filter((id) => !here.has(id))
      if (!moving.length) return
      apply(moveTo(layoutRef.current, moving, target, byId))
      if (ids.length === 1 && target !== TRAY) reveal(ids[0], target)
    },
    [apply, byId, reveal]
  )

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
      move(ids, target)
      setSelection(new Set())
    },
    [move, selection]
  )

  const remove = useCallback((ids) => move(ids, TRAY), [move])

  const locate = useCallback(
    (id) => {
      reveal(id, containerOf(layoutRef.current, id))
      setFlashId(id)
      // After the rows have opened.
      window.setTimeout(
        () => document.getElementById(`concept-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" }),
        50
      )
      window.setTimeout(() => setFlashId((current) => (current === id ? null : current)), 1600)
    },
    [reveal]
  )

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
          remove(placed)
          setSelection(new Set())
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [editable, remove, selection, undo])

  // ── drag and drop ─────────────────────────────────────────────────────────
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates })
  )

  // The target is the week (or tray) under the pointer. A concept over its own week aims at its neighbours instead,
  // to change their order.
  const collisionDetection = useCallback(
    (args) => {
      const point = args.pointerCoordinates ?? { x: args.collisionRect.left + 8, y: args.collisionRect.top + 8 }
      const boxes = args.droppableContainers.filter((c) => c.id in layout && args.droppableRects.has(c.id))
      const rectOf = (c) => args.droppableRects.get(c.id)
      // Weeks scrolled out of the board still have a position, which can lie behind the tray or the sidebar.
      const board = boardRef.current?.getBoundingClientRect()
      const onBoard = !args.pointerCoordinates || !board || contains(board, point)
      const hit =
        boxes.find((c) => c.id === TRAY && contains(rectOf(c), point)) ||
        (onBoard &&
          (boxes.find((c) => c.id !== TRAY && contains(rectOf(c), point)) ||
            // In the gap between two weeks.
            boxes.find((c) => c.id !== TRAY && contains(rectOf(c), point, 4))))
      if (!hit) return []
      const { week, sortable } = args.active.data.current ?? {}
      if (week === hit.id && sortable) {
        const siblings = args.droppableContainers.filter((c) => sortable.items.includes(c.id))
        const nearest = closestCenter({ ...args, droppableContainers: siblings })
        if (nearest.length) return [nearest[0]]
      }
      return [{ id: hit.id }]
    },
    [layout]
  )

  function onDragStart({ active }) {
    setActiveId(active.id)
    setActiveGroup(active.data.current?.group ?? null)
  }

  function onDragEnd({ active, over }) {
    const group = active.data.current?.group
    onDragCancel()
    if (!over) return
    if (over.id in layout) {
      move(group ? group.ids : [active.id], over.id)
      return
    }
    // Over a neighbour in its own week: change the order.
    const week = containerOf(layout, active.id)
    const from = layout[week]?.indexOf(active.id)
    const to = layout[week]?.indexOf(over.id)
    if (from >= 0 && to >= 0 && from !== to) apply({ ...layout, [week]: arrayMove(layout[week], from, to) })
  }

  function onDragCancel() {
    setActiveId(null)
    setActiveGroup(null)
  }

  const active = activeId != null ? byId.get(activeId) : null

  return (
    <DndContext
      sensors={editable ? sensors : undefined}
      collisionDetection={collisionDetection}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      autoScroll={{ threshold: { x: 0.08, y: 0.15 } }}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
      accessibility={{
        screenReaderInstructions: {
          draggable: "Press space to pick up a concept, subtopic or topic, arrow keys to move it between weeks, space again to drop, escape to cancel.",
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

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_296px]">
        {/* Wall planner: a row per term, a column per week, exams at the end. Scrolls sideways when it is narrow. */}
        <div ref={boardRef} className="min-w-0 overflow-x-auto overscroll-x-contain rounded-2xl border border-ax-line bg-ax-surface">
          <div
            className="grid gap-1.5 pb-3 pr-3 pt-3"
            style={{
              gridTemplateColumns: `80px repeat(${teachingWeeks.length}, minmax(0, 1fr)) 60px`,
              // A readable week is about 124px; names wrap rather than widen it.
              minWidth: 200 + teachingWeeks.length * 130,
            }}
          >
            <span className="sticky left-0 z-[2] bg-ax-surface" />
            {[...teachingWeeks, data.exam_week].map((w) => (
              <div key={w} className="border-b border-ax-line pb-2 text-center text-[12.5px] font-medium text-ax-text-2">
                Week {w}
              </div>
            ))}
            {terms.map((t) => {
              const count = teachingWeeks.reduce((n, w) => n + layout[weekId(t, w)].length, 0)
              return (
                <Fragment key={t}>
                  <div className="sticky left-0 z-[2] bg-ax-surface pl-4 pt-2">
                    <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-ax-text">Term {t}</h2>
                    <p className="mt-0.5 text-[11.5px] tabular-nums text-ax-muted">{count ? `${count} placed` : "—"}</p>
                  </div>
                  {teachingWeeks.map((w) => {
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
                        onRemove={remove}
                        isOpen={isOpen}
                        onToggle={toggleRow}
                        query={query.trim()}
                        matches={matches}
                        flashId={flashId}
                      />
                    )
                  })}
                  <ExamCell />
                </Fragment>
              )
            })}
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

      {/* In <body>: the page's entry animation makes "fixed" relative to the page section, not the screen. */}
      {typeof document !== "undefined" &&
        createPortal(
          <>
            <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }}>
              {activeGroup ? (
                <GroupOverlay group={activeGroup} />
              ) : active ? (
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
                      remove(placed)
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
          </>,
          document.body
        )}
    </DndContext>
  )
}
