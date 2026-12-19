// Which /api/org/ paths the website may call, and how. Anything else is refused before it reaches Django.

const RULES = [
  ["GET", /^me$/],
  ["GET", /^subjects\/[a-z0-9-]{1,100}(\/(students|people|tests|tests\/\d+))?$/],
  ["POST", /^subjects\/[a-z0-9-]{1,100}\/tests(\/\d+\/(note|remove))?$/],
  ["POST", /^subjects\/[a-z0-9-]{1,100}\/(classes|students\/\d+\/remove)$/],
  ["GET", /^areas\/[a-z0-9-]{1,100}$/],
  ["GET", /^classes\/\d+(\/(members|statistics|prescriptions|course-students))?$/],
  ["POST", /^classes\/\d+\/members(\/\d+\/remove)?$/],
  ["GET", /^announcements$/],
  ["POST", /^announcements$/],
  ["PATCH", /^announcements\/\d+$/],
  // Canvas setup (Head Coordinators): forwarded to Django /api/lti/canvas/
  ["GET", /^canvas$/],
  ["POST", /^canvas\/(connect|courses\/\d+(\/sync)?)$/],
]

/** Django path for an allowed website path: canvas/... lives under /api/lti/, everything else under /api/org/. */
export function djangoPath(path) {
  return path === "canvas" || path.startsWith("canvas/") ? `lti/${path}/` : `org/${path}/`
}

export function orgPathAllowed(method, path) {
  return RULES.some(([allowed, pattern]) => allowed === method && pattern.test(path))
}

// Only a page on this website: never another site, and never a protocol-relative "//host" address.
export function safeDestination(value) {
  return typeof value === "string" && /^\/(classes\/\d+|subjects\/[a-z0-9-]{1,100}|dashboard)$/.test(value) ? value : "/dashboard"
}
