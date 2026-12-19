"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import useSWR from "swr"
import {
  ArrowLeft,
  BarChart3,
  CalendarDays,
  ChevronsUpDown,
  ClipboardCheck,
  ClipboardList,
  Database,
  FlaskConical,
  Home,
  LayoutGrid,
  LibraryBig,
  Link2,
  Megaphone,
  Menu,
  PenSquare,
  Sparkles,
  Tags,
  Upload,
  Users,
} from "lucide-react"

import AccountDropdown from "@/components/layout/AccountDropdown"
import { useAuth } from "@/components/authProvider"
import { useClassDetail } from "@/components/org/OrgUI"
import fetcher from "@/lib/fetcher"
import { scraperFor } from "@/lib/scrapers"
import { compactSubjectName, courseLabel, courseSummary, subjectMark, yearLabel } from "@/lib/subjectMarks"
import { cn } from "@/lib/utils"

const QUESTION_BANK_ROLES = ["head_coordinator", "teacher_analyst"]

// Where the person is: a class, a course (/subjects/: one year of a subject), a subject with all its
// years (/areas/), or their own home page.
function readPlace(pathname) {
  const classMatch = pathname.match(/^\/classes\/(\d+)(?:\/([^/]+))?/)
  if (classMatch) return { kind: "class", id: classMatch[1], tab: classMatch[2] || "" }
  const areaMatch = pathname.match(/^\/areas\/([^/]+)/)
  if (areaMatch) return { kind: "area", slug: areaMatch[1] }
  const subjectMatch = pathname.match(/^\/subjects\/([^/]+)/)
  if (subjectMatch) return { kind: "subject", slug: subjectMatch[1] }
  return { kind: "home" }
}

function NavItem({ href, icon: Icon, label, active, collapsed, disabled = false, mark }) {
  const content = (
    <span
      className={cn(
        "flex h-11 items-center gap-3 rounded-xl px-4 font-serif text-[16px] font-medium transition-colors",
        collapsed && "justify-center px-0",
        active ? "bg-[#4a2f26] text-[#ffb595]" : "text-[#dac1b7] hover:bg-[#201f1f] hover:text-[#e5e2e1]",
        disabled && "cursor-default opacity-55 hover:bg-transparent"
      )}
      title={collapsed ? label : undefined}
    >
      {mark ? (
        <span className="flex size-5 shrink-0 items-center justify-center text-[13px] font-bold">{mark}</span>
      ) : (
        <Icon className="size-5 shrink-0" />
      )}
      {!collapsed && <span className="truncate">{label}</span>}
    </span>
  )
  if (disabled) return content
  return <Link href={href}>{content}</Link>
}

function NavHeading({ collapsed, children }) {
  if (collapsed) return <div className="mx-auto my-3 h-px w-8 bg-[#2a2118]/80" />
  return <p className="px-4 pb-1 pt-6 text-[11px] font-semibold uppercase tracking-wide text-[#a28c83]">{children}</p>
}

