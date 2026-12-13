// What a marking run cost, ready to show. The figures come from the server; nothing here asks a model.

const STEPS = { read: "Reading the pages", reread: "Reading missed lines", judge: "Marking", second: "Second look" }

/** Nine decimals: the cheapest single token (US$0.003 per million) is still shown exactly. */
export const formatCost = (value) => `$${Number(value || 0).toFixed(9)}`

/** A price per million tokens: two decimals, or more when the price has them. */
export const formatRate = (value) => value.toFixed(Math.max(2, (String(value).split(".")[1] || "").length))

const seconds = (ms) => (ms / 1000).toFixed(1)

export function costRows(cost) {
  const rates = new Map()
  const rows = cost.calls.map((call) => {
    const model = call.model.split("/").pop().replace(/^\w+:/, "")
    const { input, cached, output } = call.parts
    if (input.rate !== null) rates.set(model, { model, input: input.rate, cached: cached.rate, output: output.rate })
    return {
      step: STEPS[call.stage] || call.stage, model, seconds: seconds(call.ms), thinking: call.thinking || 0, parts: call.parts, cost: call.cost,
      share: cost.total > 0 ? Math.round((call.cost / cost.total) * 100) : 0,
    }
  })
  return { rows, rates: [...rates.values()], seconds: seconds(cost.calls.reduce((sum, call) => sum + call.ms, 0)), perDollar: cost.total > 0 ? Math.round(1 / cost.total) : null }
}
