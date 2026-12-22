import { cn } from "@/lib/utils"

// Small textbook-style line drawings, one per subject: thin ink and blue lines with a single
// yellow point for the thing that matters. Decorative only.

// Theme colours: periwinkle and ivory when dark, ACE blue and charcoal when light.
const LINE = "var(--ax-peri)"
const IVORY = "var(--ax-text)"

// Skeletal formula of an aromatic ester (a benzoate): benzene ring, C=O, the ester oxygen and an alkyl tail.
const RING = [0, 1, 2, 3, 4, 5].map((i) => {
  const a = (Math.PI / 3) * i - Math.PI / 2
  return [32 + 24 * Math.cos(a), 50 + 24 * Math.sin(a)]
})
const inner = (a, b) => {
  const pull = (p) => [32 + (p[0] - 32) * 0.76, 50 + (p[1] - 50) * 0.76]
  const [p, q] = [pull(a), pull(b)]
  const trim = (u, v) => [u[0] + (v[0] - u[0]) * 0.14, u[1] + (v[1] - u[1]) * 0.14]
  return [trim(p, q), trim(q, p)]
}

function Chemistry() {
  const ring = RING.map((p) => p.join(",")).join(" ")
  return (
    <>
      <polygon points={ring} fill="none" stroke={LINE} strokeWidth="1.4" strokeLinejoin="round" />
      {[[0, 1], [2, 3], [4, 5]].map(([a, b]) => {
        const [p, q] = inner(RING[a], RING[b])
        return <line key={a} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={LINE} strokeWidth="1.2" opacity="0.75" />
      })}
      <polyline points={`${RING[1].join(",")} 72,27 84.5,34.2`} fill="none" stroke={LINE} strokeWidth="1.4" strokeLinejoin="round" />
      <line x1="70" y1="27" x2="70" y2="10" stroke={IVORY} strokeWidth="1.2" opacity="0.85" />
      <line x1="74" y1="27" x2="74" y2="10" stroke={IVORY} strokeWidth="1.2" opacity="0.85" />
      <text x="72" y="3.5" textAnchor="middle" dominantBaseline="middle" fontSize="11" fill={IVORY} opacity="0.85">O</text>
      <text x="91" y="37.8" textAnchor="middle" dominantBaseline="middle" fontSize="11" fill={IVORY} opacity="0.85">O</text>
      <polyline points="97.5,34.2 110,27 123,34.5 136,27" fill="none" stroke={LINE} strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="110" cy="27" r="3.6" className="ax-fig-mark" />
    </>
  )
}

function Mathematics() {
  return (
    <>
      <line x1="8" y1="76" x2="132" y2="76" stroke={LINE} strokeWidth="1" opacity="0.6" />
      <line x1="14" y1="6" x2="14" y2="82" stroke={LINE} strokeWidth="1" opacity="0.6" />
      <path d="M14 70 C 50 68, 74 58, 96 36 S 122 10, 130 6" fill="none" stroke={IVORY} strokeWidth="1.4" opacity="0.9" />
      <line x1="58" y1="78" x2="132" y2="24" stroke={LINE} strokeWidth="1.1" strokeDasharray="3 4" />
      <circle cx="96" cy="36" r="3.6" className="ax-fig-mark" />
    </>
  )
}

function Economics() {
  return (
    <>
      <line x1="12" y1="80" x2="132" y2="80" stroke={LINE} strokeWidth="1" opacity="0.6" />
      <line x1="16" y1="4" x2="16" y2="84" stroke={LINE} strokeWidth="1" opacity="0.6" />
      <path d="M26 10 C 54 34, 90 64, 126 74" fill="none" stroke={LINE} strokeWidth="1.4" />
      <path d="M26 74 C 60 60, 96 34, 126 12" fill="none" stroke={IVORY} strokeWidth="1.4" opacity="0.9" />
      <line x1="16" y1="47" x2="73" y2="47" stroke={LINE} strokeWidth="1" strokeDasharray="3 4" opacity="0.7" />
      <line x1="73" y1="47" x2="73" y2="80" stroke={LINE} strokeWidth="1" strokeDasharray="3 4" opacity="0.7" />
      <circle cx="73" cy="47" r="3.6" className="ax-fig-mark" />
    </>
  )
}

