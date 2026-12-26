import assert from "node:assert/strict"
import test from "node:test"

import * as Sets from "../../components/automation/sets.js"

const concept = (id, subtopic = "Protection") => ({ id, name: `Concept ${id}`, subtopic })
const ask = { levels: ["exam_practice"], formats: ["mcq"], stimulus: "auto" }

test("ticked dot points form one set, written together with one count", () => {
  let state = Sets.toggleMany(Sets.EMPTY, [1, 2, 3, 4, 5, 6, 7].map((id) => concept(id)))
  assert.equal(state.sets.length, 1)
  assert.equal(Sets.setName(state.sets[0], 1), "Protection")
  assert.equal(Sets.total(state, 20), 4) // a suggestion, not one per dot point
  state = Sets.update(state, state.sets[0].id, { count: 6 })
  assert.deepEqual(Sets.targets(state, ask, 20), [{ concept_ids: [1, 2, 3, 4, 5, 6, 7], together: true, count: 6, ...ask }])
})

test("each on its own gives every dot point its own count", () => {
  let state = Sets.toggleConcept(Sets.toggleConcept(Sets.EMPTY, concept(1)), concept(2))
  state = Sets.update(state, state.sets[0].id, { together: false })
  state = Sets.updateItem(state, state.sets[0].id, 2, 3)
  assert.equal(Sets.total(state, 20), 5)
  assert.deepEqual(Sets.targets(state, ask, 20).map((t) => [t.concept_ids, t.count, t.together]), [[[1], 2, false], [[2], 3, false]])
})

test("a single dot point is just that dot point", () => {
  const state = Sets.toggleConcept(Sets.EMPTY, concept(9))
  assert.deepEqual(Sets.targets(state, ask, 20), [{ concept_ids: [9], together: false, count: 2, ...ask }])
})

test("another set collects new ticks, and a box unticks what it ticked", () => {
  let state = Sets.toggleMany(Sets.EMPTY, [concept(1), concept(2)])
  state = Sets.addSet(state)
  state = Sets.toggleMany(state, [concept(3, "Exchange rates"), concept(4, "Exchange rates")])
  assert.deepEqual([...Sets.selection(state)], [[1, 1], [2, 1], [3, 2], [4, 2]])
  assert.equal(Sets.setName(state.sets[1], 2), "Exchange rates")
  // Ticking a concept already in a set unticks it, wherever it is.
  state = Sets.toggleConcept(state, concept(1))
  assert.deepEqual(state.sets[0].items.map((item) => item.concept.id), [2])
  // Unticking a whole set's box removes the set, leaving at least one.
  state = Sets.toggleMany(state, [concept(3, "Exchange rates"), concept(4, "Exchange rates")])
  state = Sets.removeConcept(state, 2)
  assert.equal(state.sets.length, 1)
  assert.equal(Sets.total(state, 20), 0)
})
