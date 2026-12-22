"use client"

import { useState } from "react"
import { ChevronDown } from "lucide-react"

import { SvgSourcePreview } from "@/components/diagram/SvgSourcePreview"
import { MarkdownMath } from "@/components/MarkdownMath"
import { TikzInlinePreview } from "@/components/questionEditor/previewPanel"
import { criterionMarks, isBlankSolution, marksLabel, preferredSolutionText, solutionBlocks } from "@/lib/solutions"
import { uniqueSvgIds } from "@/lib/svgIds"
import { themedSvg, useDarkTheme } from "@/lib/theme"
import { cn } from "@/lib/utils"

/** `editing`: a diagram not saved yet is compiled for the preview. Students only ever get the saved, checked SVG. */
function Diagram({ visual, editing }) {
  const dark = useDarkTheme()
  if (editing && visual.svg && visual.kind === "svg" && !visual.scene) return <SvgSourcePreview alt={visual.alt_description} svg={visual.svg} />
  if (visual.svg) {
    return (
      <figure className="my-5 flex justify-center overflow-x-auto" aria-label={visual.alt_description || "Diagram"} role="img">
        <div
          className="flex w-full min-w-0 justify-center [&_svg]:block [&_svg]:h-auto [&_svg]:max-h-[360px] [&_svg]:max-w-full"
          dangerouslySetInnerHTML={{ __html: uniqueSvgIds(themedSvg(visual.svg, dark)) }}
        />
      </figure>
    )
  }
  if (editing && visual.code) return <TikzInlinePreview code={visual.code} server />
  return <p className="my-4 text-[13px] italic text-ax-muted">This diagram could not be shown.</p>
}

/** The diagram that belongs to one marking criterion. */
export function CriterionDiagram({ visual }) {
  return <Diagram visual={visual} />
}

const TEXT = "overflow-x-auto text-[15px] leading-[1.7] text-ax-text-b [&_.katex-display]:my-3 [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden [&_.katex-display]:py-1"

/** Text that is not needed for full marks (economics): an explanation of a diagram, or statistics to add. */
function Greyed({ tone, text, className }) {
  return (
    <aside className="my-3 border-l-2 border-ax-line-3 pl-4" aria-label={tone === "stats" ? "Possible stats to include" : "Extra, not needed for full marks"}>
      <p className="mb-1 text-[11.5px] font-medium tracking-[0.04em] text-ax-muted">{tone === "stats" ? "Possible stats to include" : "Extra · not needed for full marks"}</p>
      <MarkdownMath className={cn(TEXT, "text-[14px] text-ax-muted-3", className)}>{text}</MarkdownMath>
    </aside>
  )
}

/** A worked solution (or explanation) with each diagram at its place in the working. */
export function WorkedSolution({ text, visuals = [], editing = false, className }) {
  return solutionBlocks(text, visuals).map((block, index) => (
    block.visual
      ? <Diagram editing={editing} key={`${block.visual.id}-${index}`} visual={block.visual} />
      : block.tone
        ? <Greyed className={className} key={index} text={block.text} tone={block.tone} />
        : <MarkdownMath className={cn(TEXT, className)} key={index}>{block.text}</MarkdownMath>
  ))
}

/** Marking criteria with the value of each, as students see them. */
export function CriteriaList({ rows, editing = false }) {
  const shown = (rows || []).filter((row) => String(row.text || "").trim())
  return (
    <ol className="divide-y divide-ax-line">
      {shown.map((row, index) => (
        <li className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-start gap-3 py-3 first:pt-0 last:pb-0" key={index}>
          <span className="pt-0.5 font-mono text-[12.5px] text-ax-muted">{index + 1}</span>
          <div className="min-w-0">
            <MarkdownMath className="text-[14px] leading-relaxed text-ax-text-b">{row.text}</MarkdownMath>
            {row.accept && (
              <div className="mt-1">
                <MarkdownMath className="text-[13px] leading-relaxed text-ax-muted">{`Also accept: ${row.accept}`}</MarkdownMath>
              </div>
            )}
            {row.visual && <Diagram editing={editing} visual={row.visual} />}
          </div>
          <span className="whitespace-nowrap pt-0.5 font-mono text-[12.5px] text-ax-peri-soft">{marksLabel(criterionMarks(row))}</span>
        </li>
      ))}
    </ol>
  )
}

/** One answer: the solution, then its criteria. */
export function AnswerSection({ title, text, visuals, criteria, editing = false, hideMissing = false }) {
  const written = (criteria || []).some((row) => String(row.text || "").trim())
  return (
    <section className="grid gap-4">
      {title && <h3 className="text-[15.5px] text-ax-text font-semibold">{title}</h3>}
      {isBlankSolution(text) && !visuals?.length
        ? !hideMissing && <p className="text-[13px] italic text-ax-muted">Nothing written yet.</p>
        : <div><WorkedSolution editing={editing} text={text} visuals={visuals} /></div>}
      {written && (
        <div className="border-t border-ax-line pt-4">
          <p className="mb-3 text-[13px] text-ax-muted">How it is marked</p>
          <CriteriaList editing={editing} rows={criteria} />
        </div>
      )}
    </section>
  )
}

/** Editors and moderators: what students see after answering. Only drawn while it is open. */
export function AnswerPreview({ getQuestion }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="min-w-0 rounded-2xl border border-ax-line bg-ax-surface">
      <button aria-expanded={open} className="flex min-h-12 w-full items-center justify-between gap-3 px-5 text-left text-[14px] font-medium text-ax-text" type="button" onClick={() => setOpen(!open)}>
        Preview the answers as students see them
        <ChevronDown className={cn("size-4 shrink-0 text-ax-muted transition-transform", open && "rotate-180")} />
      </button>
      {open && <PreviewedAnswers question={getQuestion()} />}
    </div>
  )
}

function PreviewedAnswers({ question }) {
  if (!question) return null
  const mcq = question.question_type === "mcq"
  const sources = mcq || !question.parts?.length ? [question] : question.parts
  return (
    <div className="grid gap-8 border-t border-ax-line/55 p-5">
      {sources.map((source, index) => (
        <AnswerSection
          criteria={mcq ? [] : source.marking_criteria}
          editing
          key={source.label || index}
          text={mcq ? source.explanation : preferredSolutionText(source)}
          title={mcq ? `Correct answer: ${source.correct_option || "not chosen"}` : sources === question.parts ? `Part ${source.label}` : ""}
          visuals={source.solution_visuals}
        />
      ))}
    </div>
  )
}
