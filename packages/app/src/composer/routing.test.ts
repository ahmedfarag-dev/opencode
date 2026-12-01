import { expect, test } from "bun:test"
import { classify, routeModel } from "./routing"

const strong = { agent: "build", model: { providerID: "a", modelID: "big" } }
const cheap = { providerID: "b", modelID: "small" }

test("classifies small requests as simple and risky ones as complex", () => {
  expect(classify("fix typo in README")).toBe("simple")
  expect(classify("explain what this function does")).toBe("simple")
  expect(classify("refactor the auth module to use sessions")).toBe("complex")
  expect(classify("/approve")).toBe("complex")
  expect(classify("")).toBe("complex")
  expect(classify("x".repeat(400))).toBe("complex")
  expect(classify("a\nb\nc\nd\ne\nf")).toBe("complex")
  expect(classify("```js\nfoo()\n```")).toBe("complex")
})

test("routes only when enabled, with a cheap model that exists", () => {
  expect(routeModel(strong, "fix typo", { enabled: false, cheap })).toBe(strong)
  expect(routeModel(strong, "fix typo", { enabled: true })).toBe(strong)
  expect(routeModel(strong, "fix typo", { enabled: true, cheap }, () => false)).toBe(strong)
  expect(routeModel(strong, "design a new database schema", { enabled: true, cheap })).toBe(strong)
  expect(routeModel(strong, "fix typo", { enabled: true, cheap })).toEqual({ agent: "build", model: cheap })
  expect(routeModel(undefined, "fix typo", { enabled: true, cheap })).toBeUndefined()
})
