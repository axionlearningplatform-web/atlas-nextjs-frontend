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
            <tr className="text-left text-[11.5px] font-medium tracking-[0.04em] text-ax-muted">
              <th className="pb-2 pr-4 font-medium">Criteria</th>
              <th className="w-20 pb-2 text-right font-medium">Marks</th>
            </tr>
          </thead>
          <tbody>
            {guide.criteria.map((band, index) => (
              <tr className="border-t border-ax-line align-top" key={`${band.marks}-${index}`}>
                <td className="py-2.5 pr-4">
                  <ul className="grid gap-1 text-ax-text-c">
                    {band.criteria.map((item, position) => (
                      <li className="flex gap-2" key={position}>
                        <span className="text-ax-faint" aria-hidden>•</span>
                        <MarkdownMath className={`${text} leading-relaxed text-ax-text-c`}>{item}</MarkdownMath>
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="py-2.5 text-right font-mono text-[13px] text-ax-text-d">{band.marks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {guide.include?.length > 0 && (
        <div>
          <p className="mb-1.5 text-[11.5px] font-medium tracking-[0.04em] text-ax-muted">Answers could include</p>
          <ul className="grid list-disc gap-1 pl-5 marker:text-ax-faint">
            {guide.include.map((item, index) => (
              <li key={index}><MarkdownMath className={`${text} leading-relaxed text-ax-text-c`}>{item}</MarkdownMath></li>
            ))}
          </ul>
        </div>
      )}
      {guide.sample && (
        <div>
          <p className="mb-1.5 text-[11.5px] font-medium tracking-[0.04em] text-ax-muted">Sample answer</p>
          <MarkdownMath className={`${text} leading-relaxed text-ax-text-d`}>{guide.sample}</MarkdownMath>
        </div>
      )}
      {guide.notes && (
        <div>
          <p className="mb-1.5 text-[11.5px] font-medium tracking-[0.04em] text-ax-muted">Markers&apos; notes</p>
          <MarkdownMath className={`${text} leading-relaxed text-ax-text-2`}>{guide.notes}</MarkdownMath>
        </div>
      )}
    </div>
  )
}
