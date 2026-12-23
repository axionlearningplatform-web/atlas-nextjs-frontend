/**
 * Teaching calendar layout: which concept ids sit in which week, and which are still in the tray.
 * Pure helpers, so the moves behind drag and drop can be tested without a browser.
 */

export const TRAY = "tray"
export const weekId = (term, week) => `t${term}w${week}`
export const parseWeek = (id) => {
  const m = /^t(\d+)w(\d+)$/.exec(id)
  return m ? { term: Number(m[1]), week: Number(m[2]) } : null
}

export function buildLayout(data) {
  const layout = { [TRAY]: [] }
  for (let t = 1; t <= data.terms; t++) {
    for (let w = 1; w < data.exam_week; w++) layout[weekId(t, w)] = []
  }
  const placed = data.concepts
    .filter((c) => c.slot && layout[weekId(c.slot.term, c.slot.week)])
    .sort((a, b) => a.slot.position - b.slot.position)
  for (const c of placed) layout[weekId(c.slot.term, c.slot.week)].push(c.id)
  const byId = new Map(data.concepts.map((c) => [c.id, c]))
  for (const key of Object.keys(layout)) if (key !== TRAY) layout[key] = nestedOrder(layout[key], byId)
  const placedIds = new Set(placed.map((c) => c.id))
  layout[TRAY] = data.concepts.filter((c) => !placedIds.has(c.id)).map((c) => c.id)
  return layout
}

export function containerOf(layout, id) {
  if (id in layout) return id
  return Object.keys(layout).find((key) => layout[key].includes(id)) || null
}

function sameList(a = [], b = []) {
  return a.length === b.length && a.every((x, i) => x === b[i])
}

/** The request that turns `before` into `after`: whole weeks that changed, and concepts sent back to the tray. */
export function diffLayouts(before, after) {
  const cells = []
  for (const key of Object.keys(after)) {
    if (key === TRAY || sameList(before[key], after[key])) continue
    cells.push({ ...parseWeek(key), tag_ids: after[key] })
  }
  const wasInTray = new Set(before[TRAY])
  const unplaced = after[TRAY].filter((id) => !wasInTray.has(id))
  return cells.length || unplaced.length ? { cells, unplaced } : null
}

/** Move concepts to the end of a week (or the tray). A week keeps each topic and subtopic together. */
export function moveTo(layout, ids, target, byId) {
  const moving = new Set(ids)
  const next = {}
  for (const key of Object.keys(layout)) next[key] = layout[key].filter((id) => !moving.has(id))
  next[target] = [...next[target], ...ids]
  if (target !== TRAY) next[target] = nestedOrder(next[target], byId)
  return next
}

/** The same concepts with those of one topic, then one subtopic, side by side: the order a week shows them in. */
export function nestedOrder(ids, byId) {
  return groupConcepts(ids.map((id) => byId.get(id)).filter(Boolean), new Set(ids)).flatMap((topic) => topic.toPlace)
}

/**
 * Topic → subtopic → concepts, in the order given. `toPlace` lists the ids that are in `available`:
 * the ones that move when the group is dragged.
 */
export function groupConcepts(concepts, available) {
  const topics = new Map()
  for (const c of concepts) {
    const topicKey = `topic-${c.topic?.id ?? "none"}`
    if (!topics.has(topicKey)) topics.set(topicKey, { key: topicKey, topic: c.topic, subs: new Map(), count: 0, toPlace: [] })
    const topic = topics.get(topicKey)
    const subKey = `${topicKey}-sub-${c.subtopic?.id ?? "none"}`
    if (!topic.subs.has(subKey)) topic.subs.set(subKey, { key: subKey, subtopic: c.subtopic, concepts: [], toPlace: [] })
    const sub = topic.subs.get(subKey)
    sub.concepts.push(c)
    topic.count += 1
    if (available.has(c.id)) {
      sub.toPlace.push(c.id)
      topic.toPlace.push(c.id)
    }
  }
  // Subtopic by subtopic, so a dropped topic lands in the order the tray shows it.
  return [...topics.values()].map((t) => {
    const subs = [...t.subs.values()]
    return { ...t, subs, toPlace: subs.flatMap((s) => s.toPlace) }
  })
}