function Physics() {
  return (
    <>
      <line x1="6" y1="44" x2="134" y2="44" stroke={LINE} strokeWidth="1" opacity="0.55" />
      <path d="M6 44 C 18 6, 34 6, 46 44 S 74 82, 86 44 S 114 6, 126 44" fill="none" stroke={LINE} strokeWidth="1.4" />
      <line x1="28" y1="44" x2="54" y2="22" stroke={IVORY} strokeWidth="1.2" opacity="0.85" />
      <polyline points="46,21 54,22 52,30" fill="none" stroke={IVORY} strokeWidth="1.2" opacity="0.85" />
      <circle cx="28" cy="44" r="3.6" className="ax-fig-mark" />
    </>
  )
}

// A short run of double helix: two backbones half a turn apart, with base pairs between them.
const HELIX = (() => {
  const strand = (phase) => {
    let d = ""
    for (let x = 6; x <= 134; x += 2) {
      const y = 44 + 26 * Math.sin((x - 6) / 128 * Math.PI * 3 + phase)
      d += `${d ? " L" : "M"}${x} ${y.toFixed(2)}`
    }
    return d
  }
  const pairs = []
  for (let x = 12; x <= 130; x += 8) {
    const s = Math.sin((x - 6) / 128 * Math.PI * 3)
    if (Math.abs(s) > 0.22) pairs.push({ x, a: 44 + 26 * s, b: 44 - 26 * s })
  }
  return { one: strand(0), two: strand(Math.PI), pairs }
})()

function Biology() {
  return (
    <>
      {HELIX.pairs.map((p) => (
        <line key={p.x} x1={p.x} y1={p.a} x2={p.x} y2={p.b} stroke={IVORY} strokeWidth="1" opacity="0.4" />
      ))}
      <path d={HELIX.two} fill="none" stroke={LINE} strokeWidth="1.4" opacity="0.55" />
      <path d={HELIX.one} fill="none" stroke={LINE} strokeWidth="1.4" />
      <circle cx="49" cy="44" r="3.6" className="ax-fig-mark" />
    </>
  )
}

function Generic() {
  return (
    <>
      <line x1="10" y1="76" x2="132" y2="76" stroke={LINE} strokeWidth="1" opacity="0.6" />
      <path d="M12 66 C 46 64, 70 50, 92 30 S 120 12, 130 10" fill="none" stroke={LINE} strokeWidth="1.4" />
      <circle cx="92" cy="30" r="3.6" className="ax-fig-mark" />
    </>
  )
}

const FIGURES = { chemistry: Chemistry, mathematics: Mathematics, economics: Economics, physics: Physics, biology: Biology }

// "mathematics-extension-1-year-12" -> Mathematics; works for an area, a course or a class's course.
export function figureFor(subject) {
  const slug = subject?.area?.slug || subject?.slug || ""
  const key = Object.keys(FIGURES).find((name) => slug.startsWith(name))
  return FIGURES[key] || Generic
}

export const SUBJECT_CODES = { chemistry: "CHEM", mathematics: "MATH", economics: "ECON", physics: "PHYS", biology: "BIOL" }

export function subjectCode(subject) {
  const slug = subject?.area?.slug || subject?.slug || ""
  const key = Object.keys(SUBJECT_CODES).find((name) => slug.startsWith(name))
  return SUBJECT_CODES[key] || (subject?.name || "").slice(0, 4).toUpperCase()
}

// The point is quiet periwinkle until the card around it (a .group) is hovered, then it turns yellow;
// lit keeps it yellow, for the one figure on a page that marks the thing to do next.
export default function SubjectFigure({ subject, className, lit = false }) {
  const draw = figureFor(subject)
  return (
    <svg
      viewBox="0 0 140 88"
      className={cn(
        "h-[60px] w-auto overflow-visible [&_.ax-fig-mark]:transition-colors [&_.ax-fig-mark]:duration-300",
        lit ? "[&_.ax-fig-mark]:fill-ax-mark" : "[&_.ax-fig-mark]:fill-ax-peri-soft group-hover:[&_.ax-fig-mark]:fill-ax-mark",
        className
      )}
      aria-hidden
    >
      {draw()}
    </svg>
  )
}
