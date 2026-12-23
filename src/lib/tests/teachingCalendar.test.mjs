import assert from "node:assert/strict"
import test from "node:test"

import { TRAY, buildLayout, diffLayouts, groupConcepts, moveTo } from "../teachingCalendar.js"

const concept = (id, topic, sub, slot = null) => ({
  id,
  name: `Concept ${id}`,
  topic: topic && { id: topic, name: `Topic ${topic}` },
  subtopic: sub && { id: sub, name: `Subtopic ${sub}` },
  slot,
})
const data = {
  terms: 3,
  exam_week: 8,
  concepts: [
    concept(1, 10, 100),
    concept(2, 10, 100, { term: 1, week: 2, position: 0 }),
    concept(3, 10, 101),
    concept(4, 11, 110),
    concept(5, null, null),
  ],
}
const byId = new Map(data.concepts.map((c) => [c.id, c]))

test("concepts are grouped by topic then subtopic, with what is left to place", () => {
  const groups = groupConcepts(data.concepts, new Set(buildLayout(data)[TRAY]))
  assert.deepEqual(groups.map((g) => [g.count, g.toPlace]), [[3, [1, 3]], [1, [4]], [1, [5]]])
  assert.deepEqual(groups[0].subs.map((s) => [s.concepts.length, s.toPlace]), [[2, [1]], [1, [3]]])
})

test("rows never share an id with each other, a concept or a week", () => {
  const layout = buildLayout(data)
  const keys = groupConcepts(data.concepts, new Set(layout[TRAY])).flatMap((g) => [g.key, ...g.subs.map((s) => s.key)])
  assert.equal(new Set(keys).size, keys.length)
  assert.ok(keys.every((key) => !(key in layout)))
})

test("dropping a topic adds what is left of it to the end of one week, in one save", () => {
  const before = buildLayout(data)
  const [topic] = groupConcepts(data.concepts, new Set(before[TRAY]))
  const after = moveTo(before, topic.toPlace, "t1w2", byId)
  assert.deepEqual(after.t1w2, [2, 1, 3])
  assert.deepEqual(after[TRAY], [4, 5])
  assert.deepEqual(diffLayouts(before, after), { cells: [{ term: 1, week: 2, tag_ids: [2, 1, 3] }], unplaced: [] })
  // Undo sends the same concepts back and leaves the one that was already there.
  assert.deepEqual(diffLayouts(after, before), { cells: [{ term: 1, week: 2, tag_ids: [2] }], unplaced: [1, 3] })
})

test("dropping a topic back in the tray saves nothing", () => {
  const layout = buildLayout(data)
  assert.equal(diffLayouts(layout, layout), null)
})

test("a week keeps a topic and its subtopics together, whatever order they were placed in", () => {
  let layout = buildLayout(data) // concept 2 (topic 10, subtopic 100) is already in this week
  for (const id of [4, 3, 1]) layout = moveTo(layout, [id], "t1w2", byId)
  assert.deepEqual(layout.t1w2, [2, 1, 3, 4])
  const groups = groupConcepts(layout.t1w2.map((id) => byId.get(id)), new Set(layout.t1w2))
  assert.deepEqual(groups.map((g) => g.subs.map((s) => s.toPlace)), [[[2, 1], [3]], [[4]]])
})

test("weeks saved in a mixed order load nested, and loading saves nothing", () => {
  const slot = (position) => ({ term: 1, week: 1, position })
  const mixed = { ...data, concepts: [concept(1, 10, 100, slot(0)), concept(4, 11, 110, slot(1)), concept(2, 10, 100, slot(2))] }
  assert.deepEqual(buildLayout(mixed).t1w1, [1, 2, 4])
  assert.equal(diffLayouts(buildLayout(mixed), buildLayout(mixed)), null)
})
