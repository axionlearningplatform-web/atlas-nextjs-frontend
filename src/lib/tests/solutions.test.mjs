import assert from "node:assert/strict"
import test from "node:test"

import { answerState } from "../bookletImport.js"
import {
  answerGaps, answersMissing, criteriaPayload, criteriaStatus, defaultWrite, diagramsFor, editorAnswer, isBlankSolution, placeDiagram, questionFingerprint, relabelOptions, removeDiagram, solutionBlocks, syncCriteria,
} from "../solutions.js"

const visual = (id) => ({ id, code: "\\draw (0,0);", svg: "<svg/>" })
const row = (text, marks = 1) => ({ text, marks })

test("diagrams appear where the text places them, and unplaced ones are not lost", () => {
  const blocks = solutionBlocks("One\n\n[[diagram:d1]]\n\nTwo", [visual("d1"), visual("d2")])
  assert.deepEqual(blocks.map((block) => block.text || block.visual.id), ["One", "d1", "Two", "d2"])
  assert.deepEqual(diagramsFor("[[diagram:d1]]", [visual("d1"), visual("d2")], false).map((v) => v.id), ["d1"])
})

test("economics extras and stats are their own greyed blocks", () => {
  const text = "Inflation is a rise.\n\n[[diagram:d1]]\n[[extra]]\nThe vertical axis is the price level.\n[[/extra]]\n\nSo AD falls.\n\n[[stats]]\n- CPI was 3% (ABS).\n[[/stats]]"
  const blocks = solutionBlocks(text, [visual("d1")])
  assert.deepEqual(blocks.map((block) => block.visual ? block.visual.id : [block.tone, block.text]), [
    ["", "Inflation is a rise."], "d1", ["extra", "The vertical axis is the price level."], ["", "So AD falls."], ["stats", "- CPI was 3% (ABS)."],
  ])
  assert.ok(isBlankSolution("[[stats]]\n[[/stats]]"))
})

test("placing and removing a diagram leaves the working alone", () => {
  const text = placeDiagram("$x=1$", "d1")
  assert.equal(text, "$x=1$\n\n[[diagram:d1]]\n")
  assert.equal(removeDiagram(text, "d1").trim(), "$x=1$")
})

test("the placeholder word of early imports is not a solution", () => {
  assert.ok(isBlankSolution(" Solution "))
  assert.ok(isBlankSolution("[[diagram:a]]"))
  assert.ok(!isBlankSolution("The solution is 3."))
  assert.deepEqual(solutionBlocks("solution", []), [])
})

test("criteria rows follow the allocation but never lose what was written", () => {
  assert.equal(syncCriteria(3).length, 3)
  assert.deepEqual(syncCriteria(1, [row("a"), row("b"), row("")]).map((r) => r.text), ["a", "b"])
  assert.deepEqual(syncCriteria(2, [row("a", 0.5), row("b", 0.5)]).map((r) => r.marks), [0.5, 0.5, 1])
  assert.deepEqual(criteriaPayload(syncCriteria(2)), [])
})

test("criteria must add up and be worded", () => {
  assert.equal(criteriaStatus(1, [row("a", 0.5), row("b", 0.5)]).problem, "")
  assert.match(criteriaStatus(3, [row("a")]).problem, /add up to 1 mark, but 3 marks are/)
  assert.match(criteriaStatus(2, [row("a"), row("")]).problem, /1 of 2 still needs/)
  assert.match(criteriaStatus(2, [row("a", 2)]).problem, /Split/)
})

test("what is missing before moderation", () => {
  const part = { label: "a", marks: 1, sample_solution: "x", marking_criteria: [row("Obtains x.")] }
  assert.equal(answersMissing({ question_type: "saq", marks: 1, parts: [part] }), "")
  assert.match(answersMissing({ question_type: "saq", marks: 2, parts: [part] }), /parts add up/)
  assert.match(answersMissing({ question_type: "saq", marks: 1, parts: [{ ...part, marking_criteria: [] }] }), /Part a: write marking criteria/)
  assert.match(answersMissing({ question_type: "saq", marks: 1, sample_solution: "[[diagram:gone]] x", marking_criteria: [row("a")] }), /does not exist/)
  const mcq = { question_type: "mcq", mcq_options: [{ letter: "A", text: "1" }, { letter: "B", text: "2" }], correct_option: "B", explanation: "Because." }
  assert.equal(answersMissing(mcq), "")
  assert.equal(answersMissing({ ...mcq, correct_option: "C" }), "Choose the correct answer.")
  assert.match(answersMissing({ ...mcq, explanation: "" }), /explanation/)
})

test("shuffled options are named as the student sees them", () => {
  const options = [{ answer_letter: "B", display_letter: "A" }, { answer_letter: "A", display_letter: "B" }, { answer_letter: "C", display_letter: "C" }]
  assert.equal(relabelOptions("Option A is right. Options B and C fail. A triangle.", options), "Option B is right. Options A and C fail. A triangle.")
  assert.equal(relabelOptions("Option A", [{ letter: "A" }]), "Option A")
})

test("answer states", () => {
  assert.equal(answerState({}, undefined), "missing")
  for (const status of ["queued", "generating", "validating"]) assert.equal(answerState({}, { status }), "running")
  assert.equal(answerState({ correct_option: "A" }, { status: "ready", correct_option: "B" }), "mismatch")
  assert.equal(answerState({}, { status: "ready", correct_option: "B" }), "ready")
})

test("the AI is offered for the half that is missing", () => {
  const written = { sample_solution: "Working.", marks: 1, marking_criteria: [row("Obtains 1.")] }
  const ask = (...parts) => defaultWrite(answerGaps({ question_type: "saq", parts }))
  assert.equal(ask({ ...written, marking_criteria: [] }, written), "criteria")
  assert.equal(ask({ ...written, sample_solution: "" }), "solution")
  assert.equal(ask({ ...written, sample_solution: "" }, { ...written, marking_criteria: [] }), "both")
  assert.equal(ask(written), "both")
  assert.deepEqual(answerGaps({ question_type: "mcq", explanation: "" }).map((gap) => [gap.solution, gap.criteria]), [[true, false]])
})

test("a written answer gets its own diagram ids and keeps those of other pathways", () => {
  let count = 0
  const answer = editorAnswer(
    { sample_solution: "See\n\n[[diagram:s1]]", solution_visuals: [visual("s1")], marking_criteria: [{ text: "Draws it.", marks: 1, visual: visual("c1") }] },
    {
      marks: 2,
      solutions: [{ is_preferred: true, sample_solution: "[[diagram:old]]" }, { is_preferred: false, sample_solution: "[[diagram:s1]]" }],
      solution_visuals: [visual("old"), visual("s1")],
    },
    () => `n${(count += 1)}`
  )
  assert.equal(answer.text, "See\n\n[[diagram:n1]]")
  assert.deepEqual(answer.visuals.map((v) => v.id), ["n1", "s1"])
  assert.equal(answer.criteria[0].visual.id, "n2")
  // The allocation went up meanwhile: the new mark waits for its wording.
  assert.equal(answer.criteria.length, 2)
})

test("only changes to the question itself make a written answer outdated", () => {
  const question = { question_type: "saq", question_text: "Q", marks: 1, parts: [], sample_solution: "" }
  assert.equal(questionFingerprint(question), questionFingerprint({ ...question, sample_solution: "New", import_source: "HSC" }))
  assert.notEqual(questionFingerprint(question), questionFingerprint({ ...question, marks: 2 }))
})
