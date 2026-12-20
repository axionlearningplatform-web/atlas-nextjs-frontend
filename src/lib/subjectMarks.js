// A short mark for each subject, shown in cards and the sidebar.

const MARKS = {
  "mathematics-extension-2": "Σ",
  "mathematics-extension-1": "∫",
  "mathematics-advanced": "f",
  chemistry: "Ch",
  physics: "Φ",
  economics: "$",
  mathematics: "π",
  "mathematics-year-10": "π",
  biology: "Bi",
}

// Works for a subject area and for a course ("economics-year-11" has the same mark as "economics").
export function subjectMark(subject) {
  const slug = subject?.area?.slug || subject?.slug || ""
  return MARKS[slug] || MARKS[slug.replace(/-year-\d+$/, "")] || subject?.name?.slice(0, 2) || "Ax"
}

// What a subject's card lists: its tracks ("Year 10 Mathematics · Mathematics Advanced · …") when it has
// them, else its years ("Year 12 · Year 11").
export function courseSummary(area) {
  const courses = area?.courses || []
  const streams = [...new Set(courses.map((c) => c.stream?.name).filter((name) => name && name !== area.name))]
  if (streams.length) return streams.map(compactSubjectName).join(" · ")
  return courses.map((c) => yearLabel(c) || c.name).join(" · ")
}

// A course's label inside its subject: "Year 11 Maths Adv", or just the track when it has one course.
export function courseLabel(course) {
  return compactSubjectName(course?.title || course?.name || "")
}

// "Year 12" for a course, or "" when it has no year.
export function yearLabel(course) {
  return course?.year_level ? `Year ${course.year_level}` : ""
}

export function compactSubjectName(name = "") {
  return name
    .replace(/Mathematics Extension 2$/i, "Maths Ext 2")
    .replace(/Mathematics Extension 1$/i, "Maths Ext 1")
    .replace(/Mathematics Advanced$/i, "Maths Adv")
}

// How a course is named inside its subject: "Maths Ext 1 Year 12" when the subject has several tracks,
// otherwise just "Year 12". Used by the side navigation and the subject cards.
export function courseInArea(course, area) {
  return course?.stream && course.stream.name !== area?.name ? courseLabel(course) : yearLabel(course) || course?.name || ""
}
