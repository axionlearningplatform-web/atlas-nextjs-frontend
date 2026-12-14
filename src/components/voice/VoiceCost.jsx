import { formatCost } from "@/lib/markingCost"

const STEPS = { voice_listen: "Listening", voice_tutor: "Thinking", voice_tutor_backup: "Thinking (backup model)", voice_speak: "Speaking" }
const ORDER = Object.keys(STEPS)

function amount(part) {
  const cached = part.unit === "tokens" && part.cached ? ` (${part.cached.toLocaleString("en-AU")} cached)` : ""
  return `${part.amount.toLocaleString("en-AU")} ${part.unit}${cached}`
}

// Speech made ahead that was never played (they carried on talking, or the reply changed).
function unheard(part) {
  if (part.heard === undefined || part.heard === null || !part.amount) return null
  const bytes = part.amount - part.heard
  if (bytes <= 0) return "All of it was played"
  const cost = part.cost === null ? "" : `, ${formatCost((part.cost * bytes) / part.amount)}`
  return `${bytes.toLocaleString("en-AU")} bytes never played (${Math.round((bytes / part.amount) * 100)}%${cost})`
}

// How quick the replies were, and whether voicing them early paid off (the checkbox in VoiceTutor).
function Speed({ run }) {
  if (!run) return null
  const times = run.latencies.map((ms) => `${(ms / 1000).toFixed(1)} s`)
  const average = run.latencies.reduce((sum, ms) => sum + ms, 0) / (run.latencies.length || 1)
  return (
    <div className="border-t border-white/[0.06] px-4 py-2.5 text-[12px] text-[#8f8378]">
      <p className="text-[13px] text-[#ddd3c9]">{run.early_voice ? "Voice started early" : "Voice started once certain"}</p>
      {times.length > 0 && <p>Wait before each reply: {times.join(", ")} (average {(average / 1000).toFixed(1)} s)</p>}
      {run.early_voice && <p>Early guesses: {run.guesses} made, {run.guesses_played} played</p>}
    </div>
  )
}

/** What one finished voice conversation cost. The server sends this to staff only. */
export function VoiceCost({ cost }) {
  if (!cost?.parts?.length) return null
  const parts = [...cost.parts].sort((a, b) => ORDER.indexOf(a.step) - ORDER.indexOf(b.step))
  return (
    <section aria-label="Conversation cost" className="mx-5 mb-4 rounded-[8px] border border-white/[0.07] bg-[#171410] tabular-nums">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3">
        <h2 className="text-[14px] font-medium text-[#cfc4b9]">Conversation cost <span className="ml-1 text-[13px] font-normal text-[#8f8378]">Staff only</span></h2>
        <p className="text-[18px] font-semibold text-[#eee9e4]">{formatCost(cost.total)} <span className="text-[13px] font-normal text-[#8f8378]">USD</span></p>
      </div>
      <ul className="divide-y divide-white/[0.05] border-t border-white/[0.06] text-[13px]">
        {parts.map((part) => (
          <li key={part.step} className="flex items-start justify-between gap-4 px-4 py-2.5">
            <div className="min-w-0">
              <p className="text-[#ddd3c9]">{STEPS[part.step] || part.step}</p>
              <p className="text-[12px] text-[#8f8378]">{part.model.split("/").pop()}, {amount(part)}</p>
              {unheard(part) && <p className="text-[12px] text-[#8f8378]">{unheard(part)}</p>}
            </div>
            <p className="shrink-0 text-right font-medium text-[#eee9e4]">
              {part.cost === null ? "No price known" : formatCost(part.cost)}
              {part.cost !== null && cost.total > 0 && <span className="block text-[12px] font-normal text-[#8f8378]">{Math.round((part.cost / cost.total) * 100)}%</span>}
            </p>
          </li>
        ))}
      </ul>
      <Speed run={cost.run} />
      <p className="border-t border-white/[0.06] px-4 py-2.5 text-[12px] text-[#8f8378]">
        {cost.turns} {cost.turns === 1 ? "answer" : "answers"} in {cost.seconds} s. Worked out from list prices, including replies prepared but not used.
      </p>
    </section>
  )
}
