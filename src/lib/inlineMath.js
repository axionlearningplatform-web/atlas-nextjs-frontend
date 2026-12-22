// Splits short text (micro-skill names, descriptions) into plain text and inline maths.
// $...$ and \(...\) are maths. The $ rules follow Pandoc so money still reads as money:
// an opening $ must be followed by a non-space, a closing $ must follow a non-space and
// must not be followed by a digit ("$5 and $10" stays text). \$ is a literal dollar sign.

export function splitInlineMath(value) {
  const text = String(value ?? "")
  const parts = []
  let plain = ""
  let i = 0

  const pushPlain = () => {
    if (plain) parts.push({ type: "text", value: plain })
    plain = ""
  }

  while (i < text.length) {
    const ch = text[i]
    if (ch === "\\" && text[i + 1] === "$") {
      plain += "$"
      i += 2
      continue
    }
    if (ch === "\\" && text[i + 1] === "(") {
      const close = text.indexOf("\\)", i + 2)
      if (close > i + 2) {
        pushPlain()
        parts.push({ type: "math", value: text.slice(i + 2, close).trim() })
        i = close + 2
        continue
      }
    }
    if (ch === "$" && text[i + 1] !== "$" && text[i + 1] && !/\s/.test(text[i + 1])) {
      const close = findClosingDollar(text, i + 1)
      if (close !== -1) {
        pushPlain()
        parts.push({ type: "math", value: text.slice(i + 1, close) })
        i = close + 1
        continue
      }
    }
    plain += ch
    i += 1
  }
  pushPlain()
  return parts
}

function findClosingDollar(text, from) {
  for (let j = from; j < text.length; j += 1) {
    if (text[j] === "\\") {
      j += 1
      continue
    }
    if (text[j] !== "$") continue
    if (/\s/.test(text[j - 1]) || /\d/.test(text[j + 1] || "")) continue
    return j
  }
  return -1
}

export function hasInlineMath(value) {
  return splitInlineMath(value).some((part) => part.type === "math")
}
