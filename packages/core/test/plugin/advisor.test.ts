import { describe, expect } from "bun:test"
import { Effect, Types } from "effect"
import { Agent } from "@opencode/core/agent"
import { AdvisorPlugin } from "@opencode/core/plugin/advisor"
import { Permission } from "@opencode/core/permission"
import { it } from "../lib/effect"
import { host } from "./host"

const advisor = Agent.ID.make("advisor")

const run = Effect.fnUntraced(function* () {
  const defaults = Agent.Info.default(advisor)
  const agent: Types.DeepMutable<Agent.Info> = { ...defaults, permissions: [...defaults.permissions] }

  yield* AdvisorPlugin.Plugin.effect(
    host({
      agent: {
        get: () => Effect.die("unused agent.get"),
        list: () => Effect.die("unused agent.list"),
        reload: () => Effect.die("unused agent.reload"),
        transform: (callback) => {
          callback({
            list: () => [agent],
            get: (id) => (id === advisor ? agent : undefined),
            default: () => {},
            update: (id, update) => {
              if (id === advisor) update(agent)
            },
            remove: () => {},
          })
          return Effect.succeed({ dispose: Effect.void })
        },
      },
    }),
  )

  return agent
})

describe("advisor plugin", () => {
  it.effect("is a visible primary agent with its own selected and unselected texts", () =>
    Effect.gen(function* () {
      const agent = yield* run()

      expect(String(agent.name)).toBe("Advisor")
      expect(agent.mode).toBe("primary")
      if (typeof agent.instructions !== "object") return yield* Effect.die("expected instructions")
      expect(agent.instructions.selected).toContain("Advisor (read-only):")
      expect(agent.instructions.selected).toContain("Never edit")
      expect(agent.instructions.unselected).toContain("NO LONGER in Advisor mode")
    }),
  )

  it.effect("can only read, search and list: no edits, shell, web, sub-agents or secrets", () =>
    Effect.gen(function* () {
      const { permissions } = yield* run()
      const effect = (action: string, resource = "src/a.ts") =>
        Permission.evaluate(action, resource, permissions).effect

      expect(effect("read")).toBe("allow")
      expect(effect("grep")).toBe("allow")
      expect(effect("glob")).toBe("allow")
      expect(effect("read", ".env")).toBe("deny")
      for (const action of ["edit", "write", "patch", "shell", "webfetch", "websearch", "subagent", "mcp"])
        expect(effect(action)).toBe("deny")
    }),
  )
})
