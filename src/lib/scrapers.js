/**
 * Which scraping workflow each subject has (the server has the same list in questions/scrapers.py).
 * A subject that is not listed has no Scrape tab. To give one its own workflow, name it here and draw
 * it in app/subjects/[slug]/scrape/page.jsx.
 */
export const ACE_BOOKLET = "ace-booklet"

const SCRAPERS = {
  "mathematics-extension-1": ACE_BOOKLET,
  "mathematics-extension-2": ACE_BOOKLET,
}

export const scraperFor = (slug) => SCRAPERS[slug] || null
