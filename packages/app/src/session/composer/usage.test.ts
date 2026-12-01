import { expect, test } from "bun:test"
import type { SessionMessageInfo } from "@opencode/client/promise"
import { formatCost, formatTokens, sessionUsage } from "./usage"

const step = (id: string, cost: number | undefined, input: number, output: number) =>
  ({
    id,
    type: "assistant",
    cost,
    tokens: { input, output, reasoning: 0, cache: { read: 0, write: 0 } },
  }) as unknown as SessionMessageInfo

test("adds up tokens and cost over model steps", () => {
  const usage = sessionUsage([step("a", 0.5, 100, 50), { id: "u", type: "user" } as never, step("b", 0.25, 10, 5)])

  expect(usage).toEqual({ tokens: 165, input: 110, output: 55, cost: 0.75, steps: 2 })
})

test("a step with no price still counts tokens", () => {
  expect(sessionUsage([step("a", undefined, 100, 50)])).toEqual({
    tokens: 150,
    input: 100,
    output: 50,
    cost: 0,
    steps: 1,
  })
})

test("leaves out reverted messages", () => {
  expect(sessionUsage([step("a", 1, 10, 10), step("b", 1, 10, 10)], "b").steps).toBe(1)
})

test("formats numbers", () => {
  expect(formatTokens(950)).toBe("950")
  expect(formatTokens(12_400)).toBe("12K")
  expect(formatTokens(2_500_000)).toBe("2.50M")
  expect(formatCost(0)).toBe("$0")
  expect(formatCost(0.004)).toBe("<$0.01")
  expect(formatCost(1.234)).toBe("$1.23")
})
