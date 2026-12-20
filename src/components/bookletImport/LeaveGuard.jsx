"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"

/**
 * While `dirty`, leaving asks first: links anywhere on the page (sidebar, breadcrumbs, buttons that call
 * `leave`) open the dialog, and closing or reloading the tab gets the browser's own warning.
 * Returns `leave(href)` and the dialog to render.
 */
export function useLeaveGuard({ dirty, listed, onSave }) {
  const router = useRouter()
  const [pending, setPending] = useState(null) // href waiting for an answer
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const dirtyRef = useRef(dirty)
  useEffect(() => {
    dirtyRef.current = dirty
  })

  useEffect(() => {
    function beforeUnload(event) {
      if (!dirtyRef.current) return
      event.preventDefault()
      event.returnValue = ""
    }
    // Capture phase, so Next's own link handling never sees the click while there is unsaved work.
    function click(event) {
      if (!dirtyRef.current || event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const anchor = event.target.closest?.("a[href]")
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return
      const url = new URL(anchor.href, window.location.href)
      if (url.origin !== window.location.origin) return
      if (url.pathname === window.location.pathname && url.search === window.location.search) return
      event.preventDefault()
      event.stopPropagation()
      setError("")
      setPending(url.pathname + url.search + url.hash)
    }
    window.addEventListener("beforeunload", beforeUnload)
    document.addEventListener("click", click, true)
    return () => {
      window.removeEventListener("beforeunload", beforeUnload)
      document.removeEventListener("click", click, true)
    }
  }, [])

  function go(href) {
    dirtyRef.current = false
    setPending(null)
    router.push(href)
  }

  function leave(href) {
    if (dirtyRef.current) {
      setError("")
      setPending(href)
    } else go(href)
  }

  async function saveAndLeave() {
    setSaving(true)
    setError("")
    const ok = await onSave()
    setSaving(false)
    if (ok) go(pending)
    else setError("It could not be saved. Try again, or leave without saving.")
  }

  // On the body: the page's entrance animation leaves a transform that would trap a fixed overlay.
  const dialog = pending && createPortal(
    <div className="ax-fade fixed inset-0 z-[80] flex items-center justify-center bg-black/55 px-6" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !saving && setPending(null)}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="leave-title" className="w-full max-w-md rounded-2xl border border-[#2E2C26] bg-[#1F1D19] p-6 shadow-2xl shadow-black/50">
        <p id="leave-title" className="text-[17px] font-semibold text-[#ECE8DF]">Save this scrape before leaving?</p>
        <p className="mt-1.5 text-[13.5px] text-[#8C877A]">
          {listed ? "Your latest selections and decisions are not saved yet." : "Unsaved scrapes are not listed, so you could not come back to this one."}
        </p>
        {error && <p className="mt-3 text-[13px] text-[#E5A49B]" role="alert">{error}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" disabled={saving} onClick={() => setPending(null)} className="h-10 rounded-xl px-4 text-[13.5px] text-[#ADA898] hover:text-[#ECE8DF]">
            Stay
          </button>
          <button type="button" disabled={saving} onClick={() => go(pending)} className="h-10 rounded-xl border border-[#433F37] px-4 text-[13.5px] text-[#ADA898] hover:border-[#5A554B] hover:text-[#ECE8DF]">
            Leave without saving
          </button>
          <button type="button" disabled={saving} onClick={saveAndLeave} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#ECE8DF] bg-[#ECE8DF] px-4 text-[13.5px] font-medium text-[#1B1A16] hover:bg-[#F7F4EE] disabled:opacity-60">
            {saving && <Loader2 className="size-4 animate-spin" />} Save and leave
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )

  return { leave, dialog }
}
