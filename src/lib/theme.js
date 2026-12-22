"use client"

import { useSyncExternalStore } from "react"

// ─────────────────────────────────────────────────────────────────────────────
// Which theme is showing. next-themes puts "dark" or "light" on <html>; canvases and baked SVGs
// follow that class, so they switch the moment the menu (or the system) does.
// ─────────────────────────────────────────────────────────────────────────────
function subscribe(onChange) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
  return () => observer.disconnect()
}

const isDark = () => document.documentElement.classList.contains("dark")

export function useDarkTheme() {
  return useSyncExternalStore(subscribe, isDark, () => true)
}

/** A colour variable from globals.css (e.g. "--ink"), for canvases that cannot use CSS. */
export function cssColour(name, fallback) {
  if (typeof window === "undefined") return fallback
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

export { lightColour, lightSvg, themedSvg } from "@/lib/svgTheme"
