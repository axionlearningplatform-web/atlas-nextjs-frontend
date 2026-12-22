import { Plus, Trash2 } from "lucide-react"

import { cn } from "@/lib/utils"

export default function PageNavigator({
  currentPageIndex,
  maxHeight,
  onAddPage,
  onDeletePage,
  onSelectPage,
  pages,
  readOnly = false,
  // When set (desktop/iPad widths), the list sticks this many px below the top
  // of the viewport while its column (the canvas) is on screen, scrolls inside
  // itself if there are many pages, and leaves with the canvas at its end.
  stickyTop = null,
  topOffset = 80,
}) {
  const sticky = stickyTop != null
  const resolvedMaxHeight = sticky
    ? `calc(100dvh - ${stickyTop + 16}px)`
    : maxHeight == null
      ? `calc(100vh - ${topOffset + 16}px)`
      : `${maxHeight}px`

  return (
    <aside
      className={cn(
        "overflow-hidden md:flex md:w-28 md:flex-col",
        sticky && "md:sticky md:z-20"
      )}
      style={
        sticky
          ? { top: `${stickyTop}px`, maxHeight: resolvedMaxHeight }
          : { height: resolvedMaxHeight, maxHeight: resolvedMaxHeight }
      }
    >
      <div className="flex max-h-full min-h-0 select-none gap-2 overflow-x-auto p-3 pb-6 [scrollbar-width:none] [scroll-padding-bottom:24px] [&::-webkit-scrollbar]:hidden md:flex-1 md:flex-col md:overflow-x-hidden md:overflow-y-auto [-webkit-overflow-scrolling:touch]">
        {pages.map((page, index) => (
          <button
            key={page.id}
            type="button"
            onClick={() => onSelectPage(index)}
            className={cn(
              "group relative flex h-16 shrink-0 basis-16 min-w-20 items-center justify-center rounded-[8px] border px-2 text-[12.5px] font-medium transition-colors md:min-w-0 md:basis-16",
              currentPageIndex === index
                ? "border-ax-peri/55 bg-ax-peri/14 text-ax-peri-3"
                : "border-ax-line bg-ax-surface text-ax-faint hover:border-ax-line-strong/55 hover:text-ax-text-d"
            )}
          >
            <span>Page {index + 1}</span>
            {!readOnly && pages.length > 1 && (
              <span
                role="button"
                tabIndex={-1}
                aria-label={`Delete page ${index + 1}`}
                title={`Delete page ${index + 1}`}
                onClick={(event) => {
                  event.stopPropagation()
                  onDeletePage(index)
                }}
                className="absolute right-1 top-1 inline-flex size-5 items-center justify-center rounded-full border border-ax-line bg-ax-sidebar/72 text-ax-faint opacity-0 shadow-sm backdrop-blur transition-all duration-150 hover:border-ax-bad/15 hover:bg-ax-bad/12 hover:text-ax-bad-soft group-hover:opacity-100"
              >
                <Trash2 className="size-2" />
              </span>
            )}
          </button>
        ))}
        {!readOnly && (
          <button
            type="button"
            onClick={onAddPage}
            className="inline-flex h-16 shrink-0 basis-16 min-w-20 items-center justify-center gap-1.5 rounded-[8px] border border-dashed border-ax-line-strong text-[12.5px] font-medium text-ax-faint transition-colors hover:border-ax-line-strong/55 hover:text-ax-text-d md:min-w-0 md:basis-16"
          >
            <Plus className="size-3.5" />
            Add
          </button>
        )}
      </div>
    </aside>
  )
}
