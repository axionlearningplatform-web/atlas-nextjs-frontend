// A short mark for each subject, shown in cards and the sidebar.

const MARKS = {
  "mathematics-extension-2": "Σ",
  "mathematics-extension-1": "∫",
  "mathematics-advanced": "f",
  chemistry: "Ch",
  physics: "Φ",
  economics: "$",
}

// Works for a subject area and for a course ("economics-year-11" has the same mark as "economics").
export function subjectMark(subject) {
  const slug = subject?.area?.slug || subject?.slug || ""
  return MARKS[slug] || MARKS[slug.replace(/-year-\d+$/, "")] || subject?.name?.slice(0, 2) || "Ax"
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
