import assert from "node:assert/strict"
import test from "node:test"

import { lightColour, lightSvg, sizedSvg, themedSvg } from "../svgTheme.js"

test("the ACE graph colours have fixed light partners", () => {
  assert.equal(lightColour("#8D9AC4"), "#304b9c") // aceblue → ACE blue
  assert.equal(lightColour("rgb(99.6%,79.2%,21.2%)"), "#d99a06") // aceyellow (as pdf2svg writes it) → amber
  for (const white of ["#fff", "#ffffff", "white", "rgb(100%,100%,100%)", "rgb(255, 255, 255)"]) assert.equal(lightColour(white), "#1f1d19")
})

test("other colours keep their hue and turn dark enough to read on white", () => {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const [r, , b] = rgb(lightColour("#c6cce3")) // aceblue!55!white: still blue, now dark
  assert.ok(b > r && b < 200)
  const [red, green] = rgb(lightColour("#E5A49B"))
  assert.ok(red > green && red < 200)
  assert.equal(lightColour("currentColor"), "currentColor")
  assert.equal(lightColour("url(#g1)"), "url(#g1)")
})

test("compiled TikZ has every paint converted, ids and links untouched", () => {
  const svg = `<svg><path style="fill:none;stroke:rgb(100%,100%,100%);stroke-width:1" fill="rgb(55.3%,60.4%,76.9%)"/><use xlink:href="#abc123" fill='#fff'/><stop stop-color="#FECA36"/></svg>`
  const out = lightSvg(svg)
  assert.ok(out.includes("stroke:#1f1d19") && out.includes('fill="#304b9c"') && out.includes("fill='#1f1d19'") && out.includes('stop-color="#d99a06"'))
  assert.ok(out.includes('xlink:href="#abc123"'))
})

test("SVGs that already follow the theme only have their chosen colours converted", () => {
  const svg = `<svg><path stroke="var(--diagram-line, #e8e4dc)"/><stop stop-color="#ffffff" stop-opacity="0.3"/><path stroke="#8D9AC4"/></svg>`
  assert.equal(lightSvg(svg), `<svg><path stroke="var(--diagram-line, #e8e4dc)"/><stop stop-color="#ffffff" stop-opacity="0.3"/><path stroke="#304b9c"/></svg>`)
})

test("the dark theme shows the SVG exactly as saved", () => {
  const svg = `<svg><path fill="#fff"/></svg>`
  assert.equal(themedSvg(svg, true), svg)
  assert.equal(themedSvg(svg, false), `<svg><path fill="#1f1d19"/></svg>`)
  assert.equal(themedSvg("", false), "")
})

test("an SVG with only a viewBox gets its size from it", () => {
  assert.equal(sizedSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450" role="img"><g/></svg>'),
    '<svg width="600" height="450" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450" role="img"><g/></svg>')
  const sized = '<svg viewBox="0 0 10 10" width="10" height="10"></svg>'
  assert.equal(sizedSvg(sized), sized)
  assert.match(themedSvg('<svg viewBox="0 0 8 4"></svg>', true), /width="8" height="4"/)
})
