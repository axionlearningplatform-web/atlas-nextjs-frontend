import assert from "node:assert/strict"
import test from "node:test"

import { formatCost, newCounts, removeNode, renameNode, totalCounts } from "../tagImport.js"

const tree = () => [
  {
    name: "Linear Relationships", slug: "linear-relationships", exists: true, id: 1,
    subtopics: [
      { name: "Graphing straight lines", slug: "g", exists: true, id: 2, concepts: [
        { name: "Sketch $y = mx + c$", slug: "s", exists: true, id: 3 },
        { name: "Find intercepts", slug: "f", exists: false, id: null },
      ] },
    ],
  },
  { name: "Quadratics", slug: "quadratics", exists: false, id: null, subtopics: [{ name: "Solving", slug: "solving", exists: false, concepts: [] }] },
]

test("counts what is new and what is there in all", () => {
  assert.deepEqual(newCounts(tree()), { 1: 1, 2: 1, 3: 1 })
  assert.deepEqual(totalCounts(tree()), { 1: 2, 2: 2, 3: 2 })
})

test("leaving a tag out drops everything under it", () => {
  assert.deepEqual(totalCounts(removeNode(tree(), [0, 0])), { 1: 2, 2: 1, 3: 0 })
  assert.equal(removeNode(tree(), [0, 0, 1])[0].subtopics[0].concepts.length, 1)
  assert.equal(removeNode(tree(), [1]).length, 1)
})

test("renaming makes the tag and everything under it new", () => {
  const renamed = renameNode(tree(), [0, 0], "Straight-line graphs")
  const sub = renamed[0].subtopics[0]
  assert.equal(sub.name, "Straight-line graphs")
  assert.equal(sub.exists, false)
  assert.equal(sub.concepts.every((c) => !c.exists), true)
  assert.equal(renamed[0].exists, true)
  assert.equal(renameNode(tree(), [0], "  ")[0].name, "Linear Relationships")
  assert.equal(tree()[0].subtopics[0].exists, true)
})

test("costs read plainly", () => {
  assert.equal(formatCost(0), "$0.00")
  assert.equal(formatCost(0.0004), "$0.0004")
  assert.equal(formatCost(0.00093165), "$0.00093")
  assert.equal(formatCost(0.123), "$0.12")
})
