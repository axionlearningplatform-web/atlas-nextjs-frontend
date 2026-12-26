/**
 * Which scraping workflow each subject has (the server has the same list in questions/scrapers.py).
 * A subject that is not listed has no Scrape tab. To give one its own workflow, name it here and draw
 * it in app/subjects/[slug]/scrape/page.jsx.
 */
export const ACE_BOOKLET = "ace-booklet"
// A past HSC or trial paper as a PDF. Its essays go to the subject's essay bank.
export const PAPER_PDF = "paper-pdf"

const SCRAPERS = {
  "mathematics-year-10": ACE_BOOKLET,
  "mathematics-advanced-year-11": ACE_BOOKLET,
  "mathematics-advanced": ACE_BOOKLET,
  "mathematics-extension-1-year-11": ACE_BOOKLET,
  "mathematics-extension-1": ACE_BOOKLET,
  "mathematics-extension-2": ACE_BOOKLET,
  economics: PAPER_PDF,
  "economics-year-11": PAPER_PDF,
}

export const scraperFor = (slug) => SCRAPERS[slug] || null

/** Subjects with an essay bank (a tab after Test log). */
export const hasEssayBank = (slug) => SCRAPERS[slug] === PAPER_PDF

/** Maths subjects: worked solutions written into an ACE LaTeX booklet (the LaTeX workflow tab). */
export const hasBookletSolutions = (slug) => SCRAPERS[slug] === ACE_BOOKLET

/** Year 12 Economics: new ACE questions written and checked by AI (the Automation tab, below Moderation). */
export const hasAutomation = (slug) => slug === "economics"
