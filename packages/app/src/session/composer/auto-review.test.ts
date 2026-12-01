import { expect, test } from "bun:test"
import type { SessionMessageInfo } from "@opencode/client/promise"
import { AUTO_REVIEW_MARKER, needsAutoReview } from "./auto-review"

const user = (id: string, text: string) => ({ id, type: "user", text }) as unknown as SessionMessageInfo
const assistant = (id: string, tool?: string, status = "completed") =>
  ({
    id,
    type: "assistant",
    content: tool ? [{ type: "tool", name: tool, state: { status } }] : [{ type: "text", text: "hi" }],
  }) as unknown as SessionMessageInfo

test("reviews a turn that edited files", () => {
  expect(needsAutoReview([user("1", "build it"), assistant("2", "write")])).toBe(true)
})

test("skips a turn with no edits or only failed edits", () => {
  expect(needsAutoReview([user("1", "hi"), assistant("2")])).toBe(false)
  expect(needsAutoReview([user("1", "hi"), assistant("2", "edit", "error")])).toBe(false)
  expect(needsAutoReview([])).toBe(false)
})

test("never reviews its own review turn", () => {
  expect(needsAutoReview([user("1", `${AUTO_REVIEW_MARKER} gate`), assistant("2", "edit")])).toBe(false)
})

test("ignores edits after a revert boundary", () => {
  expect(needsAutoReview([user("1", "go"), assistant("2", "edit")], "2")).toBe(false)
})
