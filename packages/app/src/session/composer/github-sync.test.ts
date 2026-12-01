import { expect, test } from "bun:test"
import { githubSyncCommand } from "./github-sync"

test("sync commits everything then pushes the current branch", () => {
  const command = githubSyncCommand("sync")

  expect(command.indexOf("git add -A")).toBeLessThan(command.indexOf("git commit"))
  expect(command.indexOf("git commit")).toBeLessThan(command.indexOf("git push -u origin HEAD"))
  expect(command).not.toContain("&&")
})

test("pull rebases", () => {
  expect(githubSyncCommand("pull")).toBe("git pull --rebase")
})
