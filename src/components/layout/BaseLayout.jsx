"use client"

import LatexWrapKeys from "@/components/LatexWrapKeys"

import AppShell from "./AppShell"


export default function BaseLayout({ children }) {
  return (
    <AppShell>
      <LatexWrapKeys />
      {children}
    </AppShell>
  )
}
