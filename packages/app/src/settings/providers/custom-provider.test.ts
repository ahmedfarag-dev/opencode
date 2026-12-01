import { describe, expect, test } from "bun:test"
import { customProviderID, parseModels, validateCustomProvider } from "./custom-provider"

describe("custom provider form", () => {
  test("derives a safe unique id from the name", () => {
    expect(customProviderID("My Local LLM!")).toBe("custom-my-local-llm")
    expect(customProviderID("مزود")).toBe("custom-custom")
    expect(customProviderID("Acme", new Set(["custom-acme"]))).toBe("custom-acme-2")
    expect(customProviderID("x".repeat(100))).toMatch(/^[a-z0-9][a-z0-9_-]{0,39}$/u)
  })

  test("parses model ids from commas, spaces and lines", () => {
    expect(parseModels("a, b\nc  a")).toEqual(["a", "b", "c"])
    expect(parseModels("  ")).toEqual([])
  })

  test("accepts a valid form and normalizes the URL", () => {
    const result = validateCustomProvider({
      name: " Acme ",
      baseURL: " https://llm.acme.example/v1/ ",
      models: "m1, m2",
    })
    expect(result).toEqual({
      ok: true,
      value: { id: "custom-acme", name: "Acme", baseURL: "https://llm.acme.example/v1", models: ["m1", "m2"] },
    })
  })

  test("names the first invalid field", () => {
    expect(validateCustomProvider({ name: "", baseURL: "https://a.b", models: "m" })).toEqual({
      ok: false,
      error: "name",
    })
    expect(validateCustomProvider({ name: "A", baseURL: "a.b/v1", models: "m" })).toEqual({
      ok: false,
      error: "baseURL",
    })
    expect(validateCustomProvider({ name: "A", baseURL: "ftp://a.b", models: "m" })).toEqual({
      ok: false,
      error: "baseURL",
    })
    expect(validateCustomProvider({ name: "A", baseURL: "http://localhost:11434/v1", models: " " })).toEqual({
      ok: false,
      error: "models",
    })
  })
})
