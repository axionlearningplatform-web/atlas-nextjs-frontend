import assert from "node:assert/strict"
import test from "node:test"

import katex from "katex"

import { KATEX_RENDER_OPTIONS } from "../questionFieldLatex.js"
import { parseLatexPreviewSegments } from "../latexSegmentParser.js"
import { fromMarkdown } from "mdast-util-from-markdown"
import { mathFromMarkdown } from "mdast-util-math"
import { math } from "micromark-extension-math"

import { BOOKLET_MACROS, formatQuestionText, optionHasContent, optionsGridClass, partLabel, partVisuals, protectMathDollars, splitMath } from "../questionText.js"

test("part labels", () => {
  assert.equal(partLabel("a"), "(a)")
  assert.equal(partLabel("b(ii)"), "(b)(ii)")
  assert.equal(partLabel("", 2), "(c)")
  assert.deepEqual(partVisuals({ tikz_visuals: [{ id: 1, placement: "lead" }, { id: 2 }] }), {
    lead: [{ id: 1, placement: "lead" }],
    own: [{ id: 2 }],
  })
})

test("a multiple choice option is text, a diagram, or both", () => {
  assert.equal(optionHasContent({ text: " " }), false)
  assert.equal(optionHasContent({ text: "", tikz_visuals: [{ code: " ", svg: "" }] }), false)
  assert.equal(optionHasContent({ text: "$1$" }), true)
  assert.equal(optionHasContent({ text: "", tikz_visuals: [{ code: "\\draw;" }] }), true)
  assert.equal(optionHasContent({ tikz_visuals: [{ kind: "svg", svg: "<svg/>" }] }), true)
  assert.equal(optionsGridClass([{ text: "a" }, { text: "b", tikz_visuals: [] }]), "")
  assert.equal(optionsGridClass([{ text: "a" }, { tikz_visuals: [{ svg: "<svg/>" }] }]), "sm:grid-cols-2")
})

test("maths is never touched", () => {
  const maths = ["$x~y \\\\ z$", "$$a -- b$$", "\\[a\\par b\\]", "\\begin{align*} a &= b \\\\ c &= d \\end{align*}"]
  for (const value of maths) assert.equal(formatQuestionText(value), value)
  assert.deepEqual(splitMath("\\$3 and $x$").map((p) => p.math), [false, true])
  assert.equal(splitMath("cost \\$3 to \\$5").length, 1)
})

test("text-mode LaTeX reads as text", () => {
  assert.equal(formatQuestionText("One\\par two\\\\[2pt]three~four"), "One\n\ntwo\nthree four")
  assert.equal(formatQuestionText("``Quote'' 1--2 \\ldots"), "“Quote” 1–2 …")
  assert.equal(formatQuestionText("Plain text - and $x--1$"), "Plain text - and $x--1$")
})

test("lists and tables", () => {
  assert.equal(
    formatQuestionText("Do:\n\\begin{enumerate}\n\\item $x$\n\\item y\n\\begin{itemize}\\item z\\end{itemize}\n\\end{enumerate}").trim(),
    "Do:\n\n1. $x$\n2. y\n\n- z"
  )
  const table = formatQuestionText("\\begin{tabular}{|c|c|}\\hline A & $x^2$ \\\\ \\hline 1 & 50\\% \\\\ \\hline\\end{tabular}").trim()
  assert.match(table, /^\$\$.*\$\$$/)
  katex.renderToString(table.slice(2, -2), { throwOnError: true })
})

test("display maths gets its own block for markdown", () => {
  assert.equal(formatQuestionText("Let $$x=1$$ now", { markdown: true }), "Let \n\n$$\nx=1\n$$\n\n now")
})

test("escaped characters in the editor preview", () => {
  const segments = parseLatexPreviewSegments("Save 50\\% of \\$3 when $x=\\$1$ and \\textbf{now}")
  assert.deepEqual(segments.map((s) => [s.type, s.value]), [
    ["text", "Save 50\\% of \\$3 when "], ["inline", "x=\\$1"], ["text", " and "], ["inline", "\\textbf{now}"],
  ])
})

