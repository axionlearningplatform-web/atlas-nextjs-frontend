"use client"

import Link from "next/link"
import { useState } from "react"
import { useParams } from "next/navigation"
import useSWR from "swr"
import { Loader2 } from "lucide-react"

import fetcher from "@/lib/fetcher"
import { cn } from "@/lib/utils"

const PERIODS = [
  { key: "today", label: "Today" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "all", label: "Since tracking began" },
]

// Small amounts keep their cents' detail: a mark costs fractions of a cent.
function money(value) {
  if (value === null || value === undefined) return "—"
  if (value === 0) return "$0.00"
  if (value < 0.01) return `$${value.toFixed(4)}`
  if (value < 100) return `$${value.toFixed(2)}`
  return `$${Math.round(value).toLocaleString()}`
}

function day(iso, withYear = false) {
  return iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) }) : ""
}

const SIDES = {
  using: { label: "Using questions", hint: "Marking and the voice tutor, when students and teachers answer", bar: "bg-ax-peri", dot: "bg-ax-peri" },
  creating: { label: "Making questions", hint: "Everything AI does while questions are written, scraped and moderated", bar: "bg-ax-gold", dot: "bg-ax-gold" },
}

function Figure({ label, value, note, dot }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-2 text-[12.5px] text-ax-muted">{dot && <span className={cn("size-2 rounded-full", dot)} aria-hidden />}{label}</p>
      <p className="mt-1 text-[clamp(1.6rem,2.6vw,2.1rem)] font-semibold tabular-nums tracking-[-0.02em] text-ax-text">{money(value)}</p>
      {note && <p className="mt-0.5 text-[12.5px] text-ax-muted">{note}</p>}
    </div>
  )
}

function Daily({ days }) {
  if (!days?.length) return null
  const top = Math.max(...days.map((d) => d.using + d.creating), 0)
  return (
    <div className="mt-8">
      <div className="flex h-24 items-end gap-[3px]" role="img" aria-label="Spend per day">
        {days.map((d) => {
          const total = d.using + d.creating
          return (
            <div key={d.date} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`${day(d.date)}: ${money(total)}`}>
              {total > 0 && top > 0 ? (
                <>
                  <div className="w-full rounded-t-[2px] bg-ax-gold/80" style={{ height: `${(d.creating / top) * 100}%` }} />
                  <div className={cn("w-full bg-ax-peri/80", !d.creating && "rounded-t-[2px]")} style={{ height: `${(d.using / top) * 100}%` }} />
                </>
              ) : (
                <div className="h-px w-full bg-ax-line" />
              )}
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex justify-between text-[11.5px] text-ax-muted">
        <span>{day(days[0].date)}</span>
        <span>{day(days[days.length - 1].date)}</span>
      </div>
    </div>
  )
}

function Lines({ lines, bar }) {
  const shown = lines.filter((line) => line.total > 0)
  if (!shown.length) return <p className="text-[13px] text-ax-muted">Nothing spent in this period.</p>
  return (
    <ul className="space-y-3">
      {shown.map((line) => (
        <li key={line.key}>
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-[14px] text-ax-text" title={line.about}>{line.label}</span>
            <span className="text-[14px] font-medium tabular-nums text-ax-text">{money(line.total)}</span>
          </div>
          <div className="mt-1.5 h-1 rounded-full bg-ax-line/60">
            <div className={cn("h-1 rounded-full", bar)} style={{ width: `${Math.max(line.share * 100, 1.5)}%` }} />
          </div>
          {line.about && <p className="mt-1 text-[12px] text-ax-muted">{line.about}</p>}
        </li>
      ))}
    </ul>
  )
}

function Section({ title, children, right }) {
  return (
    <div className="border-t border-ax-line pt-5">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h3 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-ax-muted">{title}</h3>
        {right && <span className="text-[12.5px] text-ax-muted">{right}</span>}
      </div>
      {children}
    </div>
  )
}

function Rows({ rows, unit = "per mark" }) {
  if (!rows?.length) return null
  return (
    <dl className="grid grid-cols-[1fr_auto_auto] gap-x-6 gap-y-1.5 text-[13.5px]">
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <dt className="text-ax-text-2">{row.label}</dt>
          <dd className="text-right tabular-nums text-ax-muted">{row.count}</dd>
          <dd className="text-right tabular-nums text-ax-text">{money(row.per_mark ?? row.per_question)} <span className="text-ax-muted">{unit}</span></dd>
        </div>
      ))}
    </dl>
  )
}

