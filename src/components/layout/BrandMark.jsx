"use client"

import { useId } from "react"
import { cn } from "@/lib/utils"

// The ACE Atlas logo, drawn for the sidebar: the tutoring centre's split letters (solid strokes against
// thin double lines) set side by side in the site's periwinkle, a thin rule as tall as the E, then
// "Atlas" in Outfit with a cut in its A. `letter` draws only the A, for the collapsed sidebar.
// Units: the ACE letters run from y=30 to the baseline at y=280.

// A diagonal gradient, deeper at the bottom left and paler at the top right: periwinkle on the dark
// theme, ACE blue on the light one (--brand-1..3 in globals.css).
const STOPS = [["0", "var(--brand-1)"], ["0.5", "var(--brand-2)"], ["1", "var(--brand-3)"]]
// Thin enough to read as a double line, thick enough to stay visible at sidebar size.
const HAIR = 9

// "Atlas": Outfit at this size puts its capitals just under the ACE letters.
const WORD_X = 1210
const WORD_SIZE = 326

function A({ paint }) {
  return (
    <>
      <polygon points="148,30 186,30 130,280 84,280" fill={paint} />
      {/* The two thin lines are parallel. */}
      <line x1="194" y1="30" x2="264" y2="280" stroke={paint} strokeWidth={HAIR} />
      <line x1="224" y1="30" x2="294" y2="280" stroke={paint} strokeWidth={HAIR} />
      <rect x="118" y="186" width="120" height="22" fill={paint} />
    </>
  )
}

function C({ paint }) {
  return (
    <>
      <path d="M525.23 88.51 A98 108 0 0 0 350.54 166.29" fill="none" stroke={paint} strokeWidth="30" />
      <path d="M341.05 171.7 A108 120 0 0 0 536.47 223.83" fill="none" stroke={paint} strokeWidth={HAIR} />
      <path d="M368.78 167.53 A80 90 0 0 0 509.28 212.85" fill="none" stroke={paint} strokeWidth={HAIR} />
    </>
  )
}

function E({ paint }) {
  return (
    <>
      <path d="M785 34.5 H609.5 V140" fill="none" stroke={paint} strokeWidth={HAIR} />
      <path d="M770 68.5 H643.5 V140" fill="none" stroke={paint} strokeWidth={HAIR} />
      <rect x="605" y="160" width="36" height="120" fill={paint} />
      <rect x="605" y="160" width="180" height="26" fill={paint} />
      <rect x="605" y="254" width="180" height="26" fill={paint} />
    </>
  )
}

export default function BrandMark({ className, letter = false }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "")
  const paint = `url(#ace-${id})`
  const cut = `cut-${id}`
  return (
    <svg
      viewBox={letter ? "74 22 240 266" : "74 22 1880 266"}
      className={cn("h-6 w-auto shrink-0 overflow-visible", className)}
      aria-hidden
    >
      <defs>
        <linearGradient id={`ace-${id}`} x1="80" y1="280" x2={letter ? 310 : 790} y2="30" gradientUnits="userSpaceOnUse">
          {STOPS.map(([offset, colour]) => <stop key={offset} offset={offset} stopColor={colour} />)}
        </linearGradient>
        {!letter && (
          <mask id={cut} maskUnits="userSpaceOnUse" x="1100" y="0" width="900" height="300">
            <rect x="1100" y="0" width="900" height="300" fill="#fff" />
            {/* The gap across the A's left leg, just above its crossbar. */}
            <rect x={WORD_X - 20} y={280 - 0.296 * WORD_SIZE} width={0.4 * WORD_SIZE} height={0.053 * WORD_SIZE} fill="#000" />
          </mask>
        )}
      </defs>
      <A paint={paint} />
      {!letter && (
        <>
          <C paint={paint} />
          <E paint={paint} />
          <rect x="1015" y="30" width="10" height="250" fill="var(--ax-line-5)" />
          <text x={WORD_X} y="280" mask={`url(#${cut})`} className="font-brand" fontSize={WORD_SIZE} fontWeight="400" fill="var(--ax-text)">
            Atlas
          </text>
        </>
      )}
    </svg>
  )
}

// The whole logo is one drawing; collapsed, only the A.
export function BrandLockup({ collapsed = false, className }) {
  if (collapsed) return <BrandMark letter className={cn("h-7", className)} />
  return <BrandMark className={cn("h-[24px]", className)} />
}
