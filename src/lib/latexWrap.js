// Overleaf-style wrapping: with text selected in a text box, typing $ ( { or [ wraps the
// selection in that symbol and its partner instead of replacing it. Installed once for the
// whole app (components/LatexWrapKeys.jsx), so every box LaTeX is typed into gets it.

export const WRAP_PAIRS = { $: "$", "(": ")", "{": "}", "[": "]" }

// Inputs whose text is never LaTeX.
const SKIPPED_INPUTS = new Set(["email", "password", "url", "number", "tel", "search"])

// Opt a box out with data-latex-wrap="off" on it or on any ancestor.
export function wrapsLatex(element) {
  if (!element || element.disabled || element.readOnly) return false
  if (element.closest?.('[data-latex-wrap="off"]')) return false
  const tag = element.tagName
  if (tag === "TEXTAREA") return true
  if (tag !== "INPUT") return false
  return !SKIPPED_INPUTS.has(String(element.type || "text").toLowerCase())
}

// The text to put in place of the selection, and where the selection goes afterwards
// (still on the wrapped text, so you can wrap it again), or null when nothing should happen.
export function wrapSelection(value, start, end, key) {
  const close = WRAP_PAIRS[key]
  if (close === undefined || start == null || end == null || start === end) return null
  const from = Math.min(start, end)
  const to = Math.max(start, end)
  const selected = String(value).slice(from, to)
  return {
    from,
    to,
    text: `${key}${selected}${close}`,
    selectionStart: from + key.length,
    selectionEnd: from + key.length + selected.length,
  }
}

export function handleWrapKey(event) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return false
  if (!(event.key in WRAP_PAIRS)) return false
  const element = event.target
  if (!wrapsLatex(element)) return false
  let start
  let end
  try {
    start = element.selectionStart
    end = element.selectionEnd
  } catch {
    return false
  }
  const wrap = wrapSelection(element.value, start, end, event.key)
  if (!wrap) return false

  event.preventDefault()
  element.setSelectionRange(wrap.from, wrap.to)
  // insertText keeps the browser's undo history and fires the input event React listens for.
  let inserted = false
  try {
    inserted = element.ownerDocument.execCommand("insertText", false, wrap.text)
  } catch {
    inserted = false
  }
  if (!inserted || element.value.slice(wrap.from, wrap.from + wrap.text.length) !== wrap.text) {
    const proto = Object.getPrototypeOf(element)
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set
    const next = element.value.slice(0, wrap.from) + wrap.text + element.value.slice(wrap.to)
    if (setter) setter.call(element, next)
    else element.value = next
    element.dispatchEvent(new Event("input", { bubbles: true }))
  }
  element.setSelectionRange(wrap.selectionStart, wrap.selectionEnd)
  return true
}
