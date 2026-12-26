"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Fragment, useEffect, useMemo, useRef, useState } from "react"
import useSWR from "swr"
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  ChevronRight,
  ChevronsUpDown,
  ClipboardCheck,
  ClipboardList,
  CircleDollarSign,
  FileCode2,
  Database,
  Home,
  LayoutGrid,
  Link2,
  Megaphone,
  PanelLeft,
  PenLine,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Sprout,
  SquareCheckBig,
  Tag,
  Upload,
  Users,
} from "lucide-react"

import AccountDropdown from "@/components/layout/AccountDropdown"
import { BrandLockup } from "@/components/layout/BrandMark"
import { useAuth } from "@/components/authProvider"
import { useClassDetail } from "@/components/org/OrgUI"
import fetcher from "@/lib/fetcher"
import { hasAutomation, hasBookletSolutions, hasEssayBank, scraperFor } from "@/lib/scrapers"
import { compactSubjectName, courseInArea, courseLabel, courseSummary, subjectMark, yearLabel } from "@/lib/subjectMarks"
import { cn } from "@/lib/utils"

const QUESTION_BANK_ROLES = ["head_coordinator", "teacher_analyst"]

// Where the person is: a class, a course (/subjects/: one year of a subject), a subject with all its
// years (/areas/), or their own home page.
function readPlace(pathname) {
  const classMatch = pathname.match(/^\/classes\/(\d+)(?:\/([^/]+))?/)
  if (classMatch) return { kind: "class", id: classMatch[1], tab: classMatch[2] || "" }
  const areaMatch = pathname.match(/^\/areas\/([^/]+)/)
  if (areaMatch) return { kind: "area", slug: areaMatch[1] }
  const subjectMatch = pathname.match(/^\/subjects\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?/)
  if (subjectMatch) return { kind: "subject", slug: subjectMatch[1], tab: subjectMatch[2] || "", rest: subjectMatch[3] || "" }
  return { kind: "home" }
}

const SUBJECT_TABS = {
  announcements: "Announcements",
  testing: "Practice",
  "test-log": "Test log",
  essays: "Essays",
  create: "Creator",
  scrape: "Scrape",
  questions: "Question bank",
  moderation: "Moderation",
  automation: "Automation",
  tags: "Syllabus tags",
  calendar: "Teaching calendar",
  "booklet-solutions": "Booklet solutions",
  practice: "Daily practice",
  progress: "Progress",
}
const CLASS_TABS = {
  students: "Students",
  announcements: "Announcements",
  prescriptions: "Prescriptions",
  statistics: "Statistics",
  practice: "Daily practice",
  progress: "Progress",
}
const HOME_PAGES = {
  "/canvas": "Canvas",
  "/questions": "Questions",
  "/create": "Creator",
  "/teacher/questions": "Questions",
  "/student": "Student",
  "/coordinator": "Coordinator",
}

function NavItem({ href, icon: Icon, label, active, collapsed, disabled = false, mark }) {
  const content = (
    <span
      className={cn(
        "group flex h-10 items-center gap-3 rounded-lg px-3 text-[14.5px] transition-colors",
        collapsed && "justify-center px-0",
        active ? "bg-ax-raised text-ax-text" : "text-ax-text-2 hover:bg-ax-surface hover:text-ax-text",
        disabled && "cursor-default text-ax-muted hover:bg-transparent hover:text-ax-muted"
      )}
      title={collapsed ? label : undefined}
      aria-current={active ? "page" : undefined}
    >
      {mark ? (
        <span
          className={cn(
            "flex w-[18px] shrink-0 items-center justify-center font-mono text-[11.5px]",
            active ? "text-ax-peri-soft" : "text-ax-muted group-hover:text-ax-text-2"
          )}
        >
          {mark}
        </span>
      ) : (
        <Icon
          className={cn("size-[18px] shrink-0", active ? "text-ax-peri-soft" : "text-ax-muted group-hover:text-ax-text-2", disabled && "text-ax-muted group-hover:text-ax-muted")}
          strokeWidth={1.6}
        />
      )}
      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
      {!collapsed && disabled && <span className="text-[12px] text-ax-faint-2">Soon</span>}
    </span>
  )
  if (disabled) return content
  return <Link href={href}>{content}</Link>
}

