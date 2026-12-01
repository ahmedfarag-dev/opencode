import { describe, expect, test } from "bun:test"
import {
  STARTER_PROMPTS,
  exportPrompts,
  groupPrompts,
  importPrompts,
  promptKey,
  promptsFromCommands,
  splitPromptKey,
} from "./prompts"

describe("prompt keys", () => {
  test("build safe command names with an optional folder", () => {
    expect(promptKey("", "Fix Bug!")).toBe("fix-bug")
    expect(promptKey("My Folder", "Review")).toBe("my-folder.review")
    expect(promptKey("x", "!!!")).toBeUndefined()
    expect(promptKey("", "a".repeat(100))).toMatch(/^[a-z0-9][a-z0-9_.-]{0,59}$/u)
    expect(promptKey("b".repeat(100), "a".repeat(100))).toMatch(/^[a-z0-9][a-z0-9_.-]{0,59}$/u)
  })

  test("split on the first dot", () => {
    expect(splitPromptKey("a.b")).toEqual({ folder: "a", name: "b" })
    expect(splitPromptKey("plain")).toEqual({ folder: "", name: "plain" })
  })

  test("every starter prompt has a valid key and text", () => {
    for (const item of STARTER_PROMPTS) {
      const { folder, name } = splitPromptKey(item.key)
      expect(promptKey(folder, name)).toBe(item.key)
      expect(item.template).toContain("$ARGUMENTS")
    }
  })
})

describe("listing and grouping", () => {
  const prompts = promptsFromCommands({
    "z.b": { template: "B" },
    "z.a": { template: "A", description: "first" },
    solo: { template: "S" },
    broken: {},
  })

  test("reads commands, skips entries without a template, sorts them", () => {
    expect(prompts.map((p) => p.key)).toEqual(["solo", "z.a", "z.b"])
    expect(prompts[1]!.description).toBe("first")
    expect(promptsFromCommands(undefined)).toEqual([])
  })

  test("groups by folder with the unfiled prompts last", () => {
    expect(groupPrompts(prompts).map((g) => [g.folder, g.prompts.length])).toEqual([
      ["z", 2],
      ["", 1],
    ])
  })
})

describe("import and export", () => {
  test("round trips", () => {
    const prompts = promptsFromCommands({
      "f.one": { template: "T $ARGUMENTS", description: "d" },
      two: { template: "U" },
    })
    const result = importPrompts(exportPrompts(prompts))
    expect(result).toEqual({
      ok: true,
      skipped: 0,
      prompts: [
        { key: "two", template: "U", description: "" },
        { key: "f.one", template: "T $ARGUMENTS", description: "d" },
      ],
    })
  })

  test("skips unusable entries and rejects other files", () => {
    const text = JSON.stringify({
      prompts: [{ name: "ok", template: "x" }, { name: "", template: "x" }, { name: "n", template: " " }, 5, null],
    })
    const result = importPrompts(text)
    expect(result.ok && result.prompts.map((p) => p.key)).toEqual(["ok"])
    expect(result.ok && result.skipped).toBe(4)
    expect(importPrompts("not json")).toEqual({ ok: false })
    expect(importPrompts("{}")).toEqual({ ok: false })
  })

  test("a later duplicate replaces an earlier one", () => {
    const result = importPrompts(
      JSON.stringify({
        prompts: [
          { name: "a", template: "1" },
          { name: "A", template: "2" },
        ],
      }),
    )
    expect(result.ok && result.prompts).toEqual([{ key: "a", template: "2", description: "" }])
  })
})
