import { cssColour, themedSvg, useDarkTheme } from "@/lib/theme"

/**
 * SVG source that the server has not sanitised yet (a teacher can type it). As an image it can neither
 * run scripts nor load anything; inline it could.
 */
export function SvgSourcePreview({ svg, alt = "Diagram" }) {
  const dark = useDarkTheme()
  // An <img> is its own document: the page's --diagram colours are filled in here.
  const shown = themedSvg(String(svg || ""), dark).replace(/var\(\s*(--diagram-[a-z-]+)\s*(?:,\s*([^)]+))?\)/g, (all, name, fallback) => cssColour(name, fallback || "currentColor"))
  const source = /<svg[^>]*\sxmlns=/.test(shown) ? shown : shown.replace(/<svg/, '<svg xmlns="http://www.w3.org/2000/svg"')
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt || "Diagram"} className="mx-auto my-3 h-auto max-h-[320px] w-full object-contain" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`} />
  )
}
