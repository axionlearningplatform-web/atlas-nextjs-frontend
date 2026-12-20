"use client"

import { useEffect, useRef, useState } from "react"
import { Loader2 } from "lucide-react"

import { AnswerSection } from "@/components/WorkedSolution"
import { answerGaps, defaultWrite, questionFingerprint } from "@/lib/solutions"
import { writeAnswers } from "@/services/ai/answerWriter"
import { cn } from "@/lib/utils"

const CHOICES = [
  { value: "both", label: "Solution and criteria" },
  { value: "solution", label: "Solution only" },
  { value: "criteria", label: "Criteria only" },
]
const BUTTON = "flex min-h-10 items-center justify-center gap-2 rounded-lg border px-4 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
const PRIMARY = "border-[#ECE8DF] bg-[#ECE8DF] text-[#1B1A16] hover:border-[#F7F4EE] hover:bg-[#F7F4EE]"
const QUIET = "border-[#433F37] bg-transparent text-[#ADA898] hover:border-[#5A554B] hover:text-[#ECE8DF]"
const CHIP = "flex min-h-9 cursor-pointer items-center gap-2 rounded-full border border-[#2E2C26] px-3.5 text-[13px] text-[#ADA898] transition-colors hover:text-[#ECE8DF] has-checked:border-[#8D9AC4]/50 has-checked:bg-[#8D9AC4]/10 has-checked:text-[#ECE8DF] has-focus-visible:ring-2 has-focus-visible:ring-[#B4BDDD]/40 has-disabled:cursor-default has-disabled:opacity-60"

/**
 * Lets the AI write what the teacher does not have yet: the solution, the marking criteria or both, for
 * the parts they choose. Nothing in the question changes until the teacher has read the result and uses it.
 *
 * `problem`: what is still missing in the question itself. `onUse(result)` puts the answers into the
 * editor and returns a function that takes them out again.
 */
