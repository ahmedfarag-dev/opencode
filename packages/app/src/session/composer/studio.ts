/** Pure helpers behind the Studio dialog: live preview, the design/code/test team, and Flutter/APK. */

/** Accepts http(s) addresses only. A bare port or host:port is taken as localhost. Returns undefined when unusable. */
export function normalizePreviewUrl(input: string): string | undefined {
  const value = input.trim()

  if (!value) return

  const withScheme = /^\d{2,5}$/.test(value)
    ? `http://localhost:${value}`
    : /^[a-z][a-z0-9+.-]*:/i.test(value) && !/^(localhost|127\.0\.0\.1|\[::1\]):\d+/i.test(value)
      ? value
      : `http://${value}`

  try {
    const url = new URL(withScheme)

    if (url.protocol !== "http:" && url.protocol !== "https:") return
    if (!url.hostname) return

    return url.toString()
  } catch {
    return
  }
}

/** Ports dev servers commonly use, for the quick-pick buttons. */
export const PREVIEW_PORTS = [3000, 5173, 4173, 8080, 4200] as const

export const PREVIEW_START_PROMPT =
  "Start this project's dev server in the background (find the right command from package.json or the project files; do not block on it). When it is running, tell me the exact local URL on one line, in the form: Preview URL: http://localhost:PORT"

/** Finds the last "Preview URL: ..." the agent reported, so the panel can fill it in. */
export function findPreviewUrl(texts: readonly string[]): string | undefined {
  for (const text of [...texts].reverse()) {
    const match = /Preview URL:\s*(\S+)/i.exec(text)
    const url = match && normalizePreviewUrl(match[1].replace(/[)>.,]+$/, ""))

    if (url) return url
  }
}

export const TEAM_ROLES = ["designer", "coder", "tester"] as const

/** The lead's brief: Designer and Coder run at the same time, the Tester follows, then the lead merges the reports. */
export function teamPrompt(goal: string): string | undefined {
  const text = goal.trim()

  if (!text) return

  return `[team] Work on this as a team: ${text}

You are the lead. Use your sub-agent tool to start the "designer" and "coder" sub-agents AT THE SAME TIME (in one step, in parallel). Give each one a clear, separate brief: the designer owns UI/look/copy, the coder owns logic/data/wiring, and tell both which files they own so they do not overlap. When both finish, start the "tester" sub-agent to run the checks and add tests. Do not do their work yourself. Finally give me one summary: what each role did, which files changed, what passed, and what could not be run. If a role fails, say so plainly.`
}

export type FlutterAction = "doctor" | "create" | "check" | "apk-debug" | "apk-release" | "find-apk"

/** Shell lines for each Flutter action. Only `;` joins them so they run the same in PowerShell, cmd and sh. */
export function flutterCommand(action: FlutterAction): string {
  switch (action) {
    case "doctor":
      return "flutter --version; flutter doctor"
    case "create":
      return "flutter create ."
    case "check":
      return "flutter pub get; flutter analyze; flutter test"
    case "apk-debug":
      return "flutter build apk --debug"
    case "apk-release":
      return "flutter build apk --release"
    case "find-apk":
      return "flutter build apk --help; echo APK folder: build/app/outputs/flutter-apk"
  }
}

export const FLUTTER_APK_WORKFLOW = `name: android-apk
on:
  workflow_dispatch:
  push:
    branches: [main, master, dev]
jobs:
  apk:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "17"
      - uses: subosito/flutter-action@v2
        with:
          channel: stable
      - run: flutter pub get
      - run: flutter analyze
      - run: flutter test
      - run: flutter build apk --release
      - uses: actions/upload-artifact@v4
        with:
          name: app-release-apk
          path: build/app/outputs/flutter-apk/app-release.apk
`

export const FLUTTER_CI_PROMPT = `[flutter] Add a GitHub Actions workflow that builds this Flutter app's Android APK, so I can get an APK without Flutter installed on this computer. Create the file .github/workflows/android-apk.yml with exactly this content (adjust only if pubspec.yaml needs a specific Flutter version), then tell me how to run it and where the APK appears:

${FLUTTER_APK_WORKFLOW}`

export const FLUTTER_NEW_PROMPT = (idea: string) =>
  `[flutter] Create a new Flutter app in this folder for: ${idea.trim()}. Use the Flutter project structure (flutter create if Flutter is installed, otherwise write pubspec.yaml, lib/main.dart and android/ by hand carefully). Keep it small and working, add a widget test, run flutter analyze and flutter test if Flutter is available, and tell me plainly what you could not run.`
