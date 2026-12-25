import { plural } from "@/lib/bookletImport"

const count = (value) => Number(value || 0).toLocaleString("en-AU")
const money = (value) => `US$${Number(value || 0).toFixed(value >= 1 ? 2 : 4)}`

/** What the AI has used for this import: every call, also repairs and retries, and diagrams redrawn with AI. */
export function AiUsage({ usage }) {
  if (!usage) return null
  const redraws = usage.diagram_redraws || 0
  const answerCalls = usage.calls - (usage.diagram_calls || 0)
  const numbers = [
    ["Total tokens", count(usage.total_tokens)],
    ["Input", count(usage.input_tokens)],
    ["Input read from cache", count(usage.cached_tokens)],
    ["Output", count(usage.output_tokens)],
    ["Cost", money(usage.cost)],
    ...(redraws || usage.check_cost ? [["Answers and marking criteria", money(usage.answer_cost)]] : []),
    ...(redraws ? [["Diagrams redrawn", money(usage.diagram_cost)]] : []),
    // An advanced scrape: checking every page and redrawing its diagrams.
    ...(usage.check_cost ? [["Advanced scrape checks", money(usage.check_cost)]] : []),
    ...(usage.questions ? [["Average answer per question", money((usage.answer_cost ?? usage.cost) / usage.questions)]] : []),
  ]
  return (
    <section aria-labelledby="ai-usage" className="border-t border-ax-line/55 pt-6">
      <h2 className="text-[16px] font-semibold text-ax-text-c" id="ai-usage">AI use for this import</h2>
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-4">
        {numbers.map(([label, value]) => (
          <div key={label}>
            <dd className="text-[18px] font-medium tabular-nums text-ax-text-hi">{value}</dd>
            <dt className="mt-1 text-[12px] text-ax-muted">{label}</dt>
          </div>
        ))}
      </dl>
      <p className="mt-4 max-w-[70ch] text-[13px] text-ax-muted">
        {usage.calls
          ? `${usage.questions ? `${plural(usage.questions, "question")} answered with ${plural(answerCalls, "request")} to ${usage.model}, including repairs and retries.` : ""}${redraws ? ` ${plural(redraws, "diagram step")} with AI (reconstructing, checking and improving).` : ""}${usage.check_calls ? ` ${plural(usage.check_calls, "request")} for the advanced scrape.` : ""}`
          : "No tokens used yet."}
        {usage.unmetered_calls > 0 && ` ${plural(usage.unmetered_calls, "request")} came back without complete usage numbers, so the real totals are higher.`}
      </p>
    </section>
  )
}
