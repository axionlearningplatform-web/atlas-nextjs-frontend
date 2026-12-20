import { cn } from "@/lib/utils"

// The ACE mark, drawn for the sidebar: the tutoring centre's split letters (solid strokes against thin
// double lines), set side by side instead of staggered so they fit a sidebar row, in the site's
// periwinkle, upright. `letter` draws only the A, for the collapsed sidebar.

const SOLID = "#8D9AC4"
const THIN = "#A7B1D4"
// The A's left leg starts just left of x=0; this shift keeps it inside the box.
const SHIFT = "translate(1 0)"
// Thin enough to read as a double line, thick enough to stay visible at sidebar size.
const HAIR = 2.3

function A() {
  return (
    <>
      <polygon points="13.2,1 20.8,1 6.8,56 -0.8,56" fill={SOLID} />
      <line x1="27" y1="1" x2="38.4" y2="56" stroke={THIN} strokeWidth={HAIR} />
      <line x1="22.4" y1="9" x2="29.6" y2="45.6" stroke={THIN} strokeWidth={HAIR} />
      <rect x="6" y="39.4" width="22.4" height="6.2" fill={SOLID} />
    </>
  )
}

function C() {
  return (
    <>
      <path d="M74.82 13.22 A15 24 0 0 0 48 28" fill="none" stroke={SOLID} strokeWidth="7.2" />
      <path d="M44.63 32.32 A18.6 27.6 0 0 0 78.05 44.22" fill="none" stroke={THIN} strokeWidth={HAIR} />
      <path d="M51.74 31.19 A11.4 20.4 0 0 0 72.22 39.99" fill="none" stroke={THIN} strokeWidth={HAIR} />
    </>
  )
}

function E() {
  return (
    <>
      <path d="M118 0.9 H88.9 V26" fill="none" stroke={THIN} strokeWidth={HAIR} />
      <path d="M116 7.1 H95.1 V26" fill="none" stroke={THIN} strokeWidth={HAIR} />
      <rect x="88" y="30" width="7.2" height="26" fill={SOLID} />
      <rect x="88" y="30" width="26" height="6.4" fill={SOLID} />
      <rect x="88" y="49.6" width="32" height="6.4" fill={SOLID} />
    </>
  )
}

export default function BrandMark({ className, letter = false }) {
  return (
    <svg
      viewBox={letter ? "0 -1 41 59" : "0 -1 122 59"}
      className={cn("h-6 w-auto shrink-0 overflow-visible", className)}
      aria-hidden
    >
      <g transform={SHIFT}>
        <A />
        {!letter && <C />}
        {!letter && <E />}
      </g>
    </svg>
  )
}

// The full name next to the mark: "ACE" is the mark itself, "Atlas" is set in type.
export function BrandLockup({ collapsed = false, className }) {
  if (collapsed) return <BrandMark letter className={cn("h-7", className)} />
  return (
    <span className={cn("flex items-center", className)}>
      <BrandMark className="h-[24px]" />
      {/* A thin rule between the mark and the name, as tall as the E. */}
      <span aria-hidden className="mx-3.5 h-[22px] w-px bg-[#5A564C]" />
      {/* Outfit, light and geometric; its capitals sit below the ACE letters. */}
      <span className="font-brand text-[25px] font-light leading-none tracking-[-0.005em] text-[#ECE8DF]">Atlas</span>
    </span>
  )
}
