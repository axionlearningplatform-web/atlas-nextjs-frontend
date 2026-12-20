"use client"

import Link from "next/link"
import { useEffect, useState } from "react"

import BrandMark from "@/components/layout/BrandMark"
import SubjectFigure from "@/components/org/SubjectFigure"
import { cn } from "@/lib/utils"

// What the site does, one subject at a time. Every line describes something students can already do.
const SHOWCASE = [
  { slug: "mathematics", name: "Mathematics", line: "Write your working by hand or type it with maths. Each step is marked against the criteria." },
  { slug: "chemistry", name: "Chemistry", line: "Draw structures and diagrams on the page, the way you would in the exam." },
  { slug: "economics", name: "Economics", line: "Short answers marked against the same criteria your teachers use." },
  { slug: "physics", name: "Physics", line: "Photograph your working on paper and have it marked." },
  { slug: "biology", name: "Biology", line: "Talk an answer through with the voice tutor, then see where you stand." },
]
const STEP_MS = 4200

function Showcase() {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % SHOWCASE.length), STEP_MS)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <aside className="relative hidden min-h-svh flex-col justify-between border-r border-[#2E2C26] bg-[#161511] px-12 py-10 lg:flex xl:px-16">
      <Link href="/login" className="flex w-fit items-center gap-3">
        <BrandMark />
        <span className="text-[18px] text-[#ECE8DF] font-semibold">Axion</span>
      </Link>

      <div className="ax-rise max-w-[36rem]">
        <h2 className="text-[clamp(1.9rem,2.8vw,2.5rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-[#ECE8DF]">
          Practise with intent.
          <span className="block text-[#A7B1D4]">See where you stand.</span>
        </h2>

        <div className="relative mt-14 h-[190px]" aria-live="off">
          {SHOWCASE.map((item, position) => (
            <figure
              key={item.slug}
              aria-hidden={position !== index}
              className={cn(
                "absolute inset-0 transition-all duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]",
                position === index ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-1.5 opacity-0"
              )}
            >
              <SubjectFigure subject={{ slug: item.slug }} lit={position === index} className="h-[78px]" />
              <figcaption className="mt-6">
                <p className="font-mono text-[12.5px] text-[#8C877A]">Fig. {position + 1} · {item.name}</p>
                <p className="mt-2 max-w-[26rem] text-[16px] leading-relaxed text-[#ADA898]">{item.line}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[13.5px]" aria-label="Subjects">
        {SHOWCASE.map((item, position) => (
          <li key={item.slug}>
            <button
              type="button"
              onClick={() => setIndex(position)}
              className={cn("transition-colors duration-500", position === index ? "text-[#ECE8DF]" : "text-[#8C877A] hover:text-[#ADA898]")}
            >
              {item.name}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  )
}

// The frame around login and signup: what Axion is on the left (large screens), the form on the right.
export default function AuthFrame({ title, subtitle, children, footer }) {
  return (
    <main className="grid min-h-svh bg-[#1B1A16] text-[#ECE8DF] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <Showcase />
      <div className="flex min-h-svh flex-col px-6 py-10 sm:px-10">
        <Link href="/login" className="flex w-fit items-center gap-3 lg:hidden">
          <BrandMark />
          <span className="text-[18px] text-[#ECE8DF] font-semibold">Axion</span>
        </Link>
        <div className="flex flex-1 items-center justify-center py-12">
          <section className="ax-rise w-full max-w-[380px]">
            <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.01em] text-[#ECE8DF]">{title}</h1>
            {subtitle && <p className="mt-2 text-[15px] text-[#8C877A]">{subtitle}</p>}
            {children}
            {footer && <p className="mt-8 text-[14px] text-[#8C877A]">{footer}</p>}
          </section>
        </div>
      </div>
    </main>
  )
}

export function AuthInput(props) {
  return (
    <input
      {...props}
      className="h-12 w-full rounded-xl border border-[#2E2C26] bg-[#1F1D19] px-4 text-[15px] text-[#ECE8DF] outline-none transition-colors placeholder:text-[#6B675D] focus:border-[#8D9AC4]/60"
    />
  )
}

export const AUTH_LABEL = "text-[13.5px] text-[#ADA898]"
export const AUTH_SUBMIT = "mt-2 h-12 w-full rounded-xl bg-[#ECE8DF] text-[15px] font-medium text-[#1B1A16] transition-colors hover:bg-[#F7F4EE] disabled:opacity-60"
export const AUTH_LINK = "font-medium text-[#A7B1D4] hover:text-[#C3CAE4]"
