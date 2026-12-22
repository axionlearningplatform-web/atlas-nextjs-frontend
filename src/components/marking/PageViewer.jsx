"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { Maximize2, ZoomIn, ZoomOut } from "lucide-react"

import { nearestLine, usedHeight, zoomAround } from "@/lib/markedAnswer"
import { cn } from "@/lib/utils"
import { useDarkTheme } from "@/lib/theme"
import { drawPageStrokes, paperColours } from "@/services/handwriting/render_submission"

const MAX_ZOOM = 4
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))

// Shades only: the student's own writing keeps its colour. Photos are white paper; the canvas is ruled paper in the theme's colours.
export const SHADES = {
  ink: { wrong: "bg-ax-bad-2/22", carried: "bg-ax-peri-soft/16", earned: "bg-ax-good-2/14", plain: "bg-transparent" },
  photo: { wrong: "bg-ax-bad-2/30 mix-blend-multiply", carried: "bg-ax-peri-soft/28 mix-blend-multiply", earned: "bg-ax-good-2/26 mix-blend-multiply", plain: "bg-transparent" },
}
/** The same colour beside the note in the list. */
export const NUMBER_COLOURS = { gap: "bg-ax-bad", slip: "bg-ax-sand-2", style: "bg-ax-text-d" }
export const WORDS = { wrong: "needs a change", carried: "look here", earned: "earned marks", plain: "your working" }

function InkPage({ page }) {
  const ref = useRef(null)
  const dark = useDarkTheme()
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    // iPad Safari refuses canvases over about 16 million pixels.
    const scale = Math.min(3, Math.sqrt(12_000_000 / (page.width * page.height)))
    canvas.width = Math.round(page.width * scale)
    canvas.height = Math.round(page.height * scale)
    const ctx = canvas.getContext("2d")
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    drawPageStrokes(ctx, page.strokes, { ink: paperColours().ink })
  }, [dark, page])
  return <canvas aria-hidden="true" className="pointer-events-none absolute left-0 top-0 block w-full" ref={ref} />
}

function ToolButton({ label, icon: Icon, ...props }) {
  return (
    <button
      aria-label={label}
      className="flex size-11 items-center justify-center rounded-[6px] text-ax-text-2 transition-colors hover:bg-ax-tint/[0.06] hover:text-ax-text focus-visible:outline-2 focus-visible:outline-ax-peri-soft disabled:opacity-30"
      title={label}
      type="button"
      {...props}
    >
      <Icon className="size-[18px]" />
    </button>
  )
}

/**
 * The student's own pages with the marked lines shaded.
 * pages: [{ number, width, height, src | strokes, regions }]. selected: line ids. focus: { line, turn } scrolls to a line.
 */
