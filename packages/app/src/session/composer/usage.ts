import type { SessionMessageInfo } from "@opencode/client/promise"

export type SessionUsage = {
  /** Input plus output plus reasoning plus cache tokens, across every model step in the session. */
  tokens: number
  input: number
  output: number
  /** USD, as the server priced each step from the model's price table. 0 when no model had a price. */
  cost: number
  steps: number
}

/** Adds up what the session's model steps and compactions used. Reverted messages after the boundary are left out. */
export function sessionUsage(messages: readonly SessionMessageInfo[], boundary?: string): SessionUsage {
  const end = boundary ? messages.findIndex((message) => message.id === boundary) : -1
  const total: SessionUsage = { tokens: 0, input: 0, output: 0, cost: 0, steps: 0 }

  for (const message of messages.slice(0, end === -1 ? messages.length : end)) {
    if (message.type !== "assistant" && message.type !== "compaction") continue
    const tokens = "tokens" in message ? message.tokens : undefined
    const cost = "cost" in message ? message.cost : undefined

    if (tokens) {
      total.input += tokens.input
      total.output += tokens.output
      total.tokens += tokens.input + tokens.output + tokens.reasoning + tokens.cache.read + tokens.cache.write
    }

    if (cost) total.cost += cost
    if (message.type === "assistant" && (tokens || cost)) total.steps += 1
  }

  return total
}

export function formatTokens(value: number) {
  if (value < 1000) return String(Math.round(value))
  if (value < 1_000_000) return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0)}K`

  return `${(value / 1_000_000).toFixed(2)}M`
}

export function formatCost(value: number) {
  if (value <= 0) return "$0"
  if (value < 0.01) return "<$0.01"

  return `$${value.toFixed(value < 10 ? 2 : 1)}`
}