// A subject in the side navigation: clicking opens the subject, and resting on it shows its courses
// in a panel beside the sidebar so you can go straight into one year. Touch screens, which cannot
// rest on a row, get the courses from the arrow at the row's end.
function NavSubjectItem({ item, collapsed }) {
  const [peek, setPeek] = useState(null) // { top, left }
  const row = useRef(null)
  const panel = useRef(null)
  const leave = useRef(null)
  const courses = item.children || []

  useEffect(() => () => clearTimeout(leave.current), [])

  useEffect(() => {
    if (!peek) return undefined
    function close(event) {
      if (!row.current?.contains(event.target) && !panel.current?.contains(event.target)) setPeek(null)
    }
    function escape(event) {
      if (event.key === "Escape") setPeek(null)
    }
    function away() {
      setPeek(null)
    }
    document.addEventListener("mousedown", close)
    document.addEventListener("keydown", escape)
    window.addEventListener("scroll", away, true)
    return () => {
      document.removeEventListener("mousedown", close)
      document.removeEventListener("keydown", escape)
      window.removeEventListener("scroll", away, true)
    }
  }, [peek])

  function show() {
    clearTimeout(leave.current)
    if (!courses.length || !row.current) return
    const rect = row.current.getBoundingClientRect()
    const aside = row.current.closest("aside")?.getBoundingClientRect()
    const height = Math.min(courses.length * 52 + 44, 420)
    setPeek({ top: Math.max(8, Math.min(rect.top - 6, window.innerHeight - height - 16)), left: (aside?.right ?? rect.right) + 8 })
  }

  function hide() {
    clearTimeout(leave.current)
    leave.current = setTimeout(() => setPeek(null), 160)
  }

  const label = (
    <NavItem href={item.href} mark={<span className="text-[14px] font-semibold">{item.mark}</span>} label={item.title} collapsed={collapsed} />
  )
  if (!courses.length) return label

  return (
    <div ref={row} className="group/subject relative" onMouseEnter={show} onMouseLeave={hide}>
      {label}
      {!collapsed && (
        <ChevronRight
          className={cn(
            "pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 transition-opacity",
            peek ? "text-ax-text opacity-100" : "text-ax-muted opacity-0 group-hover/subject:opacity-100 [@media(hover:none)]:opacity-100"
          )}
          strokeWidth={1.6}
        />
      )}
      <button
        type="button"
        aria-label={`Courses in ${item.title}`}
        aria-expanded={!!peek}
        className="absolute inset-y-0 right-0 w-10 rounded-r-lg [@media(hover:hover)]:pointer-events-none"
        onClick={show}
      />
      {peek && (
        <div
          ref={panel}
          className="ax-fade fixed z-[60] max-h-[420px] w-[260px] overflow-y-auto rounded-xl border border-ax-line bg-ax-surface p-1.5 shadow-2xl shadow-ax-shadow/50"
          style={{ top: peek.top, left: peek.left }}
          onMouseEnter={() => clearTimeout(leave.current)}
          onMouseLeave={hide}
        >
          <p className="px-2.5 pb-1 pt-1.5 text-[12px] text-ax-muted">Courses in {item.title}</p>
          {courses.map((course) => (
            <Link
              key={course.key}
              href={course.href}
              onClick={() => setPeek(null)}
              className="flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-ax-raised"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-ax-line font-mono text-[12.5px] text-ax-text-2">
                {course.mark}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] text-ax-text">{course.title}</span>
                {course.detail && <span className="block truncate text-[12px] text-ax-muted">{course.detail}</span>}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

function NavHeading({ collapsed, children }) {
  if (collapsed) return <div className="mx-auto my-3 h-px w-6 bg-ax-line" />
  return <p className="px-3 pb-1.5 pt-6 text-[12.5px] text-ax-muted">{children}</p>
}

function SwitcherRow({ mark, title, detail, active, onClick, nested = false, open = false }) {
  return (
    <button
      className={cn(
        "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-ax-raised",
        (active || open) && "bg-ax-raised"
      )}
      type="button"
      onClick={onClick}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-ax-line text-[14px] text-ax-text-2">
        {mark}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] text-ax-text">{title}</span>
        {detail && <span className="block truncate text-[12px] text-ax-muted">{detail}</span>}
      </span>
      {active && <span className="size-1.5 shrink-0 rounded-full bg-ax-peri" aria-hidden />}
      {nested && <ChevronRight className={cn("size-3.5 shrink-0 transition-colors", open ? "text-ax-text" : "text-ax-muted")} strokeWidth={1.6} />}
    </button>
  )
}

// Under the logo: what you are looking at, and a menu to move to any other class or subject. A subject
// opens its own page when clicked; resting on it (or tapping its arrow) shows its courses beside the menu.
function ContextSwitcher({ collapsed, current, options }) {
  const [open, setOpen] = useState(false)
  const [peek, setPeek] = useState(null) // { item, top, left }
  const router = useRouter()
  const box = useRef(null)
  const leave = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    function close(event) {
      if (box.current && !box.current.contains(event.target)) {
        setOpen(false)
        setPeek(null)
      }
    }
    function escape(event) {
      if (event.key === "Escape") {
        setOpen(false)
        setPeek(null)
      }
    }
    document.addEventListener("mousedown", close)
    document.addEventListener("keydown", escape)
    return () => {
      document.removeEventListener("mousedown", close)
      document.removeEventListener("keydown", escape)
    }
  }, [open])

  useEffect(() => () => clearTimeout(leave.current), [])

  function go(href) {
    setOpen(false)
    setPeek(null)
    router.push(href)
  }

  function show(item, row) {
    clearTimeout(leave.current)
    if (!item.children?.length) {
      setPeek(null)
      return
    }
    const rect = row.getBoundingClientRect()
    const menu = row.closest("[data-switcher-menu]").getBoundingClientRect()
    setPeek({ item, top: Math.max(8, Math.min(rect.top - 6, window.innerHeight - 24 - Math.min(item.children.length * 52 + 12, 420))), left: menu.right + 6 })
  }

  function hide() {
    clearTimeout(leave.current)
    leave.current = setTimeout(() => setPeek(null), 160)
  }

  return (
    <div ref={box} className={cn("relative px-3", collapsed && "px-2")}>
      <button
        type="button"
        aria-expanded={open}
        className={cn(
          "flex w-full items-center gap-3 rounded-xl border border-ax-line bg-ax-page px-3.5 py-2.5 text-left transition-colors hover:border-ax-line-strong",
          collapsed && "justify-center px-0 py-2.5"
        )}
        onClick={() => {
          setOpen((value) => !value)
          setPeek(null)
        }}
        title={collapsed ? current.title : undefined}
      >
        {collapsed ? (
          <span className="text-[14px] text-ax-text-2">{current.mark}</span>
        ) : (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-mono text-[11.5px] text-ax-muted">{current.detail}</span>
              <span className="mt-0.5 block truncate text-[15px] font-medium text-ax-text">{current.title}</span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-ax-muted" strokeWidth={1.6} />
          </>
        )}
      </button>
      {open && (
        <div
          data-switcher-menu
          onScroll={() => setPeek(null)}
          className={cn(
            "ax-fade absolute z-50 max-h-[min(460px,70vh)] overflow-y-auto rounded-xl border border-ax-line bg-ax-surface p-1.5 shadow-2xl shadow-ax-shadow/50",
            collapsed ? "left-[64px] top-0 w-[290px]" : "left-3 right-3 top-[calc(100%+6px)]"
          )}
        >
          <div onMouseEnter={() => hide()}>
            <SwitcherRow mark={<Home className="size-3.5" strokeWidth={1.6} />} title="My Atlas" detail="Home" active={current.key === "home"} onClick={() => go("/dashboard")} />
          </div>
          {options.map((section) => (
            <div key={section.title}>
              <p className="px-2.5 pb-1 pt-3 text-[12px] text-ax-muted">{section.title}</p>
              {section.items.map((item) => (
                <div
                  key={item.key}
                  className="relative"
                  onMouseEnter={(event) => show(item, event.currentTarget)}
                  onMouseLeave={hide}
                >
                  <SwitcherRow
                    mark={item.mark}
                    title={item.title}
                    detail={item.detail}
                    active={item.key === current.key}
                    nested={!!item.children?.length}
                    open={peek?.item.key === item.key}
                    onClick={() => go(item.href)}
                  />
                  {!!item.children?.length && (
                    // Touch screens cannot rest on a row, so the arrow end of it opens the courses instead.
                    <button
                      type="button"
                      aria-label={`Courses in ${item.title}`}
                      className="absolute inset-y-0 right-0 w-10 rounded-r-lg [@media(hover:hover)]:pointer-events-none"
                      onClick={(event) => show(item, event.currentTarget.parentElement)}
                    />
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      {open && peek && (
        <div
          className="ax-fade fixed z-[60] max-h-[420px] w-[260px] overflow-y-auto rounded-xl border border-ax-line bg-ax-surface p-1.5 shadow-2xl shadow-ax-shadow/50"
          style={{ top: peek.top, left: peek.left }}
          onMouseEnter={() => clearTimeout(leave.current)}
          onMouseLeave={hide}
        >
          <p className="px-2.5 pb-1 pt-1.5 text-[12px] text-ax-muted">Courses in {peek.item.title}</p>
          {peek.item.children.map((child) => (
            <SwitcherRow
              key={child.key}
              mark={child.mark}
              title={child.title}
              detail={child.detail}
              active={child.key === current.key}
              onClick={() => go(child.href)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function switcherOptions(me, legacy) {
  const sections = []
  const hubs = (me?.areas || []).map((area) => ({
    key: `area:${area.slug}`, href: `/areas/${area.slug}`, mark: subjectMark(area), title: area.name,
    detail: courseSummary(area),
    children: area.courses.map((course) => ({
      key: `subject:${course.slug}`, href: `/subjects/${course.slug}`, mark: course.year_level || subjectMark(course),
      title: courseInArea(course, area),
    })),
  }))
  const teaching = (me?.teaching || []).map((c) => ({
    key: `class:${c.id}`, href: `/classes/${c.id}`, mark: subjectMark(c.course), title: c.code, detail: `Teaching · ${c.course.title}`,
  }))
  const learning = (me?.learning || []).map((c) => ({
    key: `class:${c.id}`, href: `/classes/${c.id}`, mark: subjectMark(c.course), title: compactSubjectName(c.course.name),
    detail: `${c.code} · ${yearLabel(c.course)}`,
  }))
  const covered = new Set([
    ...(me?.subjects || []).map((s) => `subject:${s.slug}`),
    ...[...(me?.teaching || []), ...(me?.learning || [])].map((c) => `subject:${c.course.slug}`),
  ])
  const other = legacy
    .filter((m) => !covered.has(`subject:${m.subject.slug}`))
    .map((m) => ({
      key: `subject:${m.subject.slug}`, href: `/subjects/${m.subject.slug}`, mark: subjectMark(m.subject),
      title: compactSubjectName(m.subject.name), detail: m.subject.title ? `${yearLabel(m.subject)} · whole course` : "Whole course",
    }))
  if (learning.length) sections.push({ title: "Your classes", items: learning })
  if (teaching.length) sections.push({ title: "Teaching", items: teaching })
  if (hubs.length) sections.push({ title: "Subjects", items: hubs })
  if (other.length) sections.push({ title: "Other subjects", items: other })
  return sections
}

function ClassNav({ cls, place, collapsed }) {
  const base = `/classes/${place.id}`
  if (!cls) return null
  const item = (tab, icon, label) => (
    <NavItem key={tab} href={tab ? `${base}/${tab}` : base} icon={icon} label={label} active={place.tab === tab} collapsed={collapsed} />
  )
  return cls.viewer === "teacher"
    ? [
        item("", LayoutGrid, "Overview"),
        item("students", Users, "Students"),
        item("announcements", Megaphone, "Announcements"),
        item("prescriptions", ClipboardList, "Prescriptions"),
        item("statistics", BarChart3, "Statistics"),
      ]
    : [
        item("", Home, "Home"),
        item("practice", CalendarDays, "Daily practice"),
        <NavItem key="development" href={base} icon={Sprout} label="Development" collapsed={collapsed} disabled />,
        item("progress", BarChart3, "Progress"),
        item("announcements", Megaphone, "Announcements"),
      ]
}

function SubjectAuthoringNav({ base, slug, pathname, collapsed, canModerate }) {
  return (
    <>
      <NavHeading collapsed={collapsed}>Authoring</NavHeading>
      <NavItem href={`${base}/create`} icon={PenLine} label="Creator" active={pathname === `${base}/create`} collapsed={collapsed} />
      {scraperFor(slug) && (
        <NavItem href={`${base}/scrape`} icon={Upload} label="Scrape" active={pathname === `${base}/scrape`} collapsed={collapsed} />
      )}
      <NavItem href={`${base}/questions`} icon={Database} label="Question bank" active={pathname.startsWith(`${base}/questions`)} collapsed={collapsed} />
      {canModerate && (
        <NavItem href={`${base}/moderation`} icon={ShieldCheck} label="Moderation" active={pathname.startsWith(`${base}/moderation`)} collapsed={collapsed} />
      )}
      {canModerate && hasAutomation(slug) && (
        <NavItem href={`${base}/automation`} icon={Sparkles} label="Automation" active={pathname.startsWith(`${base}/automation`)} collapsed={collapsed} />
      )}
    </>
  )
}

// Running the course: its syllabus, when it is taught, and what is posted to it.
function SubjectAdminNav({ base, pathname, collapsed, announcements, syllabus, costs }) {
  return (
    <>
      <NavHeading collapsed={collapsed}>Admin</NavHeading>
      {syllabus && (
        <>
          <NavItem href={`${base}/tags`} icon={Tag} label="Syllabus tags" active={pathname.startsWith(`${base}/tags`)} collapsed={collapsed} />
          <NavItem href={`${base}/calendar`} icon={CalendarRange} label="Teaching calendar" active={pathname === `${base}/calendar`} collapsed={collapsed} />
        </>
      )}
      {announcements && (
        <NavItem href={`${base}/announcements`} icon={Megaphone} label="Announcements" active={pathname === `${base}/announcements`} collapsed={collapsed} />
      )}
      {costs && (
        <NavItem href={`${base}/costs`} icon={CircleDollarSign} label="AI costs" active={pathname === `${base}/costs`} collapsed={collapsed} />
      )}
    </>
  )
}

function Breadcrumbs({ trail }) {
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[14px]">
      {trail.map((crumb, index) => {
        const last = index === trail.length - 1
        return (
          <Fragment key={`${crumb.label}-${index}`}>
            {index > 0 && <span className="text-ax-line-strong" aria-hidden>/</span>}
            {crumb.href && !last ? (
              <Link href={crumb.href} className="truncate text-ax-muted transition-colors hover:text-ax-text">
                {crumb.label}
              </Link>
            ) : (
              <span className={cn("truncate", last ? "text-ax-text" : "text-ax-muted")} aria-current={last ? "page" : undefined}>
                {crumb.label}
              </span>
            )}
          </Fragment>
        )
      })}
    </nav>
  )
}

function today() {
  return new Date().toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long" })
}

export default function AppShell({ children }) {
  const auth = useAuth()
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)

  const publicPage = pathname === "/login" || pathname === "/signup" || pathname === "/logout"
  const signedIn = auth.isAuthenticated && !publicPage
  const place = useMemo(() => readPlace(pathname), [pathname])

  const { data: me } = useSWR(signedIn ? "/api/org/me/" : null, fetcher, { revalidateOnFocus: false })
  const { data: cls } = useClassDetail(signedIn && place.kind === "class" ? place.id : null)

  const legacy = useMemo(() => auth.subjectMemberships || [], [auth.subjectMemberships])
  const options = useMemo(() => switcherOptions(me, legacy), [me, legacy])

  if (publicPage) {
    return <div className="min-h-screen bg-ax-page text-ax-text">{children}</div>
  }

  const area = place.kind === "area" ? (me?.areas || []).find((a) => a.slug === place.slug) || null : null
  const slug = place.kind === "subject" ? place.slug : null
  const hub = slug ? (me?.subjects || []).find((s) => s.slug === slug) : null
  const membership = slug ? legacy.find((m) => m.subject.slug === slug) : null
  const subjectBase = slug ? `/subjects/${slug}` : null
  const canUseQuestionBank = hub?.can_author || QUESTION_BANK_ROLES.includes(membership?.role)
  const canModerate = membership?.role === "head_coordinator"

  // Who you are here, shown with your name at the bottom of the sidebar.
  let access = me?.head_coordinator ? "Head Coordinator" : "Member"
  let current = { key: "home", mark: <Home className="size-4" strokeWidth={1.6} />, title: "My Atlas", detail: "Workspace" }
  const trail = [{ label: "My Atlas", href: "/dashboard" }]

  if (place.kind === "class") {
    if (cls) {
      access = cls.viewer === "teacher" ? "Teacher" : "Student"
      current = {
        key: `class:${cls.id}`,
        mark: subjectMark(cls.course),
        title: cls.viewer === "teacher" ? cls.code : compactSubjectName(cls.course.title),
        detail: cls.viewer === "teacher" ? compactSubjectName(cls.course.title) : `${cls.code}${cls.course.year_level ? ` · Year ${cls.course.year_level}` : ""}`,
      }
      trail.length = 0
      if (cls.can_open_area) trail.push({ label: cls.course.area.name, href: `/areas/${cls.course.area.slug}` })
      trail.push({ label: compactSubjectName(cls.course.title), href: cls.can_open_course ? `/subjects/${cls.course.slug}` : null })
      trail.push({ label: cls.code, href: `/classes/${cls.id}` })
      if (place.tab) trail.push({ label: CLASS_TABS[place.tab] || place.tab })
    }
  } else if (place.kind === "area") {
    if (area) current = { key: `area:${area.slug}`, mark: subjectMark(area), title: area.name, detail: `Subject · ${area.courses.length} ${area.courses.length === 1 ? "course" : "courses"}` }
    trail.push({ label: area?.name || "Subject" })
  } else if (slug) {
    const subject = hub || membership?.subject
    if (hub) {
      access = me?.head_coordinator
        ? "Head Coordinator"
        : hub.can_manage ? "Course coordinator" : hub.can_author ? "Question author" : "Teacher"
    } else if (membership) access = membership.role === "student" ? "Student" : "Teacher"
    const courseName = compactSubjectName(subject?.title || subject?.name || "Course")
    current = {
      key: hub ? `area:${hub.area.slug}` : `subject:${slug}`,
      mark: subjectMark(subject || { slug }),
      title: courseName,
      detail: hub ? `${hub.area.name}${hub.code ? ` · ${hub.code}` : ""}` : subject?.year_level ? `Year ${subject.year_level} course` : "Course",
    }
    if (hub) {
      trail.push({ label: hub.area.name, href: `/areas/${hub.area.slug}` })
      if (hub.stream && !hub.stream.single && hub.stream.id !== hub.area.id) {
        trail.push({ label: hub.stream.name, href: `/areas/${hub.stream.slug}` })
      }
    } else {
      trail.length = 0
    }
    trail.push({ label: hub?.year_level && hub.stream && !hub.stream.single ? `Year ${hub.year_level}` : courseName, href: subjectBase })
    if (place.tab) {
      // Progress lives at /progress/favourites; anything deeper is one saved question.
      const progress = place.tab === "progress"
      const rest = progress && !/\/progress\/favourites\/[^/]+/.test(pathname) ? "" : place.rest
      const tabHref = progress ? `${subjectBase}/progress/favourites` : `${subjectBase}/${place.tab}`
      trail.push({ label: SUBJECT_TABS[place.tab] || place.tab, href: rest ? tabHref : null })
      if (rest && place.tab === "questions") trail.push({ label: `Q${rest}` })
      else if (rest && progress) trail.push({ label: "Saved question" })
      else if (rest === "next" && place.tab === "tags") trail.push({ label: "Next syllabus" })
    }
  } else {
    const page = Object.entries(HOME_PAGES).find(([prefix]) => pathname.startsWith(prefix))
    if (page) trail.push({ label: page[1] })
  }

  return (
    <div className="min-h-screen bg-ax-page text-ax-text">
      <aside
        className={cn(
          "fixed left-0 top-0 z-50 flex h-screen flex-col border-r border-ax-line bg-ax-sidebar transition-[width] duration-200",
          collapsed ? "w-[76px]" : "w-[264px]"
        )}
      >
        <div className={cn("flex h-16 shrink-0 items-center px-5", collapsed && "justify-center px-0")}>
          <Link href="/dashboard" className="flex items-center" aria-label="ACE Atlas home">
            <BrandLockup collapsed={collapsed} />
          </Link>
        </div>

        <div className="pt-3">
          <ContextSwitcher collapsed={collapsed} current={current} options={options} />
        </div>

        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 pb-4 pt-5">
          {place.kind === "class" && <ClassNav cls={cls} place={place} collapsed={collapsed} />}

          {place.kind === "area" && (
            <>
              <NavItem href={`/areas/${place.slug}`} icon={LayoutGrid} label="Overview" active collapsed={collapsed} />
              {area && <NavHeading collapsed={collapsed}>Courses</NavHeading>}
              {area?.courses.map((course) => (
                <NavItem
                  key={course.id}
                  href={`/subjects/${course.slug}`}
                  mark={course.year_level || subjectMark(course)}
                  label={courseInArea(course, area)}
                  collapsed={collapsed}
                />
              ))}
            </>
          )}

          {slug && hub && (
            <>
              <NavItem href={subjectBase} icon={LayoutGrid} label="Overview" active={pathname === subjectBase} collapsed={collapsed} />
              <NavItem href={`${subjectBase}/testing`} icon={SquareCheckBig} label="Practice" active={pathname === `${subjectBase}/testing`} collapsed={collapsed} />
              <NavItem href={`${subjectBase}/test-log`} icon={ClipboardCheck} label="Test log" active={pathname === `${subjectBase}/test-log`} collapsed={collapsed} />
              {hasEssayBank(slug) && <NavItem href={`${subjectBase}/essays`} icon={ScrollText} label="Essays" active={pathname === `${subjectBase}/essays`} collapsed={collapsed} />}
            </>
          )}

          {slug && !hub && (
            <>
              <NavItem href={subjectBase} icon={Home} label="Home" active={pathname === subjectBase} collapsed={collapsed} />
              <NavItem href={`${subjectBase}/practice`} icon={CalendarDays} label="Daily practice" active={pathname === `${subjectBase}/practice`} collapsed={collapsed} />
              <NavItem href={subjectBase} icon={Sprout} label="Development" collapsed={collapsed} disabled />
              <NavItem href={`${subjectBase}/progress/favourites`} icon={BarChart3} label="Progress" active={pathname.startsWith(`${subjectBase}/progress`)} collapsed={collapsed} />
              {hasEssayBank(slug) && <NavItem href={`${subjectBase}/essays`} icon={ScrollText} label="Essays" active={pathname === `${subjectBase}/essays`} collapsed={collapsed} />}
            </>
          )}

          {slug && canUseQuestionBank && (
            <SubjectAuthoringNav base={subjectBase} slug={slug} pathname={pathname} collapsed={collapsed} canModerate={canModerate} />
          )}
          {slug && (hub || canUseQuestionBank) && (
            <SubjectAdminNav
              base={subjectBase}
              pathname={pathname}
              collapsed={collapsed}
              announcements={Boolean(hub)}
              syllabus={canUseQuestionBank}
              costs={canModerate}
            />
          )}
          {slug && canUseQuestionBank && hasBookletSolutions(slug) && (
            <>
              <NavHeading collapsed={collapsed}>LaTeX workflow</NavHeading>
              <NavItem href={`${subjectBase}/booklet-solutions`} icon={FileCode2} label="Booklet solutions" active={pathname === `${subjectBase}/booklet-solutions`} collapsed={collapsed} />
            </>
          )}

          {place.kind === "home" && (
            <>
              <NavItem href="/dashboard" icon={Home} label="My Atlas" active={pathname === "/dashboard"} collapsed={collapsed} />
              {me?.head_coordinator && (
                <NavItem href="/canvas" icon={Link2} label="Canvas" active={pathname === "/canvas"} collapsed={collapsed} />
              )}
              {options.map((section) => (
                <div key={section.title} className="grid gap-0.5">
                  <NavHeading collapsed={collapsed}>{section.title}</NavHeading>
                  {section.items.map((item) => (
                    <NavSubjectItem key={item.key} item={item} collapsed={collapsed} />
                  ))}
                </div>
              ))}
            </>
          )}
        </nav>

        <div className={cn("shrink-0 border-t border-ax-line p-3", collapsed && "px-2")}>
          <AccountDropdown collapsed={collapsed} role={access} />
        </div>
      </aside>

      <div className={cn("min-h-screen transition-[padding] duration-200", collapsed ? "pl-[76px]" : "pl-[264px]")}>
        <header
          className={cn(
            "fixed right-0 top-0 z-40 flex h-16 items-center gap-4 border-b border-ax-line bg-ax-page/90 px-6 backdrop-blur-md transition-[left] duration-200 md:px-8",
            collapsed ? "left-[76px]" : "left-[264px]"
          )}
        >
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            className="-ml-2 flex size-8 shrink-0 items-center justify-center rounded-md text-ax-muted transition-colors hover:bg-ax-raised hover:text-ax-text"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <PanelLeft className="size-[18px]" strokeWidth={1.6} />
          </button>
          <Breadcrumbs trail={trail} />
          {pathname !== "/dashboard" && (
            <span className="ml-auto hidden shrink-0 font-mono text-[12.5px] text-ax-muted xl:block" suppressHydrationWarning>
              {today()}
            </span>
          )}
        </header>
        <main className="min-h-[calc(100vh-64px)] pt-16">{children}</main>
      </div>
    </div>
  )
}
