import assert from "node:assert/strict"
import test from "node:test"

import { defaultStarts, groupEssays, paperState, readSource, splitGroups, splitName, withDrawings } from "../paperImport.js"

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
    { labels: ["a"], marks: 3, name: "(a)" }, { labels: ["b(i)", "b(ii)"], marks: 6, name: "(b)" }, { labels: ["c"], marks: 1, name: "(c)" },
  ])
  assert.deepEqual(splitGroups(parts, [true, false, false, false]).map((group) => group.name), ["(a)–(c)"])
  assert.equal(splitName(["b(ii)"]), "(b)(ii)")
})