function Card({ side, data, children }) {
  const meta = SIDES[side]
  return (
    <section className="rounded-2xl border border-ax-line bg-ax-surface px-6 py-6">
      <div className="flex items-start justify-between gap-6">
        <div>
          <h2 className="flex items-center gap-2 text-[17px] font-semibold text-ax-text"><span className={cn("size-2.5 rounded-full", meta.dot)} aria-hidden />{meta.label}</h2>
          <p className="mt-1 text-[13px] text-ax-muted">{meta.hint}</p>
        </div>
        <p className="text-[22px] font-semibold tabular-nums text-ax-text">{money(data.total)}</p>
      </div>
      <div className="mt-6"><Lines lines={data.lines} bar={meta.bar} /></div>
      <div className="mt-6 space-y-6">{children}</div>
    </section>
  )
}

function Using({ data }) {
  const { marks, voice, people, top_students: top } = data
  return (
    <Card side="using" data={data}>
      <Section title="Per mark" right={marks.count ? `${marks.count.toLocaleString()} answers marked` : null}>
        {marks.count ? (
          <>
            <p className="mb-3 text-[14px] text-ax-text-2">
              <span className="text-[20px] font-semibold tabular-nums text-ax-text">{money(marks.per_mark)}</span> for each answer marked, reading included
            </p>
            <div className="space-y-4">
              <Rows rows={marks.by_kind} />
              <Rows rows={marks.by_marks} />
              <Rows rows={marks.by_type} />
            </div>
          </>
        ) : <p className="text-[13px] text-ax-muted">No answers marked in this period.</p>}
      </Section>
      {voice.total > 0 && (
        <Section title="Voice tutor" right={`${voice.practised} question${voice.practised === 1 ? "" : "s"} talked through`}>
          <p className="text-[14px] text-ax-text-2"><span className="text-[20px] font-semibold tabular-nums text-ax-text">{money(voice.per_question)}</span> for each question a student talked through</p>
        </Section>
      )}
      <Section title="Students" right={people.students ? `${people.students} used marking or voice` : null}>
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3">
          <Figure label="Per student" value={people.per_student} />
          <Figure label="All students" value={people.student_total} />
          <Figure label="Teachers trying questions" value={people.staff_total} />
        </div>
        {top?.length > 0 && (
          <table className="mt-5 w-full text-[13.5px]">
            <thead>
              <tr className="text-left text-[12px] text-ax-muted">
                <th className="pb-2 font-normal">Highest use</th>
                <th className="pb-2 text-right font-normal">Marked</th>
                <th className="pb-2 text-right font-normal">Voice</th>
                <th className="pb-2 text-right font-normal">Total</th>
              </tr>
            </thead>
            <tbody>
              {top.map((student, index) => (
                <tr key={`${student.name}-${index}`} className="border-t border-ax-line/60">
                  <td className="py-2 text-ax-text">{student.name}{student.class && <span className="ml-2 text-[12px] text-ax-muted">{student.class}</span>}</td>
                  <td className="py-2 text-right tabular-nums text-ax-text-2">{student.marks}</td>
                  <td className="py-2 text-right tabular-nums text-ax-text-2">{student.voice ? money(student.voice) : "—"}</td>
                  <td className="py-2 text-right tabular-nums text-ax-text">{money(student.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
    </Card>
  )
}

function Creating({ data, slug }) {
  const { questions, booklets } = data
  return (
    <Card side="creating" data={data}>
      <Section title="Per question" right={questions.count ? `${questions.count.toLocaleString()} questions` : null}>
        {questions.count ? (
          <>
            <p className="mb-3 text-[14px] text-ax-text-2">
              <span className="text-[20px] font-semibold tabular-nums text-ax-text">{money(questions.per_question)}</span> to make each question, on average
            </p>
            <Rows rows={questions.lines.map((line) => ({ label: line.label, count: money(line.total), per_question: line.per_question }))} unit="per question" />
            {questions.top?.length > 0 && (
              <ul className="mt-5 space-y-2">
                <li className="text-[12px] text-ax-muted">Most expensive</li>
                {questions.top.map((question) => (
                  <li key={question.id} className="flex items-baseline justify-between gap-4 border-t border-ax-line/60 pt-2 text-[13.5px]">
                    <Link href={`/subjects/${slug}/questions/${question.id}`} className="min-w-0 truncate text-ax-text hover:underline" title={question.lines.map((l) => `${l.label} ${money(l.total)}`).join(" · ")}>
                      {question.title}
                    </Link>
                    <span className="shrink-0 tabular-nums text-ax-text">{money(question.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : <p className="text-[13px] text-ax-muted">No question costs in this period.</p>}
      </Section>
      {booklets?.length > 0 && (
        <Section title="Booklets and papers" right="from scrape to moderation">
          <ul className="space-y-4">
            {booklets.map((booklet) => (
              <li key={booklet.id} className="border-t border-ax-line/60 pt-3 first:border-t-0 first:pt-0">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="min-w-0 truncate text-[14px] text-ax-text">{booklet.source || "Untitled"}</p>
                  <p className="shrink-0 text-[14px] font-medium tabular-nums text-ax-text">{money(booklet.total)}</p>
                </div>
                <p className="mt-0.5 text-[12.5px] text-ax-muted">
                  {booklet.kind} · {day(booklet.date)} · {booklet.questions} question{booklet.questions === 1 ? "" : "s"}
                  {booklet.per_question !== null && ` · ${money(booklet.per_question)} each`}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {booklet.stages.map((stage) => (
                    <span key={stage.key} className="rounded-full border border-ax-line px-2.5 py-0.5 text-[12px] text-ax-text-2">
                      {stage.label} <span className="tabular-nums text-ax-text">{money(stage.total)}</span>
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Card>
  )
}

// Paper scrapes side by side: what the scrape page cost, the hand edits teachers still made and the time to finish.
const PIPELINE_ROWS = [
  { key: "per_paper", label: "AI cost per paper", show: money },
  { key: "per_question", label: "AI cost per question", show: money },
  { key: "edits_per_paper", label: "Hand edits per paper", show: (value) => (value ?? "—") },
  { key: "minutes_to_finish", label: "Upload to all sent", show: (value) => (value == null ? "—" : value < 60 ? `${Math.round(value)} min` : `${(value / 60).toFixed(1)} h`) },
]

function Pipelines({ lines }) {
  if (!lines?.some((line) => line.papers)) return null
  const byKey = Object.fromEntries(lines.map((line) => [line.key, line]))
  const { standard, advanced } = byKey
  const both = standard?.papers && advanced?.papers
  const fewer = both && standard.edits_per_paper != null && advanced.edits_per_paper != null ? standard.edits_per_paper - advanced.edits_per_paper : null
  const faster = both && standard.minutes_to_finish != null && advanced.minutes_to_finish != null ? standard.minutes_to_finish - advanced.minutes_to_finish : null
  return (
    <section className="mt-6 rounded-2xl border border-ax-line bg-ax-surface px-6 py-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div>
          <h2 className="text-[17px] font-semibold text-ax-text">Standard and advanced scrapes</h2>
          <p className="mt-1 max-w-[70ch] text-[13px] text-ax-muted">
            Past papers imported in this period. Advanced scrapes check every page with AI, redraw diagrams and write every answer before a teacher looks. Imports from before advanced scrapes count as standard.
          </p>
        </div>
      </div>
      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[480px] text-[14px]">
          <thead>
            <tr className="text-left">
              <th className="pb-3 font-normal text-ax-muted" scope="col"><span className="sr-only">Measure</span></th>
              {[standard, advanced].map((line) => line && (
                <th className="pb-3 text-right font-semibold text-ax-text" key={line.key} scope="col">
                  {line.label}
                  <span className="block text-[12px] font-normal text-ax-muted">{line.papers} paper{line.papers === 1 ? "" : "s"} · {line.questions} questions</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PIPELINE_ROWS.map((row) => (
              <tr className="border-t border-ax-line/60" key={row.key}>
                <th className="py-2.5 text-left font-normal text-ax-text-2" scope="row">{row.label}</th>
                {[standard, advanced].map((line) => line && (
                  <td className="py-2.5 text-right tabular-nums text-ax-text" key={line.key}>{line.papers ? row.show(line[row.key]) : "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {both ? (
        <p className="mt-4 text-[13px] text-ax-text-2">
          {[
            fewer != null && (fewer > 0 ? `${fewer.toFixed(1).replace(/\.0$/, "")} fewer hand edits per paper` : fewer < 0 ? `${Math.abs(fewer).toFixed(1).replace(/\.0$/, "")} more hand edits per paper` : "The same hand edits per paper"),
            faster != null && Math.round(Math.abs(faster)) > 0 && `${Math.round(Math.abs(faster))} min ${faster > 0 ? "faster" : "slower"} to finish`,
            advanced.per_paper != null && standard.per_paper != null && `${money(Math.abs(advanced.per_paper - standard.per_paper))} ${advanced.per_paper >= standard.per_paper ? "more" : "less"} AI per paper`,
          ].filter(Boolean).join(" · ")} with the advanced scrape.
        </p>
      ) : (
        <p className="mt-4 text-[12.5px] text-ax-muted">The comparison fills in once both kinds of scrape have been used in this period.</p>
      )}
    </section>
  )
}

export default function CourseCostsPage() {
  const { slug } = useParams()
  const [period, setPeriod] = useState("30d")
  const { data: subjects = [] } = useSWR("/api/subjects/", fetcher)
  const subject = subjects.find((item) => item.slug === slug)
  const url = subject ? `/api/costs/${subject.id}?period=${period}` : null
  // Live: refreshed every 15 seconds while the page is open.
  const { data, error } = useSWR(url, fetcher, { refreshInterval: 15000, keepPreviousData: true })
  const forbidden = error?.status === 403 || data?.detail

  return (
    <main className="min-h-[calc(100vh-64px)] bg-ax-page px-6 pb-24 pt-12 text-ax-text md:px-8 lg:px-10">
      <section className="ax-rise mx-auto w-full max-w-[1200px]">
        <p className="font-mono text-[12.5px] text-ax-muted">{subject?.title || subject?.name || "Course"} · Admin</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <div className="max-w-2xl">
            <h1 className="text-[clamp(1.85rem,2.8vw,2.4rem)] font-semibold leading-[1.1] tracking-[-0.025em]">AI costs</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-ax-text-2">
              What this course spends on AI, split into using questions and making them.
              {data?.tracking_since ? <> Tracked since {day(data.tracking_since, true)}.</> : null}
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-ax-line p-1">
            {PERIODS.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setPeriod(option.key)}
                className={cn(
                  "h-8 rounded-md px-3 text-[13px] transition-colors",
                  period === option.key ? "bg-ax-raised text-ax-text" : "text-ax-muted hover:text-ax-text"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {forbidden ? (
          <p className="mt-12 text-[14px] text-ax-muted">Only the course coordinator can see this course&apos;s costs.</p>
        ) : error && !data ? (
          <p className="mt-12 text-[14px] text-ax-muted">The costs could not be loaded. They will try again in a moment.</p>
        ) : !data ? (
          <div className="mt-16 flex items-center gap-2 text-[14px] text-ax-muted"><Loader2 className="size-4 animate-spin" />Loading costs</div>
        ) : !data.tracking_since ? (
          <p className="mt-12 max-w-xl text-[14px] leading-relaxed text-ax-muted">
            No costs yet. Tracking starts with the next AI action in this course: a mark, a voice conversation, a scrape or anything else that uses AI.
          </p>
        ) : (
          <>
            <div className="mt-10 rounded-2xl border border-ax-line bg-ax-surface px-6 py-6">
              <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
                <Figure label="Total" value={data.total} note={period === "all" ? `since ${day(data.from, true)}` : null} />
                <Figure label="Using questions" value={data.using.total} dot={SIDES.using.dot} />
                <Figure label="Making questions" value={data.creating.total} dot={SIDES.creating.dot} />
                <Figure label="Today so far" value={data.today} note={<span className="inline-flex items-center gap-1.5"><span className="size-1.5 animate-pulse rounded-full bg-ax-good" aria-hidden />Live</span>} />
              </div>
              {period !== "today" && <Daily days={data.daily} />}
              {data.unpriced_calls > 0 && (
                <p className="mt-4 text-[12.5px] text-ax-cream">{data.unpriced_calls} AI call{data.unpriced_calls === 1 ? " has" : "s have"} no known price, so the totals are slightly low.</p>
              )}
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <Using data={data.using} />
              <Creating data={data.creating} slug={slug} />
            </div>
            <Pipelines lines={data.creating.pipelines} />
          </>
        )}
      </section>
    </main>
  )
}
