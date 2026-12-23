/**
 * Display-only helpers for question text and parts, shared by the editor preview, the booklet
 * import and the student pages. Stored LaTeX is never changed.
 */

/** KaTeX macros from the ACE Maths booklets. */
export const BOOKLET_MACROS = {
  "\\vect": "\\utilde{#1}",
  "\\bugvect": "\\utilde{#1}",
  "\\vech": "\\overrightharpoon{#1}",
  "\\vecmag": "\\left|\\overrightharpoon{#1}\\right|",
  "\\proj": "\\text{proj}_{\\utilde{#2}}\\,\\utilde{#1}",
  "\\perpp": "\\text{perp}_{\\utilde{#2}}\\,\\utilde{#1}",
  "\\ihat": "\\utilde{i}",
  "\\jhat": "\\utilde{j}",
  "\\khat": "\\utilde{k}",
  "\\vectwo": "\\begin{pmatrix}#1\\\\#2\\end{pmatrix}",
  "\\vecthree": "\\begin{pmatrix}#1\\\\#2\\\\#3\\end{pmatrix}",
  "\\CIS": "\\cos #1 + i\\sin #1",
  "\\cis": "\\operatorname{cis}",
  "\\Arg": "\\operatorname{Arg}",
  "\\nPr": "{}^{#1}\\!P_{#2}",
  "\\nCr": "{}^{#1}\\!C_{#2}",
  "\\asin": "\\sin^{-1}\\left(#1\\right)",
  "\\acos": "\\cos^{-1}\\left(#1\\right)",
  "\\atan": "\\tan^{-1}\\left(#1\\right)",
}

/** "a" -> "(a)", "a(i)" -> "(a)(i)". */
export function partLabel(label, index = 0) {
  const text = String(label || "").trim() || String.fromCharCode(97 + index)
  const open = text.indexOf("(")
  return open > 0 ? `(${text.slice(0, open)})${text.slice(open)}` : `(${text})`
}

// ── diagrams placed in question text ─────────────────────────────────────────
// A question's own diagram can sit between two sentences of its text: a line [[diagram:ID]] naming one of
// the diagrams stored with that text (the question's stem_tikz_visuals, a part's tikz_visuals), as worked
// solutions do (lib/solutions.js). A diagram that no line places is shown after the text, as before.

const DIAGRAM_LINE = /[ \t]*\[\[diagram:([A-Za-z0-9_-]{1,80})\]\][ \t]*/g

export const diagramLine = (id) => `[[diagram:${id}]]`

/** The ids the texts place, in order. */
export function placedDiagramIds(...texts) {
  return texts.flatMap((text) => [...String(text || "").matchAll(DIAGRAM_LINE)].map((match) => match[1]))
}

/** The diagrams none of the texts place: shown after the text, where diagrams always were. */
export function unplacedVisuals(visuals, ...texts) {
  const placed = new Set(placedDiagramIds(...texts))
  return (visuals || []).filter((visual) => !placed.has(String(visual?.id)))
}

/** The text without its diagram lines (a one-line summary, a search). */
export function withoutDiagramLines(text) {
  return String(text || "").replace(DIAGRAM_LINE, " ").replace(/\n{3,}/g, "\n\n")
}

/** [{text} | {visual}] in reading order. A line naming a diagram that does not exist is left out. */
export function textWithDiagrams(text, visuals = []) {
  const source = String(text || "")
  if (!source.includes("[[diagram:")) return source.trim() ? [{ text: source }] : []
  const byId = new Map((visuals || []).map((visual) => [String(visual?.id), visual]))
  const blocks = []
  let position = 0
  const pushText = (value) => {
    if (value.trim()) blocks.push({ text: value.replace(/^\n+|\n+$/g, "") })
  }
  for (const match of source.matchAll(DIAGRAM_LINE)) {
    pushText(source.slice(position, match.index))
    const visual = byId.get(match[1])
    if (visual) blocks.push({ visual })
    position = match.index + match[0].length
  }
  pushText(source.slice(position))
  return blocks
}

/**
 * The text with the diagram's line at `at` (a cursor position), on a line of its own. A line the diagram
 * already had is moved, never copied. Without `at` the line goes at the end.
 */
