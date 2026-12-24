import assert from "node:assert/strict"
import test from "node:test"

import { defaultStarts, essayPieces, groupEssays, leadVisualIds, movePiece, paperState, partPlace, readSource, splitGroups, splitLabels, splitName, withDrawings } from "../paperImport.js"

test("the source names the paper and its year; HSC means the official paper", () => {
  assert.deepEqual(readSource("HSC 2025"), { name: "HSC", year: 2025, official: true, label: "HSC 2025", hint: "" })
  const school = readSource("  Abbotsleigh   2024 ")
  assert.equal(school.label, "Abbotsleigh 2024")
  assert.equal(school.official, false)
  assert.match(readSource("HCS 2025").hint, /Did you mean HSC/)
  assert.match(readSource("SHC 2025").hint, /Did you mean HSC/)
  assert.match(readSource("Knox").hint, /Add the year/)
})

test("HSC essays come first by year, then other sources by year", () => {
  const essay = (id, source_name, year, official, number) => ({ id, source_name, year, official, number })
  const groups = groupEssays([
    essay(1, "Knox", 2024, false, 25), essay(2, "HSC", 2023, true, 26), essay(3, "HSC", 2025, true, 28),
    essay(4, "HSC", 2025, true, 25), essay(5, "Abbotsleigh", 2025, false, 27),
  ])
  assert.deepEqual(groups.hsc.map((g) => [g.year, g.essays.map((e) => e.id)]), [[2025, [4, 3]], [2023, [2]]])
  assert.deepEqual(groups.other.map((g) => [g.year, g.essays.map((e) => e.id)]), [[2025, [5]], [2024, [1]]])
})

test("an essay is ready when it has text; other questions wait for their open points", () => {
  const base = { stem: { text: "Discuss.", visuals: [] }, parts: [], options: [], needs: [] }
  assert.equal(paperState({ ...base, route: "essay" }), "ready")
  assert.equal(paperState({ ...base, route: "moderation", needs: [{ id: "check:copyright", kind: "check", key: "copyright" }] }), "needs_decision")
  assert.equal(paperState({ ...base, route: "moderation", needs: [{ id: "check:copyright", kind: "check", key: "copyright" }] }, { acknowledged: ["check:copyright"] }), "ready")
  assert.equal(paperState({ ...base, route: "moderation", needs: [{ id: "blocked:text-a", kind: "blocked", key: "text-a" }] }), "blocked")
  assert.equal(paperState({ ...base, route: "essay" }, undefined, { essay: 1 }), "imported")
})

test("diagrams are drawn from their scenes when a question is sent", () => {
  const scene = { width: 100, height: 60, elements: [{ type: "line", from: [0, 0], to: [100, 60] }] }
  const question = { stem: { text: "", visuals: [{ id: "q5-d1", kind: "scene", scene }, { id: "q5-d2", kind: "image" }] }, parts: [], options: [] }
  const { svgs } = withDrawings(question, { acknowledged: ["x"] })
  assert.deepEqual(Object.keys(svgs), ["q5-d1"])
  assert.match(svgs["q5-d1"], /^<svg/)
})

test("a split starts a new question at each letter and names it as the server does", () => {
  const parts = [{ label: "a", marks: 3 }, { label: "b(i)", marks: 2 }, { label: "b(ii)", marks: 4 }, { label: "c", marks: 1 }]
  const starts = defaultStarts(parts)
  assert.deepEqual(starts, [true, true, false, true])
  assert.deepEqual(splitGroups(parts, starts), [
    { labels: ["a"], marks: 3, name: "(a)", parts: [] }, { labels: ["b(i)", "b(ii)"], marks: 6, name: "(b)", parts: ["(i)", "(ii)"] }, { labels: ["c"], marks: 1, name: "(c)", parts: [] },
  ])
  assert.deepEqual(splitGroups(parts, [true, false, false, false]).map((group) => group.name), ["(a)–(c)"])
  assert.equal(splitName(["b(ii)"]), "(b)(ii)")
  // Several letters are lettered again and keep their subparts, as the server does.
  assert.deepEqual(splitLabels(["b(i)", "b(ii)", "c"]), ["a(i)", "a(ii)", "b"])
})

test("(a)(i) and (a)(ii) sit under (a), whose diagram goes with its words", () => {
  const parts = [{ label: "a(i)", lead: "The diagram shows demand.", text: "What is the quantity?", visuals: [{ id: "q21-d1" }, { id: "q21-d2" }] }, { label: "a(ii)", text: "Calculate.", visuals: [] }, { label: "b", text: "Explain." }]
  assert.deepEqual(parts.map((_, index) => partPlace(parts, index)), [
    { letter: "a", sub: "(i)", first: true }, { letter: "a", sub: "(ii)", first: false }, { letter: "b", sub: "", first: true },
  ])
  assert.deepEqual([...leadVisualIds(parts[0])], ["q21-d1", "q21-d2"])
  assert.deepEqual([...leadVisualIds({ ...parts[0], text: "What is the quantity?\n\n[[diagram:q21-d2]]" })], ["q21-d1"])
  assert.deepEqual([...leadVisualIds(parts[1])], [])
})

test("an essay is edited piece by piece, in the order it is shown", () => {
  const paper = {
    stem: { text: "Discuss.\n\nAn extract.", visuals: [{ id: "q25-d1" }, { id: "q25-d2" }] },
    blocks: [{ type: "text", text: "Discuss." }, { type: "quote", text: "An extract." }, { type: "visual", id: "q25-d1" }],
  }
  assert.deepEqual(essayPieces(paper).map((piece) => piece.id || piece.type), ["text", "quote", "q25-d1", "q25-d2"])
  const typed = { stem: { text: "Analyse.", visuals: [] }, blocks: [{ type: "quote", text: "Data.", added: true }] }
  assert.deepEqual(essayPieces(typed), [{ type: "text", text: "Analyse." }, { type: "quote", text: "Data." }])
  assert.deepEqual(essayPieces({ stem: { text: "", visuals: [] }, blocks: [] }), [{ type: "text", text: "" }])
  assert.deepEqual(movePiece([1, 2, 3], 2, -1), [1, 3, 2])
  assert.deepEqual(movePiece([1, 2, 3], 0, -1), [1, 2, 3])
})
