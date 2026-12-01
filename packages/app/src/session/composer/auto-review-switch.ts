import { createSignal } from "solid-js"

const KEY = "autoReview"

function read() {
  try {
    return globalThis.localStorage?.getItem(KEY) === "1"
  } catch {
    return false
  }
}

/** The quality gate switch. Off by default; the choice is kept on this device. */
export function createAutoReviewSwitch() {
  const [enabled, setEnabled] = createSignal(read())

  return {
    enabled,
    toggle() {
      const next = !enabled()

      setEnabled(next)

      try {
        globalThis.localStorage?.setItem(KEY, next ? "1" : "0")
      } catch {
        // Storage can be unavailable; the switch still works for this session.
      }
    },
  }
}