export function placeDiagramInText(text, id, at = null) {
  const marker = diagramLine(id)
  let source = String(text || "")
  let cursor = at ?? source.length
  const existing = source.indexOf(marker)
  if (existing >= 0) {
    if (cursor > existing) cursor = Math.max(existing, cursor - marker.length)
    source = source.slice(0, existing) + source.slice(existing + marker.length)
  }
  const before = source.slice(0, cursor).replace(/[ \t\n]+$/, "")
  const after = source.slice(cursor).replace(/^[ \t\n]+/, "")
  return [before, marker, after].filter(Boolean).join("\n\n").replace(/\n{3,}/g, "\n\n")
}

/** The text without this diagram's line: it is shown after the text again. */
export function unplaceDiagram(text, id) {
  return String(text || "").replace(DIAGRAM_LINE, (line, found) => (found === id ? "\n\n" : line)).replace(/\n{3,}/g, "\n\n").trim()
}

/** Diagrams that belong to a part's lead text, and those of the part itself; neither has those its text places. */
export function partVisuals(part) {
  const visuals = unplacedVisuals(part?.tikz_visuals || [], part?.lead_text, part?.text)
  return {
    lead: visuals.filter((visual) => visual?.placement === "lead"),
    own: visuals.filter((visual) => visual?.placement !== "lead"),
  }
}

// ── multiple choice options as rows of a table ────────────────────────────────

/** The column headings when the options are rows of a table, else []. */
export function optionColumns(question) {
  const columns = question?.mcq_columns || question?.columns || []
  return columns.length >= 2 ? columns : []
}

/** "Cause: ...; Effect: ...": the option's text for everything that reads options as text. As the server stores it. */
export function optionTextFromCells(columns, cells) {
  return (columns || []).map((heading, index) => [heading, String(cells?.[index] || "").trim()])
    .filter(([, cell]) => cell)
    .map(([heading, cell]) => (heading ? `${heading}: ${cell}` : cell))
    .join("; ")
}

/** A diagram with something to show: TikZ code, or a generated SVG. */
export function hasVisualContent(visual) {
  return Boolean(String(visual?.code || "").trim() || visual?.svg)
}

/** A multiple choice option may be text (or a table row), a diagram, or both. */
export function optionHasContent(option) {
  return Boolean(String(option?.text || "").trim()) || (option?.cells || []).some((cell) => String(cell || "").trim()) || (option?.tikz_visuals || []).some(hasVisualContent)
}

/** Diagram options sit two to a row on wide screens: A, B over C, D. */
export function optionsGridClass(options) {
  return (options || []).some((option) => (option?.tikz_visuals || []).some(hasVisualContent)) ? "sm:grid-cols-2" : ""
}

const MATH_ENV = "(?:align|gather|equation|eqnarray|multline|alignat|flalign)\\*?|aligned|gathered|split|cases|array|[pbvBV]?matrix|smallmatrix"
const MATH = new RegExp(
  [
    "\\$\\$[\\s\\S]*?\\$\\$",
    "\\\\\\[[\\s\\S]*?\\\\\\]",
    "\\\\\\([\\s\\S]*?\\\\\\)",
    "(?<!\\\\)\\$(?:\\\\[\\s\\S]|[^$\\\\])*\\$",
    `\\\\begin\\{(${MATH_ENV})\\}[\\s\\S]*?\\\\end\\{\\1\\}`,
  ].join("|"),
  "g"
)

/**
 * Escaped dollars inside maths ("costs $\$14$") become {\char36}, which KaTeX draws as $.
 * remark-math does not skip \$ inside $...$: it ends the maths at that dollar, and the rest of the
 * sentence turns into italic maths. The question editor's preview has its own parser, so it looked
 * right there but not in practice, the question bank or moderation. \$ outside maths is left alone
 * (Markdown shows it as $).
 */
export function protectMathDollars(value) {
  const source = String(value ?? "")
  if (!source.includes("\\$")) return source
  let out = ""
  let i = 0
  while (i < source.length) {
    const ch = source[i]
    if (ch === "\\") {
      out += source.slice(i, i + 2)
      i += 2
      continue
    }
    if (ch === "$") {
      const size = source[i + 1] === "$" ? 2 : 1
      let j = i + size
      while (j < source.length) {
        if (source[j] === "\\") j += 2
        else if (source[j] === "$" && (size === 1 || source[j + 1] === "$")) break
        else j += 1
      }
      if (j < source.length) {
        const body = source.slice(i + size, j).replace(/\\[\s\S]/g, (pair) => (pair === "\\$" ? "{\\char36}" : pair))
        out += source.slice(i, i + size) + body + source.slice(j, j + size)
        i = j + size
        continue
      }
    }
    out += ch
    i += 1
  }
  return out
}

