"use client"

import Link from "next/link"
import { ArrowRight, BarChart3, ChevronRight } from "lucide-react"

import { useAuth } from "@/components/authProvider"
import SubjectFigure from "@/components/org/SubjectFigure"

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning,"
  if (hour < 18) return "Good afternoon,"
  return "Good evening,"
}

// A student's home inside a course or class: one clear thing to do (practise), with their saved work
// beside it. children (announcements, teachers) follow underneath.
export default function StudentHome({ subject, courseTitle, code, practiceHref, progressHref, children }) {
  const auth = useAuth()

  return (
    <main className="min-h-[calc(100vh-64px)] bg-ax-page px-6 pb-20 pt-12 text-ax-text md:px-12 lg:px-16">
      <section className="ax-rise mx-auto w-full max-w-6xl">
        <p className="font-mono text-[12.5px] text-ax-muted">
          {courseTitle}
          {code ? ` · ${code}` : ""}
        </p>
        <h1 className="mt-3 text-[clamp(2rem,3.4vw,2.8rem)] font-semibold leading-[1.1] tracking-[-0.025em]" suppressHydrationWarning>
          {greeting()} <span className="text-ax-peri-soft">{auth.username || "there"}.</span>
        </h1>
        <p className="mt-4 text-[17px] text-ax-text-2">A focused space to practise, one concept at a time.</p>

        <div className="mt-12 grid overflow-hidden rounded-2xl border border-ax-line bg-ax-surface lg:grid-cols-[1.25fr_1fr]">
          <div className="flex flex-col p-8 md:p-10">
            <p className="inline-flex items-center gap-2.5 text-[14px] text-ax-text-2">
              <span className="size-1.5 rounded-full bg-ax-mark" aria-hidden /> Daily practice
            </p>
            <h2 className="mt-4 text-[clamp(1.7rem,2.6vw,2.2rem)] leading-[1.1] tracking-[-0.025em] font-semibold">Practise with intent.</h2>
            <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-ax-text-2">
              Type, draw or photograph your working. Marked against the syllabus.
            </p>
            <div className="mt-auto flex flex-wrap items-center gap-5 pt-9">
              <Link
                href={practiceHref}
                className="inline-flex h-12 items-center gap-2.5 rounded-xl bg-ax-text px-6 text-[15px] font-medium text-ax-page transition-colors hover:bg-ax-text-max"
              >
                Begin practice <ArrowRight className="size-4" />
              </Link>
              <span className="text-[14px] text-ax-muted">Pick up where you left off</span>
            </div>
          </div>
          <div className="relative flex min-h-[260px] flex-col justify-between border-t border-ax-line bg-ax-page p-8 lg:border-l lg:border-t-0">
            <div className="flex flex-1 items-center justify-center">
              <SubjectFigure subject={subject} lit className="h-[150px] max-w-full" />
            </div>
            <p className="mt-6 font-mono text-[12px] text-ax-muted">Fig. 1 · {courseTitle}</p>
          </div>
        </div>

        <Link
          href={progressHref}
          className="group mt-4 flex items-center gap-5 rounded-2xl border border-ax-line bg-ax-surface px-7 py-5 transition-colors hover:border-ax-line-strong"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-ax-line text-ax-muted">
            <BarChart3 className="size-[18px]" strokeWidth={1.6} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16.5px] text-ax-text font-semibold">Progress</span>
            <span className="block text-[14px] text-ax-muted">Questions you saved, with your answers, marks and notes.</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[14px] text-ax-peri-soft">
            View progress <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        {children}
      </section>
    </main>
  )
}
