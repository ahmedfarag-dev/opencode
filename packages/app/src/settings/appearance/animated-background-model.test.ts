import { describe, expect, test } from "bun:test"
import { blendFor, classify, clampOpacity, parseSettings } from "./animated-background-model"

describe("animated background model", () => {
  test("classifies by mime and by extension", () => {
    expect(classify({ name: "a.mp4", type: "video/mp4" })).toBe("video")
    expect(classify({ name: "a.webm", type: "" })).toBe("video")
    expect(classify({ name: "a.gif", type: "image/gif" })).toBe("image")
    expect(classify({ name: "a.APNG", type: "" })).toBe("image")
    expect(classify({ name: "scene.pkg", type: "" })).toBeUndefined()
    expect(classify({ name: "a.exe", type: "application/octet-stream" })).toBeUndefined()
  })
  test("clamps opacity", () => {
    expect(clampOpacity(5)).toBe(0.9)
    expect(clampOpacity(-1)).toBe(0.05)
    expect(clampOpacity("abc")).toBe(0.35)
  })
  test("parses bad settings safely", () => {
    expect(parseSettings("not json").enabled).toBe(false)
    expect(parseSettings(null).opacity).toBe(0.35)
    const s = parseSettings(JSON.stringify({ enabled: true, opacity: 2, kind: "image", name: "x.gif" }))
    expect(s).toEqual({ enabled: true, opacity: 0.9, paused: false, name: "x.gif", kind: "image" })
  })
  test("blend follows scheme", () => {
    expect(blendFor("dark")).toBe("screen")
    expect(blendFor("light")).toBe("multiply")
    expect(blendFor(undefined)).toBe("screen")
  })
})
