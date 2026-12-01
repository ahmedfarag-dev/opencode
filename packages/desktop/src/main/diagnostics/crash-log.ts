import { app } from "electron"
import { appendFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

const MAX_BYTES = 1_000_000

export function formatCrashEntry(kind: string, detail: unknown, now = new Date()) {
  const text = detail instanceof Error ? (detail.stack ?? `${detail.name}: ${detail.message}`) : safeStringify(detail)

  return `[${now.toISOString()}] ${kind}: ${text}\n`
}

function safeStringify(value: unknown) {
  if (typeof value === "string") return value

  try {
    return JSON.stringify(value) ?? String(value)
  } catch {
    return String(value)
  }
}

/** Appends one entry, keeping the newest half of the file once it passes the size cap. Never throws. */
export function appendCrashLog(file: string, entry: string) {
  try {
    mkdirSync(dirname(file), { recursive: true })
    appendFileSync(file, entry)

    if (statSync(file).size > MAX_BYTES) {
      const text = readFileSync(file, "utf8")

      writeFileSync(file, text.slice(Math.floor(text.length / 2)))
    }
  } catch {
    // The log must never be the thing that crashes the app.
  }
}

/** Longest event-loop stall worth logging: the main process was frozen this long. */
export const STALL_MS = 5000

/**
 * Keeps the main process alive through stray errors and records what happened in `crash.log` under the app's data
 * folder, so a bug report has something to attach. Also logs renderer and helper-process crashes and long main-process
 * stalls. Recovery windows for a crashed or hung page already exist; this adds the missing main-process safety net.
 */
export function installCrashLog() {
  const file = join(app.getPath("userData"), "logs", "crash.log")
  const log = (kind: string, detail: unknown) => appendCrashLog(file, formatCrashEntry(kind, detail))

  process.on("uncaughtException", (error) => log("uncaughtException", error))
  process.on("unhandledRejection", (reason) => log("unhandledRejection", reason))
  app.on("render-process-gone", (_event, contents, details) =>
    log("render-process-gone", { url: contents.getURL(), reason: details.reason, exitCode: details.exitCode }),
  )
  app.on("child-process-gone", (_event, details) =>
    log("child-process-gone", { type: details.type, reason: details.reason, exitCode: details.exitCode }),
  )

  let last = Date.now()
  const timer = setInterval(() => {
    const now = Date.now()

    if (now - last > STALL_MS) log("main-process-stall", `event loop blocked for ${now - last - 1000}ms`)
    last = now
  }, 1000)

  timer.unref()

  return file
}
