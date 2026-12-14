// Plain word rules for the "stream" voice pipeline: no model, no browser, fully tested
// (src/lib/tests/voiceStream.test.mjs).

export function words(text) {
  return (
    String(text || "")
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .match(/[a-z0-9']+(?:\.[0-9]+)?/g) || []
  )
}

export function joinText(...parts) {
  return parts
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/ ([,.;:?!])/g, "$1")
    .trim()
}

const FILLERS = new Set("um uh er erm hmm mm mhm yeah yep yes so okay ok right like basically anyway that's thats it all".split(" "))

// The words in `full` that came after `basis` (what a reply was written for). Speech-to-text
// may tidy up the last word it had only half heard ("austral" -> "australian").
// null: the earlier words themselves changed, so the two cannot be compared.
export function tailAfter(basis, full) {
  const a = words(basis)
  const b = words(full)
  if (a.length > b.length) return null
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] === b[i]) continue
    if (i === a.length - 1 && b[i].startsWith(a[i])) continue
    return null
  }
  return b.slice(a.length)
}

// Nothing new was said: the same words, or only "um, yeah, that's it" after them.
export function sameWords(basis, full) {
  const tail = tailAfter(basis, full)
  return tail !== null && tail.length <= 6 && tail.every((word) => FILLERS.has(word))
}

// Words that can turn an explanation round ("the yield... falls", "so x is... minus two"): a reply
// approved before they were heard has to be approved again. Anything else in a short tail
// ("...of ammonia", "...in the market") cannot change much.
const DECISIVE = new Set(
  (
    "no not never none nothing minus negative positive without unless but except actually wait sorry instead increase " +
    "increases increased increasing decrease decreases decreased decreasing rise rises rising rose fall falls falling fell " +
    "higher lower more less left right up down goes maximum minimum max min faster slower bigger smaller gains loses " +
    "zero one two three four five six seven eight nine ten eleven twelve twenty thirty forty fifty hundred thousand half " +
    "what why how because equals equal"
  ).split(" ")
)
const HARMLESS_WORDS = 3

// Can something decided about `basis` stand for `full`?
export function stillStands(basis, full) {
  const tail = tailAfter(basis, full)
  if (tail === null) return false
  return sameWords(basis, full) || (tail.length <= HARMLESS_WORDS && !tail.some((word) => DECISIVE.has(word) || /\d|n't$/.test(word)))
}

// A turn that stops on one of these has not finished.
const CONTINUES = new Set(
  (
    "and so but or because cause then than which that who where when while if as the a an of to for with by from " +
    "into onto is are was were be been equals equal plus minus times over divided multiplied um uh er erm like " +
    "means gives get gets got it its i we you they this these those my your our their what how why also therefore " +
    "thus hence since until unless whereas although though at in on per let lets let's would will can could should"
  ).split(" ")
)

export function soundsUnfinished(text) {
  const list = words(text)
  if (/\b(that'?s (it|all)|i (think|guess)( so)?)$/.test(list.join(" "))) return false
  return CONTINUES.has(list[list.length - 1] || "") || /[,:;\-–—]$/.test(String(text || "").trim())
}

// While they talk: is it time to prepare another reply? `asked`: how many words the last one had seen.
// Short answers: every 3 words. In a long one the last words change less, so the replies are spaced
// out (they cost money, and the turn's allowance has to last to its end), but never asked for where
// nobody stops ("...and the"), and always when a sentence has just ended.
export function worthPreparing(text, asked) {
  const count = words(text).length
  const fresh = count - asked
  if (count < 5 || fresh < 3) return false
  if (count <= 40 || /[.?!]$/.test(String(text).trim())) return true
  return fresh >= (count <= 70 ? 5 : 7) && !soundsUnfinished(text)
}

// How long the student must be quiet (ms) before the tutor may speak.
//   sound  on-device model's probability, from the sound of the voice, that they finished (null: unknown)
//   more   the tutor's reading of the words: true = clearly mid-explanation, false = done (null: unknown)
export function quietNeeded(text, { sound = null, more = null, resumed = false } = {}) {
  const unfinished = soundsUnfinished(text)
  let ms
  if (unfinished) ms = sound !== null && sound < 0.3 ? 2500 : 1500
  else if (more === true) ms = sound !== null && sound >= 0.7 ? 1700 : 2000 // (a wrong guess costs this wait)
  else if (sound === null) ms = more === false ? 600 : 800
  else if (sound >= 0.7) ms = 500
  else if (sound >= 0.3) ms = 800
  else ms = more === false ? 800 : 1600
  return ms + (resumed && more === null ? 250 : 0)
}

const BACKCHANNELS = new Set(
  "mm mmm mhm hm hmm uh um ah oh yeah yep yes ok okay right sure cool huh aha er true alright yup got it i see gotcha".split(" ")
)

// "mm", "yeah, okay", "right": listening noises, not an interruption.
export function isBackchannel(text) {
  const list = words(text)
  return list.length <= 4 && list.every((word) => BACKCHANNELS.has(word))
}

// The tutor's own voice picked up by the microphone: most of the heard words are in what it is
// saying, in the same order.
export function isEcho(heard, speaking) {
  const a = words(heard)
  const b = words(speaking)
  if (!a.length || !b.length) return false
  let at = 0
  let matched = 0
  for (const word of a) {
    const found = b.indexOf(word, at)
    if (found < 0) continue
    matched += 1
    at = found + 1
  }
  return matched / a.length >= 0.6
}

// What the student actually heard of a reply that was cut off.
export function spokenPart(text, fraction) {
  const list = String(text || "").split(/\s+/).filter(Boolean)
  const count = Math.min(list.length, Math.max(0, Math.round(list.length * Math.min(1, Math.max(0, fraction)))))
  return list.slice(0, count).join(" ")
}
