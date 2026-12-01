export type SavedPrompt = {
  /** The slash command name: `folder.name`, or just `name`. */
  readonly key: string
  readonly folder: string
  readonly name: string
  readonly template: string
  readonly description: string
}

export type PromptGroup = { readonly folder: string; readonly prompts: readonly SavedPrompt[] }

const SEGMENT = /[^a-z0-9_-]+/gu

/** One part of a command name: lowercase letters, digits, "-" and "_". */
export function promptSegment(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(SEGMENT, "-")
    .replace(/^-+|-+$/gu, "")
    .slice(0, 28)
    .replace(/-+$/u, "")
}

/** The command name for a folder and a prompt name, or undefined when the name has nothing usable in it. */
export function promptKey(folder: string, name: string): string | undefined {
  const base = promptSegment(name)
  if (!base) return undefined
  const dir = promptSegment(folder)
  return dir ? `${dir}.${base}` : base
}

export function splitPromptKey(key: string): { folder: string; name: string } {
  const at = key.indexOf(".")
  return at === -1 ? { folder: "", name: key } : { folder: key.slice(0, at), name: key.slice(at + 1) }
}

type CommandInfo = { readonly template?: string; readonly description?: string | undefined }

/** Saved prompts from the commands of a config, sorted by folder then name. */
export function promptsFromCommands(commands: Readonly<Record<string, CommandInfo>> | undefined): SavedPrompt[] {
  return Object.entries(commands ?? {})
    .flatMap(([key, info]) => {
      if (typeof info?.template !== "string") return []
      const { folder, name } = splitPromptKey(key)
      return [{ key, folder, name, template: info.template, description: info.description ?? "" }]
    })
    .toSorted((a, b) => a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name))
}

export function groupPrompts(prompts: readonly SavedPrompt[]): PromptGroup[] {
  const groups = new Map<string, SavedPrompt[]>()
  for (const prompt of prompts) groups.set(prompt.folder, [...(groups.get(prompt.folder) ?? []), prompt])
  return [...groups.entries()]
    .map(([folder, items]) => ({ folder, prompts: items }))
    .toSorted((a, b) => Number(a.folder === "") - Number(b.folder === "") || a.folder.localeCompare(b.folder))
}

const EXPORT_VERSION = 1

export function exportPrompts(prompts: readonly SavedPrompt[]): string {
  return JSON.stringify(
    {
      version: EXPORT_VERSION,
      prompts: prompts.map(({ folder, name, template, description }) => ({ folder, name, template, description })),
    },
    null,
    2,
  )
}

export type ImportedPrompt = { readonly key: string; readonly template: string; readonly description: string }

/** Parses an export file. Entries that cannot become a command are counted as skipped, not guessed at. */
export function importPrompts(
  text: string,
): { readonly ok: true; readonly prompts: ImportedPrompt[]; readonly skipped: number } | { readonly ok: false } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false }
  }
  const list = (data as { prompts?: unknown } | null)?.prompts
  if (!Array.isArray(list)) return { ok: false }
  const seen = new Map<string, ImportedPrompt>()
  let skipped = 0
  for (const item of list) {
    const entry = item as { folder?: unknown; name?: unknown; template?: unknown; description?: unknown } | null
    const key =
      typeof entry?.name === "string"
        ? promptKey(typeof entry.folder === "string" ? entry.folder : "", entry.name)
        : undefined
    if (!key || typeof entry?.template !== "string" || !entry.template.trim()) {
      skipped++
      continue
    }
    seen.set(key, {
      key,
      template: entry.template,
      description: typeof entry.description === "string" ? entry.description : "",
    })
  }
  return { ok: true, prompts: [...seen.values()], skipped }
}

/** Starter templates for the project kinds Ahmed asked for; the user edits or deletes them freely. */
export const STARTER_PROMPTS: readonly ImportedPrompt[] = [
  {
    key: "templates.new-app",
    description: "Plan and scaffold a new app",
    template:
      "Create a new app: $ARGUMENTS\n\nFirst write a short plan (screens, data, tech stack) and wait for my approval. Then scaffold the project, add a README with run instructions, and add basic tests.",
  },
  {
    key: "templates.new-game",
    description: "Plan and scaffold a small game",
    template:
      "Create a small game: $ARGUMENTS\n\nFirst describe the game loop, controls and assets you will use and wait for my approval. Then build a playable first version with a clear way to run it.",
  },
  {
    key: "templates.new-website",
    description: "Plan and scaffold a website",
    template:
      "Create a website: $ARGUMENTS\n\nFirst propose the pages, layout and style and wait for my approval. Then build it responsive, accessible and easy to deploy, with a README.",
  },
  {
    key: "quality.review",
    description: "Review the current changes for bugs and risks",
    template:
      "Review all uncommitted changes in this project (use git diff). List bugs, risky code, missing error handling and missing tests, most serious first. Do not edit files yet. $ARGUMENTS",
  },
  {
    key: "quality.tests",
    description: "Run the tests, fix failures, add missing tests",
    template:
      "Find how this project runs its tests and run them. Fix any failure you caused. Then add tests for the code changed most recently, run everything again and report what passed and what you could not run. $ARGUMENTS",
  },
  {
    key: "github.sync",
    description: "Commit and push the work to GitHub",
    template:
      "Show me git status and the diff summary. Write a clear commit message and commit. If a GitHub remote exists, push the current branch; if not, tell me what I need to create. Never commit secrets or .env files. $ARGUMENTS",
  },
  {
    key: "team.build",
    description: "Design, code and test in parallel with sub-agents",
    template:
      "Build this with a team of sub-agents working in parallel: $ARGUMENTS\n\nStart three sub-agents at the same time: a designer (screens, layout, style), a coder (implementation) and a tester (tests and checks). Give each a clear brief, wait for all three, merge their work, resolve conflicts, run the tests and report what each one did.",
  },
  {
    key: "preview.start",
    description: "Run the project and open it for a live look",
    template:
      "Find how to run this project in development mode, start it in the background, tell me the local address to open in a browser, and keep it running while we work. After each change, check the running app still loads and tell me if it broke. $ARGUMENTS",
  },
  {
    key: "flutter.app",
    description: "Create a Flutter app and build an Android APK",
    template:
      "Create a Flutter app: $ARGUMENTS\n\nCheck that Flutter and the Android SDK are installed (flutter doctor) and tell me what is missing instead of guessing. Scaffold the app, add tests, run them, then build a debug APK (flutter build apk --debug) and give me the path of the APK. Say clearly if you could not build or run it.",
  },
]
