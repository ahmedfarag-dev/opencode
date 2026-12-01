import { describe, expect, test } from "bun:test"
import { mkdtempSync, readFileSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

// `electron` is not importable under bun, so the module's pure helpers are tested through a stub.
import { mock } from "bun:test"

mock.module("electron", () => ({ app: { getPath: () => tmpdir(), on: () => {} } }))

const { appendCrashLog, formatCrashEntry } = await import("./crash-log")

describe("crash log", () => {
  test("formats errors with their stack and plain values as text", () => {
    const at = new Date("2026-01-02T03:04:05.000Z")

    expect(formatCrashEntry("uncaughtException", new Error("boom"), at)).toContain(
      "[2026-01-02T03:04:05.000Z] uncaughtException: Error: boom",
    )
    expect(formatCrashEntry("x", { a: 1 }, at)).toBe('[2026-01-02T03:04:05.000Z] x: {"a":1}\n')
  })

  test("appends and trims a file that grows past the cap", () => {
    const file = join(mkdtempSync(join(tmpdir(), "crash-")), "logs", "crash.log")

    appendCrashLog(file, "first\n")
    appendCrashLog(file, "second\n")
    expect(readFileSync(file, "utf8")).toBe("first\nsecond\n")

    appendCrashLog(file, "x".repeat(1_100_000))
    expect(statSync(file).size).toBeLessThan(700_000)
  })

  test("never throws on an unwritable path", () => {
    expect(() => appendCrashLog("/proc/nope/crash.log", "x")).not.toThrow()
  })
})
