/**
 * The shell lines behind the Sync and Pull buttons. They use only `;` so they run the same in PowerShell, cmd and sh.
 * Sign-in is git's own (Git Credential Manager on Windows opens a browser window on the first push); no token is stored
 * by the app. A missing remote or a rejected push shows git's message in the session's shell output.
 */
export const GITHUB_SYNC_COMMAND = [
  "git init",
  "git add -A",
  'git commit -m "Sync from AI Code Studio"',
  "git push -u origin HEAD",
].join("; ")

export const GITHUB_PULL_COMMAND = "git pull --rebase"

export type GithubSyncKind = "sync" | "pull"

export function githubSyncCommand(kind: GithubSyncKind) {
  return kind === "sync" ? GITHUB_SYNC_COMMAND : GITHUB_PULL_COMMAND
}
