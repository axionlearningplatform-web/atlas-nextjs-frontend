// Editing the preview tree of a tag list import before the tags are created.
// A path is [topic], [topic, subtopic] or [topic, subtopic, concept] (indexes).

const CHILDREN = ["subtopics", "concepts"]

function update(nodes, path, change, depth = 0) {
  const [index, ...rest] = path
  return nodes.flatMap((node, i) => {
    if (i !== index) return [node]
    if (!rest.length) return change(node)
    const key = CHILDREN[depth]
    return [{ ...node, [key]: update(node[key] || [], rest, change, depth + 1) }]
  })
}

export function removeNode(topics, path) {
  return update(topics, path, () => [])
}

function asNew(node, depth) {
  const key = CHILDREN[depth]
  const next = { ...node, exists: false, id: null }
  if (key && node[key]) next[key] = node[key].map((child) => asNew(child, depth + 1))
  return next
}

// A renamed tag counts as new, and so does everything under it; the server checks the names
// against the subject's tags again when the tags are created.
export function renameNode(topics, path, name) {
  return update(topics, path, (node) => {
    const trimmed = String(name || "").trim()
    if (!trimmed || trimmed === node.name) return [node]
    return [{ ...asNew(node, path.length - 1), name: trimmed, edited: true }]
  })
}

export function newCounts(topics) {
  const counts = { 1: 0, 2: 0, 3: 0 }
  for (const topic of topics || []) {
    if (!topic.exists) counts[1] += 1
    for (const sub of topic.subtopics || []) {
      if (!sub.exists) counts[2] += 1
      for (const concept of sub.concepts || []) if (!concept.exists) counts[3] += 1
    }
  }
  return counts
}

export function totalCounts(topics) {
  const subtopics = (topics || []).flatMap((topic) => topic.subtopics || [])
  return { 1: (topics || []).length, 2: subtopics.length, 3: subtopics.flatMap((sub) => sub.concepts || []).length }
}

// USD. Small amounts keep their digits ("$0.0006"), so a fraction of a cent is still readable.
export function formatCost(usd) {
  const value = Number(usd || 0)
  if (!value) return "$0.00"
  if (value < 0.01) return `$${value.toPrecision(2).replace(/0+$/, "")}`
  return `$${value.toFixed(2)}`
}