export function AnswerWriter({ question, problem, onUse }) {
  const mcq = question.question_type === "mcq"
  const labels = mcq ? [] : question.parts.map((part) => part.label)
  const [chosenWrite, setChosenWrite] = useState("")
  const [chosenParts, setChosenParts] = useState(null)
  const [running, setRunning] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [answer, setAnswer] = useState(null) // { result, fingerprint }
  const [undo, setUndo] = useState(null)
  const controller = useRef(null)
  useEffect(() => () => controller.current?.abort(), [])

  const result = answer?.result
  const gaps = answerGaps(question)
  const write = mcq ? "both" : chosenWrite || defaultWrite(gaps)
  const missing = gaps.filter((gap) => (write !== "criteria" && gap.solution) || (write !== "solution" && gap.criteria)).map((gap) => gap.label)
  // Criteria need a solution to follow, so parts without one are not ticked for the teacher.
  const solved = missing.filter((label) => !gaps.find((gap) => gap.label === label).solution)
  const suggested = write === "criteria" && solved.length ? solved : missing.length ? missing : labels
  const parts = (chosenParts || suggested).filter((label) => labels.includes(label))
  const unsolved = write === "criteria" ? gaps.filter((gap) => gap.solution && (!labels.length || parts.includes(gap.label))) : []
  const blocked = problem
    || (labels.length && !parts.length ? "Choose at least one part." : "")
    || (unsolved.length ? `Criteria are written for your solution. ${labels.length ? `Part ${unsolved.map((gap) => gap.label).join(", ")} has` : "There is"} none yet.` : "")
  const changed = Boolean(answer) && answer?.fingerprint !== questionFingerprint(question)

  async function start() {
    setError("")
    setAnswer(null)
    setUndo(null)
    setMessage("")
    setRunning(true)
    controller.current = new AbortController()
    const fingerprint = questionFingerprint(question)
    try {
      const written = await writeAnswers({ question, write, parts, onStatus: setMessage, signal: controller.current.signal })
      setAnswer({ result: written, fingerprint })
    } catch (failure) {
      if (failure?.name === "AbortError") return
      setError(failure.message)
    }
    setRunning(false)
  }

  function takeAnswer() {
    const takeOut = onUse(result)
    setAnswer(null)
    setChosenParts(null)
    setChosenWrite("")
    setUndo(() => takeOut)
  }

  const sections = result?.content.sections || []
  const replaces = sections.some((section) => {
    const gap = gaps.find((item) => item.label === section.label)
    return gap && ((result?.write !== "criteria" && !gap.solution) || (result?.write !== "solution" && gap.anyCriteria))
  })

  return (
    <section aria-label="Draft with AI" className="grid min-w-0 grid-cols-1 gap-4 rounded-xl border border-[#2E2C26] bg-[#1B1A16] p-4">
      <div>
        <h3 className="text-[14px] font-medium text-[#ECE8DF]">Draft with AI</h3>
        <p className="mt-1 text-[13px] leading-relaxed text-[#8C877A]">
          {mcq ? "Drafts the explanation of the correct answer." : "Criteria are drafted from your solution."} You review it before it goes in.
        </p>
      </div>

      {!mcq && (
        <fieldset className="flex flex-wrap gap-2" disabled={running}>
          <legend className="sr-only">What to write</legend>
          {CHOICES.map((choice) => (
            <label className={CHIP} key={choice.value}>
              <input checked={write === choice.value} className="accent-[#8D9AC4]" type="radio" onChange={() => { setChosenWrite(choice.value); setChosenParts(null) }} />
              {choice.label}
            </label>
          ))}
        </fieldset>
      )}
      {labels.length > 1 && (
        <fieldset className="flex flex-wrap items-center gap-2" disabled={running}>
          <legend className="sr-only">Parts to write for</legend>
          {labels.map((label, index) => (
            <label className={CHIP} key={index}>
              <input
                checked={parts.includes(label)}
                className="accent-[#8D9AC4]"
                type="checkbox"
                onChange={(event) => setChosenParts(event.target.checked ? [...parts, label] : parts.filter((item) => item !== label))}
              />
              Part {label || "?"}
            </label>
          ))}
        </fieldset>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button className={cn(BUTTON, PRIMARY)} disabled={running || Boolean(blocked)} type="button" onClick={start}>
          {running && <Loader2 className="size-4 animate-spin" />}
          {running ? "Drafting" : answer ? "Draft again" : "Draft"}
        </button>
        <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-[#8C877A]" role="status">
          {running
            ? `${message && message !== "Writing" ? `${message}. ` : ""}This usually takes about a minute. You can keep editing.`
            : blocked ? `First: ${blocked}` : undo ? "" : missing.length || answer ? "" : "Everything is already written. Writing again gives you another version to compare."}
        </p>
      </div>

      {error && <p className="text-[13px] leading-relaxed text-[#EDBDB5]" role="alert">{error}</p>}
      {undo && !running && (
        <p className="flex flex-wrap items-center gap-3 text-[13px] text-[#B5D0B0]/90" role="status">
          Added to the question. It is saved when you save the question.
          <button className="min-h-9 text-[#A7B1D4] underline-offset-4 hover:underline" type="button" onClick={() => { undo(); setUndo(null) }}>Undo</button>
        </p>
      )}

      {result && (
        <div className="grid min-w-0 grid-cols-1 gap-5 border-t border-[#2E2C26]/55 pt-4">
          {(result.issues.length > 0 || changed) && (
            <ul className="grid gap-1.5 rounded-lg border border-[#2E2C26] bg-[#24221E] px-4 py-3 text-[13px] leading-relaxed text-[#ADA898] [&>li]:relative [&>li]:pl-4 [&>li]:before:absolute [&>li]:before:left-0 [&>li]:before:top-[0.6em] [&>li]:before:size-1.5 [&>li]:before:rounded-full [&>li]:before:bg-[#FECA36] [&>li]:before:content-['']">
              {changed && <li>The question changed after this was written. Check that it still fits.</li>}
              {result.issues.map((issue, index) => (
                <li key={index}>{issue.part_id && issue.part_id !== "question" ? `Part ${issue.part_id}: ` : ""}{issue.message}</li>
              ))}
            </ul>
          )}
          {sections.map((section) => (
            <AnswerSection
              criteria={section.marking_criteria}
              editing
              hideMissing={result.write === "criteria"}
              key={section.label || "question"}
              text={section.sample_solution}
              title={section.label ? `Part ${section.label}` : ""}
              visuals={section.solution_visuals}
            />
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <button className={cn(BUTTON, PRIMARY)} type="button" onClick={takeAnswer}>{replaces ? "Replace what is there" : "Use this"}</button>
            <button className={cn(BUTTON, QUIET)} type="button" onClick={() => setAnswer(null)}>Discard</button>
          </div>
        </div>
      )}
    </section>
  )
}
