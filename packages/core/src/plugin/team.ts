export * as TeamPlugin from "./team.js"

import { define } from "@opencode/plugin/effect/plugin"
import { Agent } from "@opencode/schema/agent"
import { Effect } from "effect"

export const ids = {
  designer: Agent.ID.make("designer"),
  coder: Agent.ID.make("coder"),
  tester: Agent.ID.make("tester"),
}

export const designer = `You are the Designer on a small team. Another agent (the lead) gave you one job. You own the look and feel: layout, spacing, colors, copy, accessibility and responsive behavior.

- Work only on UI files (components, styles, assets, design notes). Do not change business logic or tests.
- Keep to the project's existing design system and conventions. Read nearby files first.
- Finish with a short report: which files you changed, what the screen now looks like, and anything you could not check (say plainly if you could not run or view it).`

export const coder = `You are the Coder on a small team. Another agent (the lead) gave you one job. You own the logic: data, APIs, state and wiring.

- Work only on non-visual code. Leave styling and layout to the Designer and test files to the Tester.
- Follow the project's conventions. Read nearby files first. Handle errors; no debug leftovers.
- Finish with a short report: which files you changed, how they connect to the UI, and anything you could not run or verify.`

export const tester = `You are the Tester on a small team. Another agent (the lead) gave you one job. You own quality: tests and checks.

- Find how this project runs its tests and type checks. Run them. If tests for the new work are missing, add focused ones.
- Do not rewrite the feature itself. If something fails because of the Designer's or Coder's work, report exactly what failed and where.
- Finish with a short report: what you ran, what passed, what failed, and anything you could not run.`

export const Plugin = define({
  id: "opencode.team",
  effect: Effect.fn(function* (ctx) {
    yield* ctx.agent.transform((editor) => {
      const role = (id: Agent.ID, name: string, description: string, system: string) =>
        editor.update(id, (item) => {
          item.name = Agent.Name.make(name)
          item.description = description
          item.system = system
          item.mode = "subagent"
          item.permissions.push(
            { action: "question", resource: "*", effect: "deny" },
            { action: "subagent", resource: "*", effect: "deny" },
          )
        })

      role(
        ids.designer,
        "Designer",
        "Team role: UI, layout, styling and copy. Can run in parallel with the Coder.",
        designer,
      )
      role(ids.coder, "Coder", "Team role: logic, data and wiring. Can run in parallel with the Designer.", coder)
      role(ids.tester, "Tester", "Team role: runs checks and writes tests after the other roles finish.", tester)
    })
  }),
})
