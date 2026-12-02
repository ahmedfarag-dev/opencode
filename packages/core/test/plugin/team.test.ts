import { describe, expect } from "bun:test"
import { Effect, Types } from "effect"
import { Agent } from "@opencode/core/agent"
import { TeamPlugin } from "@opencode/core/plugin/team"
import { it } from "../lib/effect"
import { host } from "./host"

const run = Effect.fnUntraced(function* () {
  const agents = new Map<string, Types.DeepMutable<Agent.Info>>()

  yield* TeamPlugin.Plugin.effect(
    host({
      agent: {
        get: () => Effect.die("unused agent.get"),
        list: () => Effect.die("unused agent.list"),
        reload: () => Effect.die("unused agent.reload"),
        transform: (callback) => {
          callback({
            list: () => [...agents.values()],
            get: (id) => agents.get(String(id)),
            default: () => {},
            update: (id, update) => {
              const defaults = Agent.Info.default(Agent.ID.make(String(id)))
              const item = agents.get(String(id)) ?? { ...defaults, permissions: [...defaults.permissions] }
              agents.set(String(id), item)
              update(item)
            },
            remove: () => {},
          })
          return Effect.succeed({ dispose: Effect.void })
        },
      },
    }),
  )

  return agents
})

describe("team plugin", () => {
  it.effect("adds designer, coder and tester as sub-agents with their own roles", () =>
    Effect.gen(function* () {
      const agents = yield* run()

      expect([...agents.keys()].sort()).toEqual(["coder", "designer", "tester"])
      for (const agent of agents.values()) expect(agent.mode).toBe("subagent")
      expect(agents.get("designer")?.system).toContain("Designer")
      expect(agents.get("coder")?.system).toContain("Coder")
      expect(agents.get("tester")?.system).toContain("Tester")
    }),
  )

  it.effect("sub-agents cannot ask questions or start further sub-agents", () =>
    Effect.gen(function* () {
      const agents = yield* run()

      for (const agent of agents.values()) {
        const denied = agent.permissions.filter((rule) => rule.effect === "deny").map((rule) => rule.action)
        expect(denied).toContain("question")
        expect(denied).toContain("subagent")
      }
    }),
  )
})