export function PageViewer({ pages, pageNumber, onPage, selected, focus, onSelect }) {
  const scroller = useRef(null)
  const zoomRef = useRef(1)
  const anchor = useRef(null)
  const [zoom, setZoom] = useState(1)
  const page = pages.find((p) => p.number === pageNumber) || pages[0]
  const shown = page?.strokes ? usedHeight(page.strokes, page.height) : 1
  const shades = SHADES[page?.src ? "photo" : "ink"]

  function zoomTo(next, point) {
    const box = scroller.current
    const to = clamp(next, 1, MAX_ZOOM)
    if (!box || to === zoomRef.current) return
    const middle = point || { x: box.clientWidth / 2, y: box.clientHeight / 2 }
    anchor.current = zoomAround({ left: box.scrollLeft, top: box.scrollTop }, middle, zoomRef.current, to)
    zoomRef.current = to
    setZoom(to)
  }

  // The scroll position belongs to the new size, so it is set once the page has that size.
  useLayoutEffect(() => {
    if (anchor.current && scroller.current) {
      scroller.current.scrollLeft = anchor.current.left
      scroller.current.scrollTop = anchor.current.top
      anchor.current = null
    }
  }, [zoom])

  // Pinch (two fingers) and trackpad pinch. One finger scrolls as usual.
  useEffect(() => {
    const box = scroller.current
    if (!box) return
    let start = null
    const spread = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY)
    const centre = (touches) => {
      const rect = box.getBoundingClientRect()
      return { x: (touches[0].clientX + touches[1].clientX) / 2 - rect.left, y: (touches[0].clientY + touches[1].clientY) / 2 - rect.top }
    }
    const down = (event) => { start = event.touches.length === 2 ? { spread: spread(event.touches), zoom: zoomRef.current } : null }
    const move = (event) => {
      if (!start || event.touches.length !== 2) return
      event.preventDefault()
      zoomTo(start.zoom * (spread(event.touches) / start.spread), centre(event.touches))
    }
    const wheel = (event) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const rect = box.getBoundingClientRect()
      zoomTo(zoomRef.current * Math.exp(-event.deltaY / 200), { x: event.clientX - rect.left, y: event.clientY - rect.top })
    }
    const stop = (event) => event.preventDefault()        // Safari would zoom the whole site
    box.addEventListener("touchstart", down, { passive: true })
    box.addEventListener("touchmove", move, { passive: false })
    box.addEventListener("touchend", down, { passive: true })
    box.addEventListener("wheel", wheel, { passive: false })
    box.addEventListener("gesturestart", stop)
    return () => {
      box.removeEventListener("touchstart", down)
      box.removeEventListener("touchmove", move)
      box.removeEventListener("touchend", down)
      box.removeEventListener("wheel", wheel)
      box.removeEventListener("gesturestart", stop)
    }
  }, [])

  // Bring the chosen line into view inside the viewer; the site itself moves only if the viewer is off screen.
  useEffect(() => {
    const box = scroller.current
    if (!box || !focus?.line) return
    const frame = requestAnimationFrame(() => {
      const line = box.querySelector(`[data-line="${focus.line}"]`)
      if (!line) return
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
      const a = line.getBoundingClientRect()
      const b = box.getBoundingClientRect()
      box.scrollTo({ left: box.scrollLeft + a.left - b.left - Math.max(16, (b.width - a.width) / 2), top: box.scrollTop + a.top - b.top - Math.max(16, (b.height - a.height) / 2), behavior: calm })
      if (b.bottom < 160 || b.top > window.innerHeight - 160) box.scrollIntoView({ block: "center", behavior: calm })
    })
    return () => cancelAnimationFrame(frame)
  }, [focus])

  if (!page) return null

  // A tap just beside a thin line still counts. (Keyboards reach every line directly.)
  function tapNear(event) {
    if (event.target.closest("[data-line]")) return
    const sheet = event.currentTarget.getBoundingClientRect()
    const id = nearestLine(page.regions, { x: event.clientX - sheet.left, y: event.clientY - sheet.top }, sheet)
    if (id) onSelect(id)
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-ax-line bg-ax-sidebar">
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-ax-line px-2">
        <div aria-label="Pages" className="flex min-w-0 items-center gap-1 overflow-x-auto" role="group">
          {pages.length > 1 ? pages.map((item) => (
            <button
              aria-current={item.number === page.number ? "page" : undefined}
              aria-label={`Page ${item.number}`}
              className={cn(
                "h-11 min-w-11 shrink-0 rounded-[6px] px-3 text-[13px] tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-ax-peri-soft",
                item.number === page.number ? "bg-ax-tint/[0.07] text-ax-text" : "text-ax-muted hover:text-ax-text-d"
              )}
              key={item.number}
              onClick={() => onPage(item.number)}
              type="button"
            >
              {item.number}
            </button>
          )) : <p className="px-2 text-[13px] text-ax-muted">Your working</p>}
        </div>
        <div className="flex shrink-0 items-center">
          <ToolButton disabled={zoom <= 1} icon={ZoomOut} label="Zoom out" onClick={() => zoomTo(zoom / 1.5)} />
          <ToolButton disabled={zoom >= MAX_ZOOM} icon={ZoomIn} label="Zoom in" onClick={() => zoomTo(zoom * 1.5)} />
          <ToolButton disabled={zoom <= 1} icon={Maximize2} label="Show the whole width" onClick={() => zoomTo(1)} />
        </div>
      </div>
      <div className="max-h-[min(68vh,760px)] overflow-auto overscroll-contain [touch-action:pan-x_pan-y]" ref={scroller}>
        <div className="relative overflow-hidden" style={{ width: `${zoom * 100}%`, aspectRatio: `${page.width} / ${page.height * shown}` }}>
          <div className={cn("absolute left-0 top-0 w-full", page.strokes && "bg-[var(--paper)]")} onClick={tapNear} style={{ aspectRatio: `${page.width} / ${page.height}` }}>
            {page.src
              // eslint-disable-next-line @next/next/no-img-element
              ? <img alt={`Your page ${page.number}`} className="absolute inset-0 h-full w-full select-none" draggable={false} src={page.src} />
              : <InkPage page={page} />}
            {page.regions.map((region) => {
              const [x, y, w, h] = region.box
              const chosen = selected.includes(region.id)
              return (
                <button
                  aria-label={`Line ${region.id.split(".")[1]}, ${WORDS[region.tone]}${region.number ? `, note ${region.number}` : ""}`}
                  aria-pressed={chosen}
                  className={cn(
                    "absolute rounded-lg transition-[box-shadow,background-color,opacity] duration-150",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ax-peri-soft",
                    shades[region.tone],
                    chosen ? "z-10 shadow-[0_0_0_2px_var(--ax-peri-soft)]" : selected.length > 0 && "opacity-45"
                  )}
                  data-line={region.id}
                  key={region.id}
                  onClick={() => onSelect(region.id)}
                  style={{ left: `calc(${x * 100}% - 5px)`, top: `calc(${y * 100}% - 4px)`, width: `calc(${w * 100}% + 10px)`, height: `calc(${h * 100}% + 8px)` }}
                  type="button"
                />
              )
            })}
            {/* Numbers sit on their own layer so a shade never tints them. */}
            {page.regions.filter((region) => region.number).map((region) => (
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute z-20 flex size-[22px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[12px] font-semibold tabular-nums text-ax-on-strong shadow-[0_1px_4px_color-mix(in_srgb,var(--ax-shadow)_45%,transparent)]",
                  NUMBER_COLOURS[region.kind]
                )}
                key={region.id}
                style={{ left: `max(12px, calc(${region.box[0] * 100}% - 20px))`, top: `max(12px, ${(region.box[1] + region.box[3] / 2) * 100}%)` }}
              >
                {region.number}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