/** [{math: bool, text}] in order. An escaped \$ never opens maths. */
export function splitMath(value) {
  const source = String(value || "")
  const out = []
  let position = 0
  for (const match of source.matchAll(MATH)) {
    if (match.index > position) out.push({ math: false, text: source.slice(position, match.index) })
    out.push({ math: true, text: match[0] })
    position = match.index + match[0].length
  }
  if (position < source.length) out.push({ math: false, text: source.slice(position) })
  return out
}

function tableToArray(columns, body) {
  const spec = columns.replace(/[pmbX]\{[^{}]*\}|X/g, "l").replace(/[^lcr|]/g, "") || "l"
  const rows = body
    .split(/\\\\(?:\[[^\]]*\])?/)
    .map((row) => {
      const lines = row.match(/\\hline|\\(?:top|mid|bottom)rule/g) || []
      const cells = row.replace(/\\hline|\\(?:top|mid|bottom)rule/g, "").trim()
      const text = cells ? cells.split(/(?<!\\)&/).map((cell) => `\\text{${cell.trim()}}`).join(" & ") : ""
      return `${lines.map(() => "\\hline ").join("")}${text}`
    })
  return `$$\\begin{array}{${spec}}${rows.join(" \\\\ ").replace(/ \\\\ $/, "")}\\end{array}$$`
}

/** Lists and tables span maths, so they are handled before the text is split. */
function convertBlocks(source) {
  let text = source.replace(
    /\\begin\{tabular\*?\}(?:\[[^\]]*\])?\{((?:[^{}]|\{[^{}]*\})*)\}([\s\S]*?)\\end\{tabular\*?\}/g,
    (_, columns, body) => `\n\n${tableToArray(columns, body)}\n\n`
  )
  const list = /\\begin\{(enumerate|itemize)\}(?:\[[^\]]*\])?((?:(?!\\begin\{(?:enumerate|itemize)\})[\s\S])*?)\\end\{\1\}/
  for (let guard = 0; guard < 20 && list.test(text); guard += 1) {
    text = text.replace(list, (_, kind, body) => {
      let number = 0
      const items = body
        .split(/\\item(?![A-Za-z])\s*/)
        .slice(1)
        .map((item) => {
          const label = item.match(/^\[([^\]]*)\]\s*/)
          number += 1
          const marker = label ? `${label[1]} ` : kind === "enumerate" ? `${number}. ` : "- "
          return `${marker}${item.slice(label ? label[0].length : 0).trim()}`
        })
      return `\n\n${items.join("\n")}\n\n`
    })
  }
  return text
}

function convertText(text) {
  return text
    .replace(/\\(?:begin|end)\{(?:center|flushleft|flushright|quote|quotation)\}/g, "\n\n")
    .replace(/\\par(?![A-Za-z])[ \t]*/g, "\n\n")
    .replace(/\\newline(?![A-Za-z])[ \t]*/g, "\n")
    .replace(/\\\\\*?(?:\[[^\]\n]*\])?[ \t]*\n?/g, "\n")
    .replace(/\\q?quad(?![A-Za-z])[ \t]*/g, " ")
    .replace(/\\(?:ldots|dots|textellipsis)(?![A-Za-z])(?:\{\})?/g, "…")
    .replace(/\\emph\{/g, "\\textit{")
    .replace(/(?<!\\)~/g, " ")
    .replace(/(?<!`)``(?!`)/g, "“")
    .replace(/''/g, "”")
    .replace(/(?<=\w) ?--- ?(?=\w)/g, "—")
    .replace(/(?<=[\w)$])--(?=[\w($])/g, "–")
}

/** Text-mode LaTeX (paragraphs, line breaks, lists, tables, quotes) -> plain text around untouched maths. */
export function formatQuestionText(value, { markdown = false } = {}) {
  const source = String(value ?? "").replace(/\r\n?/g, "\n")
  if (!/[\\~`']|--|\$\$/.test(source)) return source
  return splitMath(convertBlocks(source))
    .map(({ math, text }) => {
      if (!math) return convertText(text)
      if (!markdown) return text
      const display = text.match(/^(?:\$\$([\s\S]*)\$\$|\\\[([\s\S]*)\\\])$/)
      if (display) return `\n\n$$\n${(display[1] ?? display[2]).trim()}\n$$\n\n`
      return text.startsWith("\\begin") ? `\n\n$$\n${text}\n$$\n\n` : text
    })
    .join("")
    .replace(/\n{3,}/g, "\n\n")
}