function SwitcherRow({ mark, title, detail, active, onClick }) {
  return (
    <button
      className={cn(
        "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-[#201f1f]",
        active && "bg-[#241b18]"
      )}
      type="button"
      onClick={onClick}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#54433c]/50 bg-[#201f1f] text-[13px] font-bold text-[#ffb595]">
        {mark}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-serif text-[15px] font-semibold text-[#e5e2e1]">{title}</span>
        {detail && <span className="block truncate text-xs text-[#a28c83]">{detail}</span>}
      </span>
    </button>
  )
}

// Bottom-left: what you are looking at, and a menu to move to any other class or subject.
function ContextSwitcher({ collapsed, current, options }) {
  const [open, setOpen] = useState(false)
  const router = useRouter()

  function go(href) {
    setOpen(false)
    router.push(href)
  }

  return (
    <div className="relative border-t border-[#2a2118]/60 p-4">
      {open && (
        <div
          className={cn(
            "absolute z-50 max-h-[420px] overflow-y-auto rounded-2xl border border-[#54433c]/60 bg-[#151515] p-3 shadow-2xl shadow-black/40",
            collapsed ? "bottom-4 left-[76px] w-[300px]" : "bottom-[88px] left-4 w-[300px]"
          )}
        >
          <SwitcherRow mark={<Home className="size-4" />} title="My Axion" detail="All your classes" active={current.key === "home"} onClick={() => go("/dashboard")} />
          {options.map((section) => (
            <div key={section.title}>
              <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-[#a28c83]">{section.title}</p>
              {section.items.map((item) => (
                <SwitcherRow
                  key={item.key}
                  mark={item.mark}
                  title={item.title}
                  detail={item.detail}
                  active={item.key === current.key}
                  onClick={() => go(item.href)}
                />
              ))}
            </div>
          ))}
        </div>
      )}
      <button
        type="button"
        className={cn(
          "flex w-full items-center gap-3 rounded-2xl border border-transparent p-2 text-left transition-colors hover:border-[#54433c]/50 hover:bg-[#201f1f]",
          collapsed && "justify-center"
        )}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[#54433c]/40 bg-[#2b201c] text-base font-bold text-[#ffb595]">
          {current.mark}
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-serif text-[15px] font-semibold text-[#e5e2e1]">{current.title}</span>
              <span className="block truncate text-[10px] font-semibold uppercase tracking-wide text-[#a28c83]">{current.detail}</span>
            </span>
            <ChevronsUpDown className="size-5 text-[#dac1b7]" />
          </>
        )}
      </button>
    </div>
  )
}

function switcherOptions(me, legacy) {
  const sections = []
  const hubs = (me?.areas || []).map((area) => ({
    key: `area:${area.slug}`, href: `/areas/${area.slug}`, mark: subjectMark(area), title: area.name,
    detail: courseSummary(area),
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

function ClassNav({ cls, place, pathname, collapsed }) {
  const base = `/classes/${place.id}`
  if (!cls) return null
  const item = (tab, icon, label) => (
    <NavItem key={tab} href={tab ? `${base}/${tab}` : base} icon={icon} label={label} active={place.tab === tab} collapsed={collapsed} />
  )
  return (
    <>
      {cls.viewer === "teacher"
        ? [
            item("", Home, "Overview"),
            item("students", Users, "Students"),
            item("announcements", Megaphone, "Announcements"),
            item("prescriptions", ClipboardList, "Prescriptions"),
            item("statistics", BarChart3, "Statistics"),
          ]
        : [
            item("", Home, "Overview"),
            item("practice", CalendarDays, "Daily Practice"),
            <NavItem key="development" href={base} icon={Sparkles} label="Development" collapsed={collapsed} disabled />,
            item("progress", BarChart3, "Progress"),
          ]}
      {(cls.can_open_course || cls.can_open_area) && <NavHeading collapsed={collapsed}>Up</NavHeading>}
      {cls.can_open_course && (
        <NavItem href={`/subjects/${cls.course.slug}`} icon={ArrowLeft} label={compactSubjectName(cls.course.title)} collapsed={collapsed} />
      )}
      {cls.can_open_area && (
        <NavItem href={`/areas/${cls.course.area.slug}`} icon={LayoutGrid} label={`All of ${compactSubjectName(cls.course.area.name)}`} collapsed={collapsed} />
      )}
    </>
  )
}

function SubjectAdminNav({ base, slug, pathname, collapsed, canModerate }) {
  return (
    <>
      <NavHeading collapsed={collapsed}>Admin Area</NavHeading>
      <NavItem href={`${base}/create`} icon={PenSquare} label="Creator" active={pathname === `${base}/create`} collapsed={collapsed} />
      {scraperFor(slug) && (
        <NavItem href={`${base}/scrape`} icon={Upload} label="Scrape" active={pathname === `${base}/scrape`} collapsed={collapsed} />
      )}
      <NavItem href={`${base}/questions`} icon={Database} label="Database" active={pathname.startsWith(`${base}/questions`)} collapsed={collapsed} />
      {canModerate && (
        <NavItem href={`${base}/moderation`} icon={ClipboardList} label="Moderation" active={pathname.startsWith(`${base}/moderation`)} collapsed={collapsed} />
      )}
      <NavItem href={`${base}/tags`} icon={Tags} label="Tags" active={pathname === `${base}/tags`} collapsed={collapsed} />
    </>
  )
}

export default function AppShell({ children }) {
  const auth = useAuth()
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)

  const publicPage = pathname === "/login" || pathname === "/signup" || pathname === "/logout"
  const authChoicePage = pathname === "/login" || pathname === "/signup"
  const signedIn = auth.isAuthenticated && !publicPage
  const place = useMemo(() => readPlace(pathname), [pathname])

  const { data: me } = useSWR(signedIn ? "/api/org/me/" : null, fetcher, { revalidateOnFocus: false })
  const { data: cls } = useClassDetail(signedIn && place.kind === "class" ? place.id : null)

  const legacy = useMemo(() => auth.subjectMemberships || [], [auth.subjectMemberships])
  const options = useMemo(() => switcherOptions(me, legacy), [me, legacy])

  if (publicPage) {
    return (
      <div className="min-h-screen bg-[#16130f] text-[#e5e2e1]">
        <TopBar authChoicePage={authChoicePage} publicPage collapsed={false} />
        <main className="pt-16">{children}</main>
      </div>
    )
  }

  const area = place.kind === "area" ? (me?.areas || []).find((a) => a.slug === place.slug) || null : null
  const slug = place.kind === "subject" ? place.slug : null
  const hub = slug ? (me?.subjects || []).find((s) => s.slug === slug) : null
  const membership = slug ? legacy.find((m) => m.subject.slug === slug) : null
  const subjectBase = slug ? `/subjects/${slug}` : null
  const canUseQuestionBank = hub?.can_author || QUESTION_BANK_ROLES.includes(membership?.role)
  const canModerate = membership?.role === "head_coordinator"

  let access = me?.head_coordinator ? "Head Coordinator" : "My Axion"
  let current = { key: "home", mark: <Home className="size-5" />, title: "My Axion", detail: "Home" }
  if (place.kind === "class" && cls) {
    access = cls.viewer === "teacher" ? "Teacher" : "Student"
    current = { key: `class:${cls.id}`, mark: subjectMark(cls.course), title: cls.code, detail: compactSubjectName(cls.course.title) }
  } else if (area) {
    current = { key: `area:${area.slug}`, mark: subjectMark(area), title: compactSubjectName(area.name), detail: "Every year" }
  } else if (slug) {
    const subject = hub || membership?.subject
    if (hub) {
      access = me?.head_coordinator
        ? "Head Coordinator"
        : hub.can_manage ? "Course coordinator" : hub.can_author ? "Question author" : "Teacher"
    } else if (membership) access = membership.role === "student" ? "Student" : "Teacher"
    current = {
      key: hub ? `area:${hub.area.slug}` : `subject:${slug}`,
      mark: subjectMark(subject || { slug }),
      title: compactSubjectName(subject?.title || subject?.name || "Course"),
      detail: hub ? compactSubjectName(hub.area.name) : "Whole course",
    }
  }

  return (
    <div className="min-h-screen bg-[#16130f] text-[#e5e2e1]">
      <aside
        className={cn(
          "fixed left-0 top-0 z-50 flex h-screen flex-col border-r border-[#2a2118]/60 bg-[#131110] transition-all duration-200",
          collapsed ? "w-[88px]" : "w-[280px]"
        )}
      >
        <div className={cn("flex h-16 items-center gap-3 px-4", collapsed && "justify-center")}>
          <button
            className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[#54433c]/40 bg-[#201f1f] text-[#ffb595] transition-colors hover:bg-[#2a211e] active:scale-95"
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label="Toggle sidebar"
          >
            {collapsed ? <Menu className="size-5" /> : <LibraryBig className="size-5" />}
          </button>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate font-serif text-[16px] font-semibold text-[#e5e2e1]">{access}</p>
              <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-[#a28c83]">Current Access</p>
            </div>
          )}
        </div>

        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 pt-4">
          {place.kind === "class" && <ClassNav cls={cls} place={place} pathname={pathname} collapsed={collapsed} />}

          {place.kind === "area" && (
            <>
              <NavItem href={`/areas/${place.slug}`} icon={LayoutGrid} label="Overview" active collapsed={collapsed} />
              {area && <NavHeading collapsed={collapsed}>Courses</NavHeading>}
              {area?.courses.map((course) => (
                <NavItem
                  key={course.id}
                  href={`/subjects/${course.slug}`}
                  mark={course.year_level || subjectMark(course)}
                  label={course.stream && course.stream.name !== area.name ? courseLabel(course) : yearLabel(course) || course.name}
                  collapsed={collapsed}
                />
              ))}
            </>
          )}

          {slug && hub && (
            <>
              <NavItem href={subjectBase} icon={Home} label="Overview" active={pathname === subjectBase} collapsed={collapsed} />
              <NavItem href={`${subjectBase}/announcements`} icon={Megaphone} label="Announcements" active={pathname === `${subjectBase}/announcements`} collapsed={collapsed} />
              <NavItem href={`${subjectBase}/testing`} icon={FlaskConical} label="Testing" active={pathname === `${subjectBase}/testing`} collapsed={collapsed} />
              <NavItem href={`${subjectBase}/test-log`} icon={ClipboardCheck} label="Test log" active={pathname === `${subjectBase}/test-log`} collapsed={collapsed} />
            </>
          )}

          {slug && !hub && (
            <>
              <NavItem href={subjectBase} icon={Home} label="Home" active={pathname === subjectBase} collapsed={collapsed} />
              <NavItem href={`${subjectBase}/practice`} icon={CalendarDays} label="Daily Practice" active={pathname === `${subjectBase}/practice`} collapsed={collapsed} />
              <NavItem href={subjectBase} icon={Sparkles} label="Development" collapsed={collapsed} disabled />
              <NavItem href={`${subjectBase}/progress/favourites`} icon={BarChart3} label="Progress" active={pathname.startsWith(`${subjectBase}/progress`)} collapsed={collapsed} />
            </>
          )}

          {slug && canUseQuestionBank && (
            <SubjectAdminNav base={subjectBase} slug={slug} pathname={pathname} collapsed={collapsed} canModerate={canModerate} />
          )}

          {slug && hub && (
            <>
              <NavHeading collapsed={collapsed}>Up</NavHeading>
              <NavItem href={`/areas/${hub.area.slug}`} icon={ArrowLeft} label={`All of ${compactSubjectName(hub.area.name)}`} collapsed={collapsed} />
            </>
          )}

          {place.kind === "home" && (
            <>
              <NavItem href="/dashboard" icon={Home} label="My Axion" active={pathname === "/dashboard"} collapsed={collapsed} />
              {me?.head_coordinator && (
                <NavItem href="/canvas" icon={Link2} label="Canvas" active={pathname === "/canvas"} collapsed={collapsed} />
              )}
              {options.map((section) => (
                <div key={section.title} className="grid gap-1">
                  <NavHeading collapsed={collapsed}>{section.title}</NavHeading>
                  {section.items.map((item) => (
                    <NavItem key={item.key} href={item.href} mark={item.mark} label={item.title} collapsed={collapsed} />
                  ))}
                </div>
              ))}
            </>
          )}
        </nav>

        <ContextSwitcher collapsed={collapsed} current={current} options={options} />
      </aside>

      <div className={cn("min-h-screen transition-[padding] duration-200", collapsed ? "pl-[88px]" : "pl-[280px]")}>
        <TopBar collapsed={collapsed} />
        <main className="min-h-[calc(100vh-64px)] pt-16">{children}</main>
      </div>
    </div>
  )
}

function TopBar({ authChoicePage = false, publicPage = false, collapsed }) {
  const auth = useAuth()

  return (
    <header
      className={cn(
        "fixed right-0 top-0 z-40 flex h-16 items-center justify-center border-b border-[#2a2118]/60 bg-[#131110] px-8 backdrop-blur",
        publicPage ? "left-0" : collapsed ? "left-[88px]" : "left-[280px]"
      )}
    >
      <Link
        href="/dashboard"
        className="bg-gradient-to-r from-[#e5e2e1] via-[#ffdbc9] to-[#ffb595] bg-[length:180%_100%] bg-clip-text font-serif text-2xl font-semibold tracking-normal text-transparent transition-all duration-500 [background-position:0_0] hover:[background-position:100%_0]"
      >
        Axion
      </Link>

      <div className="absolute right-8 flex items-center gap-4">
        {authChoicePage ? (
          <div className="flex items-center gap-4 text-sm font-medium">
            <Link className="text-[14px] text-[#dac1b7] hover:text-[#ffb595]" href="/login">
              Login
            </Link>
            <Link
              className="rounded-md border border-[#c8864a]/35 px-4 py-1.5 text-[14px] text-[#c8864a] transition-colors hover:bg-[#c8864a]/10"
              href="/signup"
            >
              Sign up
            </Link>
          </div>
        ) : !publicPage && auth.isAuthenticated ? (
          <AccountDropdown />
        ) : null}
      </div>
    </header>
  )
}
