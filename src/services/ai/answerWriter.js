// AI answers in the question editor. The server works in the background and is polled, so a slow
// model never meets a request time limit. Nothing is saved: the result goes back to the editor.

const POLL_INTERVAL_MS = 2500
const LIMIT_MS = 30 * 60 * 1000 // the server reports a lost job long before this

/** `write`: "both" | "solution" | "criteria". `parts`: labels, empty for the whole question. */
export async function writeAnswers({ question, write, parts, onStatus = () => {}, signal }) {
  let response
  try {
    response = await fetch("/api/questions/answers/assist", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, write, parts }),
      signal,
    })
  } catch (error) {
    throw error?.name === "AbortError" ? error : new Error("Could not reach the server. Try again.")
  }
  let job = await response.json().catch(() => ({}))
  if (!response.ok || !job.id) {
    throw new Error(typeof job.detail === "string" ? job.detail : "The server could not read this question. Check its fields and try again.")
  }

  const started = Date.now()
  while (job.status === "running") {
    onStatus(job.message || "")
    if (Date.now() - started > LIMIT_MS) throw new Error("This is taking too long. Nothing was changed. Try again.")
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS))
    signal?.throwIfAborted()
    try {
      const poll = await fetch(`/api/questions/answers/assist/${job.id}`, { credentials: "include", cache: "no-store", signal })
      if (poll.ok) job = await poll.json()
      else if (poll.status === 404) job = { status: "failed", error: "This answer was lost. Nothing was changed. Try again." }
    } catch (error) {
      if (error?.name === "AbortError") throw error
      // a dropped connection: keep asking
    }
  }
  if (job.status !== "done") throw new Error(job.error || "Writing the answer failed. Nothing was changed.")
  return job.result
}
