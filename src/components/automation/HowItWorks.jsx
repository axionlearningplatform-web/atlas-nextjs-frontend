"use client"

import { CheckCheck, Lightbulb, PenLine, ShieldCheck, Sigma } from "lucide-react"

import { duration, money } from "./shared"

const STEPS = [
  { icon: Lightbulb, title: "Plan", text: "Ideas for each set, planned together so no two are alike and none repeats the bank. A set's questions can combine its dot points." },
  { icon: PenLine, title: "Write", text: "The full question: wording, marks, options and key, data or a diagram." },
  { icon: Sigma, title: "Answer", text: "Worked answers and marking criteria. Multiple choice is solved again without the key." },
  { icon: ShieldCheck, title: "Check", text: "An AI from another company checks the economics, wording, marks and originality as an HSC marker would. One rewrite at most, then anything still wrong is dropped." },
  { icon: CheckCheck, title: "Moderation", text: "Levelled by the course standard, tagged to its concept and labelled ACE ECO." },
]

/** The pipeline every question goes through, so the teacher knows what happens after "Create". */
export function HowItWorks({ estimate }) {
  return (
    <section aria-label="How it works" className="rounded-2xl border border-ax-line bg-ax-surface px-5 py-5">
      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 lg:gap-0">
        {STEPS.map((step, index) => (
          <li key={step.title} className="relative flex gap-3 lg:flex-col lg:gap-2 lg:px-4 lg:first:pl-1">
            {index > 0 && <span aria-hidden className="absolute left-0 top-4 hidden h-px w-3 -translate-x-1/2 bg-ax-line lg:block" />}
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-ax-line bg-ax-raised text-ax-peri">
              <step.icon className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-ax-text">
                <span className="mr-1.5 font-mono text-[11.5px] text-ax-muted">{index + 1}</span>
                {step.title}
              </p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-ax-muted">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      {estimate && (
        <p className="mt-4 border-t border-ax-line/60 pt-3 text-[12.5px] text-ax-muted">
          About <span className="tabular-nums text-ax-text-2">{money(estimate.per_question)}</span> and {duration(estimate.seconds_per_question)} for each question that reaches moderation
          {estimate.measured ? ", measured on this course's questions so far" : ""}. {estimate.workers} are written at a time. Questions that fail a check are dropped, never sent.
        </p>
      )}
    </section>
  )
}
