import { createSignal } from "solid-js"

/** Opt-in, rule-based model routing: small, simple requests go to a cheaper model the person picked. */
export type RouteModel = { providerID: string; modelID: string }
export type RouteConfig = { enabled: boolean; cheap?: RouteModel }

const KEY = "autoRouting"

const HARD =
  /\b(refactor|architect|architecture|design|migrate|migration|debug|investigate|optimi[sz]e|security|performance|implement|build|create|rewrite|integrate|concurren|race condition|why (does|is|do|are)|fix (the )?(bug|crash|failing))\b/i
const SIMPLE =
  /\b(typo|rename|comment|explain|what is|what does|where is|show me|list|format|lint|add (a )?(log|import)|bump|translate|summari[sz]e|docstring|spelling)\b/i

/** "simple" only when the request is short, has no code-heavy shape and reads like a small task. Anything unsure is "complex". */
export function classify(text: string): "simple" | "complex" {
  const value = text.trim()

  if (!value || value.startsWith("/")) return "complex"
  if (value.length > 280 || value.split("\n").length > 4 || value.includes("```")) return "complex"
  if (HARD.test(value)) return "complex"

  return SIMPLE.test(value) || value.length <= 60 ? "simple" : "complex"
}

/** The model to use for this text: the cheap one for simple requests, otherwise what the person selected. */
export function routeModel<T extends { model: RouteModel }>(
  selection: T | undefined,
  text: string,
  config: RouteConfig,
  exists: (model: RouteModel) => boolean = () => true,
): T | undefined {
  if (!selection || !config.enabled || !config.cheap) return selection
  if (classify(text) !== "simple") return selection
  if (!exists(config.cheap)) return selection

  return { ...selection, model: { ...config.cheap } }
}

export function readRouting(): RouteConfig {
  try {
    const raw = globalThis.localStorage?.getItem(KEY)
    const parsed = raw ? JSON.parse(raw) : undefined

    if (
      parsed &&
      parsed.enabled === true &&
      typeof parsed.cheap?.providerID === "string" &&
      typeof parsed.cheap?.modelID === "string"
    )
      return { enabled: true, cheap: { providerID: parsed.cheap.providerID, modelID: parsed.cheap.modelID } }
  } catch {
    // Unreadable storage means routing stays off.
  }

  return { enabled: false }
}

const [config, setConfig] = createSignal<RouteConfig>(readRouting())

export const routing = {
  config,
  /** Turning on makes the model selected right now the cheap one; turning off keeps nothing. */
  toggle(current: RouteModel | undefined) {
    const next: RouteConfig =
      config().enabled || !current ? { enabled: false } : { enabled: true, cheap: { ...current } }

    setConfig(next)

    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify(next))
    } catch {
      // Storage can be unavailable; routing still works for this session.
    }
  },
}
