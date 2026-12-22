import assert from "node:assert/strict"
import test from "node:test"

import { hasInlineMath, splitInlineMath } from "../inlineMath.js"
import { handleWrapKey, wrapSelection, wrapsLatex } from "../latexWrap.js"

test("$...$ and \\(...\\) are maths, the rest is text", () => {
  assert.deepEqual(splitInlineMath("Find $\\frac{dy}{dx}$ by the chain rule"), [
    { type: "text", value: "Find " },
    { type: "math", value: "\\frac{dy}{dx}" },
    { type: "text", value: " by the chain rule" },
  ])
  assert.deepEqual(splitInlineMath("Solve \\( x^2 = 4 \\)"), [
    { type: "text", value: "Solve " },
    { type: "math", value: "x^2 = 4" },
  ])
  assert.deepEqual(splitInlineMath("$a$ and $b$").filter((p) => p.type === "math").map((p) => p.value), ["a", "b"])
})

test("money and stray dollar signs stay as text", () => {
  for (const text of ["Costs $5 and $10", "A $ sign", "Pay $ 5$", "Price \\$3"]) {
    assert.equal(hasInlineMath(text), false, text)
  }
  assert.equal(splitInlineMath("Price \\$3").map((p) => p.value).join(""), "Price $3")
  assert.deepEqual(splitInlineMath(""), [])
})

test("typing a wrap key with text selected wraps it and keeps it selected", () => {
  assert.deepEqual(wrapSelection("x^2 + 1", 0, 3, "$"), { from: 0, to: 3, text: "$x^2$", selectionStart: 1, selectionEnd: 4 })
  assert.equal(wrapSelection("abc", 1, 2, "(").text, "(b)")
  assert.equal(wrapSelection("abc", 1, 2, "{").text, "{b}")
  assert.equal(wrapSelection("abc", 1, 2, "[").text, "[b]")
  assert.equal(wrapSelection("abc", 1, 1, "$"), null)
  assert.equal(wrapSelection("abc", 0, 2, "a"), null)
})

function fakeBox({ tag = "TEXTAREA", type, value, start, end, closest = null }) {
  return {
    tagName: tag,
    type,
    value,
    selectionStart: start,
    selectionEnd: end,
    closest: () => closest,
    setSelectionRange(a, b) {
      this.selectionStart = a
      this.selectionEnd = b
    },
    ownerDocument: {
      execCommand(_, __, text) {
        box.value = box.value.slice(0, box.selectionStart) + text + box.value.slice(box.selectionEnd)
        return true
      },
    },
    dispatchEvent() {},
  }
}
let box

test("the key handler wraps in text boxes but not passwords or opted-out boxes", () => {
  box = fakeBox({ value: "area = pi r^2", start: 7, end: 13 })
  let prevented = false
  const event = (key, target) => ({ key, target, preventDefault: () => { prevented = true } })
  assert.equal(handleWrapKey(event("$", box)), true)
  assert.equal(prevented, true)
  assert.equal(box.value, "area = $pi r^2$")
  assert.deepEqual([box.selectionStart, box.selectionEnd], [8, 14])

  assert.equal(wrapsLatex(fakeBox({ tag: "INPUT", type: "password", value: "", start: 0, end: 0 })), false)
  assert.equal(wrapsLatex(fakeBox({ tag: "INPUT", type: "text", value: "", start: 0, end: 0 })), true)
  assert.equal(wrapsLatex(fakeBox({ value: "", start: 0, end: 0, closest: {} })), false)
  assert.equal(handleWrapKey({ key: "$", metaKey: true, target: box, preventDefault() {} }), false)
})
