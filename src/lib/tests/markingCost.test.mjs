import assert from "node:assert/strict"
import test from "node:test"

import { costRows, formatCost, formatRate } from "../markingCost.js"
import { forStorage } from "../markedAnswer.js"

const part = (tokens, rate) => ({ tokens, rate, cost: (tokens * rate) / 1e6 })
const cost = {
  total: 0.001, reused: false,
  calls: [
    { stage: "read", model: "deepinfra:Qwen/Qwen4-35B-A3B", ms: 2100, thinking: 0, cost: 0.0004, parts: { input: part(4000, 0.06), cached: part(0, 0.003), output: part(444, 0.36) } },
    { stage: "judge", model: "openai:gpt-6-luna", ms: 4000, thinking: 200, cost: 0.0006, parts: { input: part(3000, 0.1), cached: part(0, 0.01), output: part(600, 0.5) } },
  ],
}

test("a marking run is laid out call by call", () => {
  const { rows, rates, seconds, perDollar } = costRows(cost)
  assert.deepEqual(rows.map((r) => [r.step, r.model, r.share, r.seconds]), [["Reading the pages", "Qwen4-35B-A3B", 40, "2.1"], ["Marking", "gpt-6-luna", 60, "4.0"]])
  assert.deepEqual([rates.length, seconds, perDollar], [2, "6.1", 1000])
  assert.deepEqual(costRows({ total: 0, calls: [] }), { rows: [], rates: [], seconds: "0.0", perDollar: null })
})

test("the smallest cost is not rounded away", () => {
  assert.equal(formatCost(0.000000003), "$0.000000003")
  assert.equal(formatCost(0.00063555), "$0.000635550")
  assert.deepEqual([0.1, 0.003, 1].map(formatRate), ["0.10", "0.003", "1.00"])
})

test("costs are not kept with a saved answer", () => {
  assert.equal("cost" in forStorage({ schema: 2, marks_awarded: 1, marks_possible: 2, cost }).result, false)
})
