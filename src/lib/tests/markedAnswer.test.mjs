import assert from "node:assert/strict"
import test from "node:test"

import { criteriaGroups, forStorage, formatMarks, isMarkedAnswer, isRefusal, nearestLine, noteTitle, numberedNotes, pageNotices, regions, splitMaths, targetOfLine, typedRows, usedHeight, zoomAround } from "../markedAnswer.js"

const note = (id, kind, criterion, lines) => ({ id, kind, criterion, lines, label: id, why: [], fix: [], quote: "" })
const result = {
  schema: 2, mode: "draw", marks: { awarded: 1, max: 2 }, marks_awarded: 1, marks_possible: 2,
  parts: [{ key: "a", label: "a", awarded: 1, max: 1 }, { key: "b", label: "b", awarded: 0, max: 1 }],
  criteria: [
    { id: "a.1", part: "a", awarded: 1, max: 1, evidence: ["1.1"], given: true },
    { id: "b.1", part: "b", awarded: 0, max: 1, evidence: ["1.2"], given: true },
  ],
  annotations: [note("i1", "slip", "b.1", ["1.2"]), note("s1", "strength", "a.1", ["1.1"]), note("i2", "style", "", ["1.3"])],
  lines: { 1.1: "ok", 1.2: "wrong", 1.3: "ok" },
  blocks: [
    { id: "1.1", page: 1, box: [0, 0, 1, 0.1], kind: "maths", raw: "$x$" },
    { id: "1.2", page: 1, box: [0, 0.2, 1, 0.1], kind: "maths" },
    { id: "1.3", page: 1, box: [0, 0.4, 1, 0.1], kind: "text" },
    { id: "1.4", page: 1, box: [0, 0.6, 1, 0.1], kind: "scribble" },
  ],
  pages: { received: 1, marked: [1], empty: [], repeated: [], unread: [] },
}

test("results are told apart from refusals and older markings", () => {
  assert.deepEqual([isMarkedAnswer(result), isMarkedAnswer({ schema: 2, marks: null }), isMarkedAnswer({ marks_awarded: 1 })], [true, false, false])
  assert.deepEqual([isRefusal({ schema: 2, marks: null }), isRefusal(result), isRefusal({})], [true, false, false])
})

test("mistakes are numbered, praise is not", () => {
  assert.deepEqual(numberedNotes(result).map((n) => n.number), [1, null, 2])
})

test("lines get their colour and the number of their note", () => {
  assert.deepEqual(regions(result).map((r) => [r.id, r.tone, r.number]), [["1.1", "earned", null], ["1.2", "wrong", 1], ["1.3", "plain", 2]])
})

test("criteria keep their notes and the teacher's diagram, blank rows ignored", () => {
  const question = { parts: [{ marking_criteria: [{ text: " " }, { text: "Draws it", visual: { svg: "<svg/>" } }] }, { marking_criteria: [{ text: "x" }] }] }
  const { groups, loose } = criteriaGroups(result, question)
  assert.deepEqual(groups.map((g) => g.criteria.map((c) => [c.id, Boolean(c.visual), c.notes.map((n) => n.id)])), [[["a.1", true, ["s1"]]], [["b.1", false, ["i1"]]]])
  assert.deepEqual(loose.map((n) => n.id), ["i2"])
})

test("tapping a line opens its note, then its criterion, then only itself", () => {
  assert.equal(targetOfLine(result, "1.2").id, "i1")
  assert.equal(targetOfLine({ ...result, annotations: [] }, "1.1").id, "a.1")
  assert.deepEqual(targetOfLine({ ...result, annotations: [] }, "1.3").lines, ["1.3"])
})

test("maths is split out, half-typed maths stays words", () => {
  assert.deepEqual(splitMaths("so $x=2$ now"), [{ t: "text", v: "so " }, { t: "math", v: "x=2" }, { t: "text", v: " now" }])
  assert.deepEqual(splitMaths("so $x=2"), [{ t: "text", v: "so $x=2" }])
  assert.deepEqual(splitMaths("costs \\$5"), [{ t: "text", v: "costs $5" }])
})

test("note titles never show loose dollar signs", () => {
  assert.deepEqual(noteTitle("Reversing $dx$").map((p) => p.t), ["text", "math"])
  assert.deepEqual(noteTitle("Reversing $\\frac{d"), [{ t: "text", v: "Reversing \\frac{d" }])
})

test("skipped pages are explained", () => {
  assert.deepEqual(pageNotices({ mode: "photo", pages: { empty: [2, 3], repeated: [4], unread: [] } }), ["Page 4 is a copy of an earlier page, so it was skipped.", "Pages 2 and 3 were empty and skipped."])
  assert.deepEqual(pageNotices({ mode: "draw", pages: { empty: [2] } }), [])
})

test("page height, zoom and marks", () => {
  assert.equal(usedHeight([{ tool: "pen", points: [{ y: 482 }] }, { tool: "pixel-eraser", points: [{ y: 1000 }] }], 1060), 0.5)
  assert.equal(usedHeight([], 1060), 0.3)
  assert.deepEqual(zoomAround({ left: 0, top: 100 }, { x: 50, y: 50 }, 1, 2), { left: 50, top: 250 })
  assert.deepEqual([formatMarks(2), formatMarks(1.5)], ["2", "1.5"])
})

test("photos are never saved with a favourite, and marks become whole", () => {
  const saved = forStorage({ ...result, images: [{ src: "data:" }], marks_awarded: 1.5 })
  assert.deepEqual(["images" in saved.result, saved.awarded, saved.possible], [false, 1, 2])
  assert.equal(forStorage({ marks_awarded: 2, marks_possible: 3 }).awarded, 2)
})

test("a tap picks the nearest line, and nothing when it is far away", () => {
  const lines = [{ id: "1.1", box: [0.1, 0.1, 0.5, 0.02] }, { id: "1.2", box: [0.1, 0.14, 0.5, 0.02] }]
  const size = { width: 800, height: 1000 }
  assert.equal(nearestLine(lines, { x: 100, y: 125 }, size), "1.1")
  assert.equal(nearestLine(lines, { x: 100, y: 135 }, size), "1.2")
  assert.equal(nearestLine(lines, { x: 100, y: 400 }, size), null)
})

test("a typed answer keeps the student's rows and empty lines", () => {
  const typed = {
    ...result, mode: "type", response_text: "One. Two.\n\nThree.",
    blocks: [{ id: "1.1", start: 0, end: 4, text: [] }, { id: "1.2", start: 5, end: 9, text: [] }, { id: "1.3", start: 11, end: 17, text: [] }],
  }
  assert.deepEqual(typedRows(typed).map((row) => [row.gap, row.lines.map((line) => [line.id, line.tone, line.number])]), [
    [false, [["1.1", "earned", null], ["1.2", "wrong", 1]]],
    [true, [["1.3", "plain", 2]]],
  ])
})
