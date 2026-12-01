import { describe, expect, test } from "bun:test"
import { parse } from "jsonc-parser"
import { ConfigPatch } from "@opencode/core/config/patch"

const provider = {
  id: "acme",
  name: "Acme",
  baseURL: "https://llm.acme.example/v1/",
  models: ["qwen3-coder", " qwen3-coder ", "m2"],
}

describe("ConfigPatch", () => {
  test("adds a custom OpenAI-compatible provider and keeps comments and other settings", () => {
    const text = '{\n  // my shell\n  "shell": "pwsh",\n  "model": "meta/muse-spark-1.3"\n}\n'
    const out = ConfigPatch.apply(text, { customProvider: provider })
    expect(out).toContain("// my shell")
    const value = parse(out)
    expect(value.shell).toBe("pwsh")
    expect(value.model).toBe("meta/muse-spark-1.3")
    expect(value.providers.acme).toEqual({
      name: "Acme",
      package: "@opencode/ai/providers/openai-compatible",
      settings: { baseURL: "https://llm.acme.example/v1" },
      models: { "qwen3-coder": { name: "qwen3-coder" }, m2: { name: "m2" } },
    })
  })

  test("replaces an existing provider with the same id and leaves others alone", () => {
    const first = ConfigPatch.apply("{}\n", { customProvider: provider })
    const withOther = ConfigPatch.apply(first, { customProvider: { ...provider, id: "other", models: ["x"] } })
    const out = ConfigPatch.apply(withOther, { customProvider: { ...provider, models: ["only"] } })
    const value = parse(out)
    expect(Object.keys(value.providers.acme.models)).toEqual(["only"])
    expect(value.providers.other.models).toEqual({ x: { name: "x" } })
  })

  test("removes a provider", () => {
    const first = ConfigPatch.apply("{}\n", { customProvider: provider })
    const out = ConfigPatch.apply(first, { removeProvider: "acme" })
    expect(parse(out).providers?.acme).toBeUndefined()
  })

  test("shell patches still work", () => {
    expect(parse(ConfigPatch.apply("{}\n", { shell: "bash" })).shell).toBe("bash")
    expect(parse(ConfigPatch.apply('{"shell":"bash"}\n', { shell: null })).shell).toBeUndefined()
  })

  test("rejects unusable providers with a readable message", () => {
    expect(() => ConfigPatch.apply("{}", { customProvider: { ...provider, baseURL: "nope" } })).toThrow("Base URL")
    expect(() => ConfigPatch.apply("{}", { customProvider: { ...provider, baseURL: "ftp://x.y" } })).toThrow("http")
    expect(() => ConfigPatch.apply("{}", { customProvider: { ...provider, models: [" "] } })).toThrow("model")
    expect(() => ConfigPatch.apply("{}", { customProvider: { ...provider, name: " " } })).toThrow("name")
  })

  test("adds, replaces and removes a saved prompt as a command", () => {
    const first = ConfigPatch.apply('{ "shell": "bash" }\n', {
      command: { name: "fix.bug", template: "Fix this: $ARGUMENTS", description: "Bug fix" },
    })
    expect(parse(first).commands["fix.bug"]).toEqual({ template: "Fix this: $ARGUMENTS", description: "Bug fix" })
    expect(parse(first).shell).toBe("bash")
    const second = ConfigPatch.apply(first, { command: { name: "fix.bug", template: "New" } })
    expect(parse(second).commands["fix.bug"]).toEqual({ template: "New" })
    expect(parse(ConfigPatch.apply(second, { removeCommand: "fix.bug" })).commands?.["fix.bug"]).toBeUndefined()
  })

  test("rejects an empty prompt", () => {
    expect(() => ConfigPatch.apply("{}", { command: { name: "a", template: "  " } })).toThrow("Prompt")
  })

  test("connects and removes the Stitch MCP server", () => {
    const text = ConfigPatch.apply('{ "shell": "bash" }\n', { stitchKey: "  abc123  " })
    expect(parse(text).mcp.servers.stitch).toEqual({
      type: "remote",
      url: "https://stitch.googleapis.com/mcp",
      headers: { "X-Goog-Api-Key": "abc123" },
    })
    expect(parse(text).shell).toBe("bash")
    expect(parse(ConfigPatch.apply(text, { removeStitch: true })).mcp.servers.stitch).toBeUndefined()
  })

  test("rejects an empty or spaced Stitch key", () => {
    expect(() => ConfigPatch.apply("{}", { stitchKey: " " })).toThrow("API key")
    expect(() => ConfigPatch.apply("{}", { stitchKey: "a b" })).toThrow("spaces")
  })
})
