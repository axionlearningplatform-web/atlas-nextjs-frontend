// Which /api/org/ paths the website may call, and how. Anything else is refused before it reaches Django.

const RULES = [
  ["GET", /^me$/],
  ["GET", /^subjects\/[a-z0-9-]{1,100}$/],
  ["GET", /^areas\/[a-z0-9-]{1,100}$/],
  ["GET", /^classes\/\d+(\/(members|statistics|prescriptions))?$/],
  ["POST", /^classes\/\d+\/members(\/\d+\/remove)?$/],
  ["GET", /^announcements$/],
  ["POST", /^announcements$/],
  ["PATCH", /^announcements\/\d+$/],
]

export function orgPathAllowed(method, path) {
  return RULES.some(([allowed, pattern]) => allowed === method && pattern.test(path))
}

// Only a page on this website: never another site, and never a protocol-relative "//host" address.
export function safeDestination(value) {
  return typeof value === "string" && /^\/(classes\/\d+|dashboard)$/.test(value) ? value : "/dashboard"
}
