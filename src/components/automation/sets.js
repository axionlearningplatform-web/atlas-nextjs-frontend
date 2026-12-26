// The batch being built, as sets of concepts (app/subjects/[slug]/automation). Pure functions, so the page stays simple.
//
// A set is what the teacher ticked together. With two or more concepts it is "together" by default: one count for
// the whole set, planned as one area, so questions can combine concepts and a small one can be folded in. Switched to
// "each on its own", every concept gets its own count, as separate questions.

export const EMPTY = { sets: [{ id: 1, items: [], together: true, count: null }], active: 1, next: 2 }

const OWN_COUNT = 2

// A suggestion only, until the teacher sets the count: roughly one question for every one or two concepts.
export function autoCount(concepts, most = 20) {
  if (concepts <= 1) return OWN_COUNT
  return Math.min(most, Math.max(2, Math.round(concepts * 0.6)))
}

export function isTogether(set) {
  return set.together && set.items.length > 1
}

export function setCount(set, most) {
  return set.count ?? autoCount(set.items.length, most)
}

export function setTotal(set, most) {
  return isTogether(set) ? setCount(set, most) : set.items.reduce((sum, item) => sum + item.count, 0)
}

export function total(state, most) {
  return state.sets.reduce((sum, set) => sum + setTotal(set, most), 0)
}

/** concept id -> set number (from 1), for the coverage map's ticks and badges. */
export function selection(state) {
  const found = new Map()
  state.sets.forEach((set, index) => set.items.forEach((item) => found.set(item.concept.id, index + 1)))
  return found
}

export function setName(set, number) {
  const places = [...new Set(set.items.map((item) => item.concept.subtopic).filter(Boolean))]
  return places.length === 1 ? places[0] : `Set ${number}`
}

function withoutConcepts(state, ids) {
  const sets = state.sets.map((set) => ({ ...set, items: set.items.filter((item) => !ids.has(item.concept.id)) }))
  return { ...state, sets }
}

function tidy(state) {
  // Empty sets go, except the one being added to; there is always at least one.
  let sets = state.sets.filter((set) => set.items.length || set.id === state.active)
  if (!sets.length) sets = [{ id: state.next, items: [], together: true, count: null }]
  const active = sets.some((set) => set.id === state.active) ? state.active : sets[sets.length - 1].id
  return { ...state, sets, active, next: Math.max(state.next, ...sets.map((set) => set.id + 1)) }
}

function addTo(state, concepts) {
  const sets = state.sets.map((set) =>
    set.id === state.active ? { ...set, items: [...set.items, ...concepts.map((concept) => ({ concept, count: OWN_COUNT }))] } : set,
  )
  return { ...state, sets }
}

/** Tick or untick one concept. A new tick joins the set being added to. */
export function toggleConcept(state, concept) {
  if (selection(state).has(concept.id)) return tidy(withoutConcepts(state, new Set([concept.id])))
  return addTo(state, [concept])
}

/** A subtopic's or topic's box: untick them all if all are ticked, else add the rest to the set being added to. */
export function toggleMany(state, concepts) {
  const chosen = selection(state)
  if (concepts.every((concept) => chosen.has(concept.id))) return tidy(withoutConcepts(state, new Set(concepts.map((c) => c.id))))
  return addTo(state, concepts.filter((concept) => !chosen.has(concept.id)))
}

export function removeConcept(state, id) {
  return tidy(withoutConcepts(state, new Set([id])))
}

export function update(state, setId, change) {
  return { ...state, sets: state.sets.map((set) => (set.id === setId ? { ...set, ...change } : set)) }
}

export function updateItem(state, setId, conceptId, count) {
  return {
    ...state,
    sets: state.sets.map((set) =>
      set.id === setId ? { ...set, items: set.items.map((item) => (item.concept.id === conceptId ? { ...item, count } : item)) } : set,
    ),
  }
}

export function addSet(state) {
  return tidy({ ...state, sets: [...state.sets, { id: state.next, items: [], together: true, count: null }], active: state.next, next: state.next + 1 })
}

export function removeSet(state, setId) {
  return tidy({ ...state, sets: state.sets.filter((set) => set.id !== setId), active: state.active === setId ? -1 : state.active })
}

export function activate(state, setId) {
  return tidy({ ...state, active: setId })
}

/** What the server is asked for: a set together, or one target for each concept on its own. */
export function targets(state, { levels, formats, stimulus }, most) {
  return state.sets.flatMap((set) => {
    if (!set.items.length) return []
    if (isTogether(set)) {
      return [{ concept_ids: set.items.map((item) => item.concept.id), together: true, count: setCount(set, most), levels, formats, stimulus }]
    }
    return set.items.map((item) => ({ concept_ids: [item.concept.id], together: false, count: item.count, levels, formats, stimulus }))
  })
}
