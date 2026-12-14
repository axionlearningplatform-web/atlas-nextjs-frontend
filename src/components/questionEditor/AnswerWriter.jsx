"use client"

import { useEffect, useRef, useState } from "react"
import { Loader2, Sparkles } from "lucide-react"

import { AnswerSection } from "@/components/WorkedSolution"
import { answerGaps, defaultWrite, questionFingerprint } from "@/lib/solutions"
import { writeAnswers } from "@/services/ai/answerWriter"
import { cn } from "@/lib/utils"

const CHOICES = [
  { value: "both", label: "Solution and criteria" },
  { value: "solution", label: "Solution only" },
  { value: "criteria", label: "Criteria only" },
]
const BUTTON = "flex min-h-10 items-center justify-center gap-2 rounded-[6px] border px-4 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45"
const PRIMARY = "border-[#7c573a]/60 bg-[#1e1511] text-[#dba476] hover:border-[#c8864a]/70 hover:bg-[#261a12] hover:text-[#f0c99e]"
const QUIET = "border-[#3b2a22]/55 bg-transparent text-[#9a8880] hover:border-[#5a3d2e]/70 hover:text-[#dba476]"
const CHIP = "flex min-h-9 cursor-pointer items-center gap-2 rounded-[6px] border border-[#3b2a22]/55 px-3 text-[13px] text-[#9a8880] transition-colors hover:text-[#dba476] has-checked:border-[#7c573a]/60 has-checked:bg-[#2a1f1a] has-checked:text-[#e8d5c4] has-focus-visible:ring-2 has-focus-visible:ring-[#ffb595]/40 has-disabled:cursor-default has-disabled:opacity-60"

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
    <section aria-label="Write answers with AI" className="grid min-w-0 grid-cols-1 gap-4 rounded-[8px] border border-[#3b2a22]/55 bg-[#181410] p-4">
      <div>
        <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[#c4b5a8]"><Sparkles className="size-4 text-[#dba476]" /> Write answers with AI</h3>
        <p className="mt-1 text-[12px] leading-relaxed text-[#8c8178]">
          {mcq ? "Writes the explanation of the correct answer." : "For whatever you do not have yet. Criteria only follows the solution you wrote."} You read it before it goes in.
        </p>
      </div>

      {!mcq && (
        <fieldset className="flex flex-wrap gap-2" disabled={running}>
          <legend className="sr-only">What to write</legend>
          {CHOICES.map((choice) => (
            <label className={CHIP} key={choice.value}>
              <input checked={write === choice.value} className="accent-[#c8864a]" type="radio" onChange={() => { setChosenWrite(choice.value); setChosenParts(null) }} />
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
                className="accent-[#c8864a]"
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
          {running ? "Writing" : answer ? "Write again" : "Write"}
        </button>
        <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-[#8c8178]" role="status">
          {running
            ? `${message && message !== "Writing" ? `${message}. ` : ""}This usually takes about a minute. You can keep editing.`
            : blocked ? `First: ${blocked}` : undo ? "" : missing.length || answer ? "" : "Everything is already written. Writing again gives you another version to compare."}
        </p>
      </div>

      {error && <p className="text-[13px] leading-relaxed text-red-200" role="alert">{error}</p>}
      {undo && !running && (
        <p className="flex flex-wrap items-center gap-3 text-[13px] text-emerald-200/90" role="status">
          Added to the question. It is saved when you save the question.
          <button className="min-h-9 text-[#dba476] underline-offset-4 hover:underline" type="button" onClick={() => { undo(); setUndo(null) }}>Undo</button>
        </p>
      )}

      {result && (
        <div className="grid min-w-0 grid-cols-1 gap-5 border-t border-[#3b2a22]/55 pt-4">
          {(result.issues.length > 0 || changed) && (
            <ul className="grid gap-1 rounded-[6px] border border-amber-400/25 bg-amber-400/[0.06] px-4 py-3 text-[13px] leading-relaxed text-amber-100">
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
