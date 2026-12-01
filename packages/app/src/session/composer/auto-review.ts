import type { SessionMessageInfo } from "@opencode/client/promise"

/** Starts every message the app sends by itself, so a review is never reviewed again. */
export const AUTO_REVIEW_MARKER = "[auto-review]"

const EDIT_TOOLS = new Set(["edit", "write", "patch", "apply_patch", "multiedit"])

export const AUTO_REVIEW_TEXT = `${AUTO_REVIEW_MARKER} Quality gate. You just changed files. 1) Review your own changes (git diff) for bugs, missing error handling and leftover debug code. 2) Find how this project runs its tests and run them; if there are none, add a few focused tests for what you changed and run them. 3) Fix every failure you caused. 4) Finish with one short line: "Gate: PASSED" or "Gate: FAILED: <reason>", and list anything you could not run.`

/**
 * True when the latest turn edited files, a person (not the gate itself) started it, and the turn has finished. Reverted
 * messages after the boundary do not count.
 */
export function needsAutoReview(messages: readonly SessionMessageInfo[], boundary?: string): boolean {
  const end = boundary ? messages.findIndex((message) => message.id === boundary) : -1
  const visible = messages.slice(0, end === -1 ? messages.length : end)
  const last = visible.findLastIndex((message) => message.type === "user")

  if (last === -1) return false
  const user = visible[last]

  if (user.type !== "user" || user.text.startsWith(AUTO_REVIEW_MARKER)) return false

  return visible
    .slice(last + 1)
    .some(
      (message) =>
        message.type === "assistant" &&
        message.content.some(
          (item) => item.type === "tool" && EDIT_TOOLS.has(item.name) && item.state.status === "completed",
        ),
    )
}
