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
    <main className="min-h-[calc(100vh-64px)] bg-[#1B1A16] px-6 pb-20 pt-12 text-[#ECE8DF] md:px-12 lg:px-16">
      <section className="ax-rise mx-auto w-full max-w-6xl">
        <p className="font-mono text-[12.5px] text-[#8C877A]">
          {courseTitle}
          {code ? ` · ${code}` : ""}
        </p>
        <h1 className="mt-3 text-[clamp(2rem,3.4vw,2.8rem)] font-semibold leading-[1.1] tracking-[-0.025em]" suppressHydrationWarning>
          {greeting()} <span className="text-[#A7B1D4]">{auth.username || "there"}.</span>
        </h1>
        <p className="mt-4 text-[17px] text-[#ADA898]">A focused space to practise, one concept at a time.</p>

        <div className="mt-12 grid overflow-hidden rounded-2xl border border-[#2E2C26] bg-[#1F1D19] lg:grid-cols-[1.25fr_1fr]">
          <div className="flex flex-col p-8 md:p-10">
            <p className="inline-flex items-center gap-2.5 text-[14px] text-[#ADA898]">
              <span className="size-1.5 rounded-full bg-[#FECA36]" aria-hidden /> Daily practice
            </p>
            <h2 className="mt-4 text-[clamp(1.7rem,2.6vw,2.2rem)] leading-[1.1] tracking-[-0.025em] font-semibold">Practise with intent.</h2>
            <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-[#ADA898]">
              Type, draw or photograph your working. Marked against the syllabus.
            </p>
            <div className="mt-auto flex flex-wrap items-center gap-5 pt-9">
              <Link
                href={practiceHref}
                className="inline-flex h-12 items-center gap-2.5 rounded-xl bg-[#ECE8DF] px-6 text-[15px] font-medium text-[#1B1A16] transition-colors hover:bg-[#F7F4EE]"
              >
                Begin practice <ArrowRight className="size-4" />
              </Link>
              <span className="text-[14px] text-[#8C877A]">Pick up where you left off</span>
            </div>
          </div>
          <div className="relative flex min-h-[260px] flex-col justify-between border-t border-[#2E2C26] bg-[#1B1A16] p-8 lg:border-l lg:border-t-0">
            <div className="flex flex-1 items-center justify-center">
              <SubjectFigure subject={subject} lit className="h-[150px] max-w-full" />
            </div>
            <p className="mt-6 font-mono text-[12px] text-[#8C877A]">Fig. 1 · {courseTitle}</p>
          </div>
        </div>

        <Link
          href={progressHref}
          className="group mt-4 flex items-center gap-5 rounded-2xl border border-[#2E2C26] bg-[#1F1D19] px-7 py-5 transition-colors hover:border-[#433F37]"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#2E2C26] text-[#8C877A]">
            <BarChart3 className="size-[18px]" strokeWidth={1.6} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16.5px] text-[#ECE8DF] font-semibold">Progress</span>
            <span className="block text-[14px] text-[#8C877A]">Questions you saved, with your answers, marks and notes.</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[14px] text-[#A7B1D4]">
            View progress <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        {children}
      </section>
    </main>
  )
}
