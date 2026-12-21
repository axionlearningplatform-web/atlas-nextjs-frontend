"use client"

import { MarkdownMath } from "@/components/MarkdownMath"

/** What a paper's marking guidelines say: mark bands, a sample answer, points to include, markers' notes. */
export function Guidelines({ guide, compact = false }) {
  if (!guide) return null
  const text = compact ? "text-[13px]" : "text-[14px]"
  return (
    <div className="grid gap-5">
      {guide.criteria?.length > 0 && (
        <table className={`w-full border-collapse ${text}`}>
          <thead>
            <tr className="text-left text-[11.5px] font-medium tracking-[0.04em] text-[#8C877A]">
              <th className="pb-2 pr-4 font-medium">Criteria</th>
              <th className="w-20 pb-2 text-right font-medium">Marks</th>
            </tr>
          </thead>
          <tbody>
            {guide.criteria.map((band, index) => (
              <tr className="border-t border-[#2E2C26] align-top" key={`${band.marks}-${index}`}>
                <td className="py-2.5 pr-4">
                  <ul className="grid gap-1 text-[#D4D0C8]">
                    {band.criteria.map((item, position) => (
                      <li className="flex gap-2" key={position}>
                        <span className="text-[#68645D]" aria-hidden>•</span>
                        <MarkdownMath className={`${text} leading-relaxed text-[#D4D0C8]`}>{item}</MarkdownMath>
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="py-2.5 text-right font-mono text-[13px] text-[#CAC6BE]">{band.marks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {guide.include?.length > 0 && (
        <div>
          <p className="mb-1.5 text-[11.5px] font-medium tracking-[0.04em] text-[#8C877A]">Answers could include</p>
          <ul className="grid list-disc gap-1 pl-5 marker:text-[#68645D]">
            {guide.include.map((item, index) => (
              <li key={index}><MarkdownMath className={`${text} leading-relaxed text-[#D4D0C8]`}>{item}</MarkdownMath></li>
            ))}
          </ul>
        </div>
      )}
      {guide.sample && (
        <div>
          <p className="mb-1.5 text-[11.5px] font-medium tracking-[0.04em] text-[#8C877A]">Sample answer</p>
          <MarkdownMath className={`${text} leading-relaxed text-[#CAC6BE]`}>{guide.sample}</MarkdownMath>
        </div>
      )}
      {guide.notes && (
        <div>
          <p className="mb-1.5 text-[11.5px] font-medium tracking-[0.04em] text-[#8C877A]">Markers&apos; notes</p>
          <MarkdownMath className={`${text} leading-relaxed text-[#ADA898]`}>{guide.notes}</MarkdownMath>
        </div>
      )}
    </div>
  )
}
