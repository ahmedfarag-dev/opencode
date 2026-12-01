import { expect, test } from "bun:test"
import { approvePlanMessage, parseApprovePlan, parseClientSlashCommand } from "./client-slash-command"

const options = [
  { id: "btw.ask", trigger: "btw", arguments: true, type: "builtin" as const },
  { id: "custom.btw", trigger: "custom", type: "custom" as const },
  { id: "model.choose", trigger: "model", type: "builtin" as const },
]

test.each([
  { text: "/btw why this approach?", result: { id: "btw.ask", input: "why this approach?" } },
  { text: "/btw\nwhy this approach?", result: { id: "btw.ask", input: "why this approach?" } },
  { text: "/btw", result: { id: "btw.ask", input: "" } },
  { text: "/btwx nope", result: undefined },
  { text: "/custom nope", result: undefined },
  { text: "/model opus", result: undefined },
  { text: "ask /btw later", result: undefined },
])("parses $text as a client argument command", (row) => {
  expect(parseClientSlashCommand(options, row.text)).toEqual(row.result)
})

test("parses /approve with and without notes", () => {
  expect(parseApprovePlan("/approve")).toEqual({ input: "" })
  expect(parseApprovePlan("/approve skip step 3")).toEqual({ input: "skip step 3" })
  expect(parseApprovePlan("/approved")).toBeUndefined()
  expect(parseApprovePlan("approve")).toBeUndefined()
})

test("builds the go-ahead message", () => {
  expect(approvePlanMessage("")).toContain("I approve the plan above")
  expect(approvePlanMessage("skip step 3")).toContain("Notes: skip step 3")
})
