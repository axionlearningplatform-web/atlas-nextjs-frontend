"use client"

import { Check, ChevronRight } from "lucide-react"

import { cn } from "@/lib/utils"

// Topics and their subtopics (layer 1 and 2 tags), grouped so it is always clear
// which subtopic belongs to which topic. A chosen topic opens to show its subtopics;
// picking some narrows the topic to them, picking none keeps the whole topic.
export function topicTree(topics) {
  const ids = new Set(topics.map((tag) => tag.id))
  const children = new Map()
  const roots = []
  for (const tag of topics) {
    if ((tag.layer || 1) === 2 && ids.has(tag.parent_id)) {
      if (!children.has(tag.parent_id)) children.set(tag.parent_id, [])
      children.get(tag.parent_id).push(tag)
    } else {
      roots.push(tag)
    }
  }
  return roots.map((topic) => ({ topic, subtopics: children.get(topic.id) || [] }))
}

export function TopicPicker({ topics, selectedIds, onToggle }) {
  const selected = new Set(selectedIds)
  return (
    <div className="-mx-3">
      {topicTree(topics).map(({ topic, subtopics }) => {
        const on = selected.has(topic.id)
        const chosen = subtopics.filter((tag) => selected.has(tag.id)).length
        const open = on && subtopics.length > 0
        return (
          <div key={topic.id} className={cn("rounded-xl transition-colors", open && "bg-ax-tint/[0.025]")}>
            <button
              type="button"
              onClick={() => onToggle(topic)}
              aria-pressed={on}
              aria-expanded={subtopics.length ? open : undefined}
              className="group flex w-full items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-ax-tint/[0.04]"
            >
              <span
                className={cn(
                  "grid size-[18px] shrink-0 place-items-center rounded-[6px] border transition-colors",
                  on ? "border-ax-peri bg-ax-peri text-ax-page" : "border-ax-line-strong group-hover:border-ax-muted"
                )}
              >
                {on && <Check className="size-3" strokeWidth={3} />}
              </span>
              <span className={cn("min-w-0 flex-1 truncate text-[14.5px] transition-colors", on ? "text-ax-text" : "text-ax-text-2 group-hover:text-ax-text")}>
                {topic.name}
              </span>
              {subtopics.length > 0 && (
                <span className={cn("shrink-0 text-[12.5px] tabular-nums", on && chosen ? "text-ax-peri-soft" : "text-ax-muted")}>
                  {on ? (chosen ? `${chosen} of ${subtopics.length}` : "Whole topic") : `${subtopics.length} subtopics`}
                </span>
              )}
              {subtopics.length > 0 && (
                <ChevronRight className={cn("size-4 shrink-0 text-ax-faint transition-transform duration-200", open && "rotate-90")} />
              )}
            </button>
            {subtopics.length > 0 && (
              <div className={cn("grid transition-[grid-template-rows] duration-200 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
                <div className="overflow-hidden" inert={!open}>
                  <div className="ml-[21px] border-l border-ax-peri/25 pb-3.5 pl-[22px] pr-3 pt-0.5">
                    <p className="mb-2.5 text-[12.5px] text-ax-muted">
                      {chosen ? "Only these subtopics" : "Narrow it down, or leave it as the whole topic"}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {subtopics.map((tag) => {
                        const active = selected.has(tag.id)
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            onClick={() => onToggle(tag)}
                            aria-pressed={active}
                            className={cn(
                              "min-h-8 rounded-full border px-3 text-[13px] transition-colors",
                              active
                                ? "border-ax-peri/55 bg-ax-peri/12 text-ax-peri-5"
                                : "border-ax-line text-ax-text-2 hover:border-ax-line-strong hover:text-ax-text"
                            )}
                          >
                            {tag.name}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
