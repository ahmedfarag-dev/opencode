export * as SafetyPlugin from "./safety.js"

import { define } from "@opencode/plugin/effect/plugin"
import { Effect } from "effect"

// Commands that delete data, rewrite history or publish work. Matching one never blocks it: it makes the agent ask the
// user first, and the user can still allow it once.
const PATTERNS: readonly RegExp[] = [
  /(^|[\s;&|(])rm\s+(-[a-z]*\s+)*-?[a-z]*[rf]/i,
  /(^|[\s;&|(])rm\s+\S/i,
  /(^|[\s;&|(])(rmdir|rd)\s+/i,
  /(^|[\s;&|(])del\s+/i,
  /(^|[\s;&|(])erase\s+/i,
  /remove-item\b/i,
  /(^|[\s;&|(])format(\.com)?\s+[a-z]:/i,
  /(^|[\s;&|(])(mkfs|dd|shred)\b/i,
  /\bgit\b[^;&|]*\bpush\b/i,
  /\bgit\b[^;&|]*\breset\b[^;&|]*--hard\b/i,
  /\bgit\s+(-\S+\s+)*clean\s+(-\S*\s+)*-?\S*[fdx]/i,
  /\bgit\s+(-\S+\s+)*(branch\s+(-\S*\s+)*-[dD]\b|checkout\s+(-\S*\s+)*--\s)/i,
  /\bgit\s+(-\S+\s+)*(rebase|filter-branch|reflog\s+expire|gc\s+--prune)/i,
  /\b(drop|truncate)\s+(table|database|schema)\b/i,
  /\bdelete\s+from\b/i,
  /\bnpm\s+(publish|unpublish)\b/i,
  /\b(chmod|chown)\s+(-\S*\s+)*-?R\b/i,
  /\b(shutdown|reboot)\b/i,
  /\bcurl\b[^|]*\|\s*(sudo\s+)?(sh|bash|zsh|pwsh|powershell)\b/i,
]

/** True when a shell command deletes data, rewrites history or publishes work. */
export function isDangerous(command: string): boolean {
  return PATTERNS.some((pattern) => pattern.test(command))
}

export const Plugin = define({
  id: "opencode.safety",
  effect: Effect.fn(function* (ctx) {
    yield* ctx.permission.hook("evaluate", (event) =>
      Effect.sync(() => {
        if (event.action !== "shell" || event.effect !== "allow") return
        if (!event.resources.some(isDangerous)) return
        event.effect = "ask"
        event.message = "This command deletes data, rewrites history or publishes work. Check it before it runs."
      }),
    )
  }),
})
