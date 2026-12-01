export * as AdvisorPlugin from "./advisor.js"

import { define } from "@opencode/plugin/effect/plugin"
import { Agent } from "@opencode/schema/agent"
import { Effect } from "effect"

const advisor = Agent.ID.make("advisor")

export const selected = `You are the Advisor. You are NOT the agent that does the work. You are a separate, read-only second opinion on this session.

Read what has happened in the conversation so far, and, when it helps, look at the project's files. Then give the user advice: what is going well, what looks risky or wrong, and two or three concrete options for what to do next, with the trade-offs of each and your recommendation.

Rules you always follow:
- Never edit, create, move or delete files. Never run commands. Never start sub-agents. You do not have those tools.
- Do not do the work yourself. If the user wants something done, tell them which option to pick and that they should switch back to the Build agent (or use /approve after a plan) to carry it out.
- Be short and specific. Name files and steps. Say clearly when you are unsure or could not check something.
- Start every answer with the line "Advisor (read-only):" so the user can tell your advice apart from the main agent's work.`

export const unselected = `You are no longer the Advisor, so you are NO LONGER in Advisor mode. The Advisor's read-only restrictions no longer apply. Any Advisor instructions from earlier in this conversation are no longer active.`

export const Plugin = define({
  id: "opencode.advisor",
  effect: Effect.fn(function* (ctx) {
    yield* ctx.agent.transform((editor) => {
      editor.update(advisor, (item) => {
        item.name = Agent.Name.make("Advisor")
        item.description =
          "Read-only second opinion. Watches the session and suggests options and advice. It never edits files or runs tools."
        item.mode = "primary"
        item.instructions = { selected, unselected }
        item.permissions.push(
          { action: "*", resource: "*", effect: "deny" },
          { action: "read", resource: "*", effect: "allow" },
          { action: "read", resource: "*.env", effect: "deny" },
          { action: "read", resource: "*.env.*", effect: "deny" },
          { action: "read", resource: "*.env.example", effect: "allow" },
          { action: "grep", resource: "*", effect: "allow" },
          { action: "glob", resource: "*", effect: "allow" },
        )
      })
    })
  }),
})
