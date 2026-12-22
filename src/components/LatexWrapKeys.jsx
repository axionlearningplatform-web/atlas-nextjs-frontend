"use client"

import { useEffect } from "react"

import { handleWrapKey } from "@/lib/latexWrap"

// Selecting text in any text box and typing $ ( { or [ wraps it, as in Overleaf.
export default function LatexWrapKeys() {
  useEffect(() => {
    document.addEventListener("keydown", handleWrapKey)
    return () => document.removeEventListener("keydown", handleWrapKey)
  }, [])
  return null
}