test("booklet macros render", () => {
  const uses = { "\\vect": 1, "\\bugvect": 1, "\\vech": 1, "\\vecmag": 1, "\\CIS": 1, "\\asin": 1, "\\acos": 1, "\\atan": 1, "\\proj": 2, "\\perpp": 2, "\\vectwo": 2, "\\nPr": 2, "\\nCr": 2, "\\vecthree": 3 }
  for (const name of Object.keys(BOOKLET_MACROS)) {
    katex.renderToString(`${name}${"{a}".repeat(uses[name] || 0)}`, { ...KATEX_RENDER_OPTIONS, throwOnError: true })
  }
})

// How remark-math (practice, question bank, moderation) splits a line into text and maths.
function remarkPieces(markdown) {
  const tree = fromMarkdown(markdown, { extensions: [math()], mdastExtensions: [mathFromMarkdown()] })
  return tree.children[0].children.map((node) => [node.type, node.value])
}

test("an escaped dollar inside maths no longer ends the maths", () => {
  const question =
    "One of each costs $\\$14$. Two notebooks, one pen, one ruler and one eraser cost $\\$19$. Find the price of each item."
  // Before: remark-math closed the maths at \$ and turned the sentence into italic maths.
  assert.deepEqual(remarkPieces(question).slice(0, 3), [["text", "One of each costs "], ["inlineMath", "\\"], ["text", "14"]])
  const pieces = remarkPieces(protectMathDollars(question))
  assert.deepEqual(pieces, [
    ["text", "One of each costs "],
    ["inlineMath", "{\\char36}14"],
    ["text", ". Two notebooks, one pen, one ruler and one eraser cost "],
    ["inlineMath", "{\\char36}19"],
    ["text", ". Find the price of each item."],
  ])
  const html = katex.renderToString("{\\char36}14", { throwOnError: true })
  assert.match(html.replace(/<annotation[\s\S]*?<\/annotation>/, "").replace(/<[^>]+>/g, ""), /^\$14/)
})

test("dollars outside maths, display maths and unfinished maths", () => {
  assert.equal(protectMathDollars("It costs \\$5 and $x$ is $\\$3$."), "It costs \\$5 and $x$ is ${\\char36}3$.")
  assert.equal(protectMathDollars("$$\\$1 + \\$2$$"), "$${\\char36}1 + {\\char36}2$$")
  assert.equal(protectMathDollars("$\\frac{1}{2}\\\\$ and \\$"), "$\\frac{1}{2}\\\\$ and \\$")
  assert.equal(protectMathDollars("open $\\$4 never closed"), "open $\\$4 never closed")
  assert.equal(protectMathDollars("no dollars at all"), "no dollars at all")
})

test("a diagram placed in question text sits where its line is", async () => {
  const { textWithDiagrams, unplacedVisuals, placeDiagramInText, unplaceDiagram, partVisuals: visualsOfPart, optionTextFromCells } = await import("../questionText.js")
  const visuals = [{ id: "q5-d1", svg: "<svg/>" }, { id: "q5-d2", svg: "<svg/>" }]
  const text = "The graph shows AS.\n\n[[diagram:q5-d1]]\n\nWhich row is correct?"
  assert.deepEqual(textWithDiagrams(text, visuals), [{ text: "The graph shows AS." }, { visual: visuals[0] }, { text: "Which row is correct?" }])
  assert.deepEqual(unplacedVisuals(visuals, text), [visuals[1]])
  assert.deepEqual(textWithDiagrams("Plain text", visuals), [{ text: "Plain text" }])
  // A line naming a missing diagram shows nothing.
  assert.deepEqual(textWithDiagrams("A [[diagram:gone]] B", visuals), [{ text: "A" }, { text: "B" }])
  // Placing at the cursor, and moving a line instead of copying it.
  assert.equal(placeDiagramInText("First. Second.", "q5-d1", 6), "First.\n\n[[diagram:q5-d1]]\n\nSecond.")
  assert.equal(placeDiagramInText(text, "q5-d1"), "The graph shows AS.\n\nWhich row is correct?\n\n[[diagram:q5-d1]]")
  assert.equal(unplaceDiagram(text, "q5-d1"), "The graph shows AS.\n\nWhich row is correct?")
  assert.deepEqual(visualsOfPart({ text: "[[diagram:a]] Explain.", tikz_visuals: [{ id: "a" }, { id: "b" }] }).own, [{ id: "b" }])
  assert.equal(optionTextFromCells(["Cause", "Effect"], ["Higher wages", "Lower AS"]), "Cause: Higher wages; Effect: Lower AS")
  assert.equal(optionHasContent({ text: "", cells: ["", "x"] }), true)
})
