// Shared by the Automation page's parts (app/subjects/[slug]/automation).

export const LEVEL_SHORT = { foundational: "F", intermediate: "I", exam_practice: "EP", challenge: "C" }
export const LEVEL_NAMES = { foundational: "Foundational", intermediate: "Intermediate", exam_practice: "Exam Practice", challenge: "Challenge" }
export const FORMAT_NAMES = { mcq: "Multiple choice", short: "Short answer", multi: "Multi-part" }
export const FORMAT_SHORT = { mcq: "MCQ", short: "Short", multi: "Multi-part" }

// Small amounts keep their detail: a question costs fractions of a cent.
export function money(value) {
  if (value === null || value === undefined) return "—"
  if (value === 0) return "$0.00"
  if (value < 0.01) return `$${value.toFixed(4)}`
  if (value < 100) return `$${value.toFixed(2)}`
  return `$${Math.round(value).toLocaleString()}`
}

export function duration(seconds) {
  if (!seconds) return ""
  if (seconds < 90) return "about a minute"
  const minutes = Math.round(seconds / 60)
  return minutes < 60 ? `about ${minutes} minutes` : `about ${Math.round(minutes / 6) / 10} hours`
}

export function when(iso) {
  if (!iso) return ""
  const date = new Date(iso)
  const today = new Date()
  const sameDay = date.toDateString() === today.toDateString()
  const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
  return sameDay ? `Today ${time}` : `${date.toLocaleDateString(undefined, { day: "numeric", month: "short" })} ${time}`
}

// The same spread the server uses (questions/automation.py, _spread): neighbouring questions differ in level and kind.
export function spread(count, levels, formats) {
  if (!levels.length || !formats.length) return []
  const combos = []
  for (let k = 0; k < formats.length; k += 1) {
    for (let j = 0; j < levels.length; j += 1) combos.push([levels[j], formats[(j + k) % formats.length]])
  }
  return Array.from({ length: count }, (_, i) => combos[i % combos.length])
}
