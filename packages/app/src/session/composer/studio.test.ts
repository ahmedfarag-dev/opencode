import { expect, test } from "bun:test"
import {
  FLUTTER_APK_WORKFLOW,
  FLUTTER_CI_PROMPT,
  findPreviewUrl,
  flutterCommand,
  normalizePreviewUrl,
  teamPrompt,
} from "./studio"

test("normalizes preview addresses and refuses unsafe schemes", () => {
  expect(normalizePreviewUrl("3000")).toBe("http://localhost:3000/")
  expect(normalizePreviewUrl("localhost:5173")).toBe("http://localhost:5173/")
  expect(normalizePreviewUrl("127.0.0.1:8080/app")).toBe("http://127.0.0.1:8080/app")
  expect(normalizePreviewUrl("https://example.com/x")).toBe("https://example.com/x")
  expect(normalizePreviewUrl("javascript:alert(1)")).toBeUndefined()
  expect(normalizePreviewUrl("file:///etc/passwd")).toBeUndefined()
  expect(normalizePreviewUrl("")).toBeUndefined()
  expect(normalizePreviewUrl("   ")).toBeUndefined()
})

test("finds the newest Preview URL the agent reported", () => {
  expect(findPreviewUrl(["hi", "Preview URL: http://localhost:3000", "Preview URL: http://localhost:5173."])).toBe(
    "http://localhost:5173/",
  )
  expect(findPreviewUrl(["nothing here"])).toBeUndefined()
})

test("team brief names the roles, parallel start and a summary, and needs a goal", () => {
  expect(teamPrompt("  ")).toBeUndefined()
  const prompt = teamPrompt("add a settings page") ?? ""

  expect(prompt.startsWith("[team]")).toBe(true)
  expect(prompt).toContain("add a settings page")
  for (const role of ["designer", "coder", "tester"]) expect(prompt).toContain(`"${role}"`)
  expect(prompt).toContain("AT THE SAME TIME")
})

test("flutter commands avoid && so they run in PowerShell, cmd and sh", () => {
  for (const action of ["doctor", "create", "check", "apk-debug", "apk-release", "find-apk"] as const)
    expect(flutterCommand(action)).not.toContain("&&")
  expect(flutterCommand("apk-release")).toBe("flutter build apk --release")
})

test("the CI workflow builds and uploads a release APK and the prompt carries it verbatim", () => {
  expect(FLUTTER_APK_WORKFLOW).toContain("flutter build apk --release")
  expect(FLUTTER_APK_WORKFLOW).toContain("actions/upload-artifact@v4")
  expect(FLUTTER_CI_PROMPT).toContain(FLUTTER_APK_WORKFLOW)
})
