import { costRows, formatCost, formatRate } from "@/lib/markingCost"

const HEAD = "px-3 py-2 text-[12px] font-medium text-[#8f8378]"

function Part({ part }) {
  return (
    <td className="px-3 py-2.5 text-right align-top">
      <span className="block text-[#ddd3c9]">{part.cost === null ? "-" : formatCost(part.cost)}</span>
      <span className="block text-[12px] text-[#8f8378]">{part.tokens.toLocaleString("en-AU")} tokens</span>
    </td>
  )
}

/** What one marking run cost, call by call. The server sends this to staff only. */
export function MarkingCost({ cost }) {
  if (!cost) return null
  const { rows, rates, seconds, perDollar } = costRows(cost)
  return (
    <section aria-label="Marking cost" className="mt-4 rounded-[8px] border border-white/[0.07] bg-[#171410]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3">
        <h2 className="text-[14px] font-medium text-[#cfc4b9]">Marking cost <span className="ml-1 text-[13px] font-normal text-[#8f8378]">Staff only</span></h2>
        <p className="text-[18px] font-semibold tabular-nums text-[#eee9e4]">{formatCost(cost.reused ? 0 : cost.total)} <span className="text-[13px] font-normal text-[#8f8378]">USD</span></p>
      </div>
      {cost.reused && <p className="px-4 pb-3 text-[13px] text-[#b9a58f]">This exact answer was marked before, so nothing was paid this time. The first marking cost is below.</p>}
      {rows.length === 0 ? <p className="px-4 pb-3 text-[13px] text-[#8f8378]">No model was used.</p> : (
        <>
          <div className="overflow-x-auto border-t border-white/[0.06]">
            <table className="w-full min-w-[640px] text-[13px] tabular-nums">
              <thead>
                <tr className="border-b border-white/[0.06]">
                  <th className={`${HEAD} pl-4 text-left`} scope="col">Step</th>
                  <th className={`${HEAD} text-right`} scope="col">New input</th>
                  <th className={`${HEAD} text-right`} scope="col">Cached input</th>
                  <th className={`${HEAD} text-right`} scope="col">Output</th>
                  <th className={`${HEAD} pr-4 text-right`} scope="col">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {rows.map((row, index) => (
                  <tr key={index}>
                    <th className="py-2.5 pl-4 pr-3 text-left align-top font-normal" scope="row">
                      <span className="block text-[#ddd3c9]">{row.step}</span>
                      <span className="block whitespace-nowrap text-[12px] text-[#8f8378]">{row.model}, {row.seconds} s</span>
                    </th>
                    <Part part={row.parts.input} />
                    <Part part={row.parts.cached} />
                    <Part part={row.parts.output} />
                    <td className="py-2.5 pl-3 pr-4 text-right align-top">
                      <span className="block font-medium text-[#eee9e4]">{formatCost(row.cost)}</span>
                      <span className="block text-[12px] text-[#8f8378]">{row.share}%</span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-white/[0.1]">
                  <th className="py-2.5 pl-4 text-left font-medium text-[#cfc4b9]" colSpan={4} scope="row">Total, {seconds} s of model time</th>
                  <td className="py-2.5 pl-3 pr-4 text-right font-semibold text-[#dba476]">{formatCost(cost.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="grid gap-0.5 border-t border-white/[0.06] px-4 py-3 text-[12px] leading-relaxed text-[#8f8378]">
            {perDollar && <p>At this cost, US$1 marks about {perDollar.toLocaleString("en-AU")} answers.</p>}
            {rates.map((rate) => <p key={rate.model}>{rate.model} per 1M tokens: ${formatRate(rate.input)} new input, ${formatRate(rate.cached)} cached input, ${formatRate(rate.output)} output.</p>)}
            {rows.some((row) => row.thinking > 0) && <p>Output includes {rows.reduce((sum, row) => sum + row.thinking, 0).toLocaleString("en-AU")} tokens of model thinking.</p>}
          </div>
        </>
      )}
    </section>
  )
}
