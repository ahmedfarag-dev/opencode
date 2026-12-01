export type CustomProviderForm = {
  readonly name: string
  readonly baseURL: string
  readonly models: string
}

export type CustomProviderError = "name" | "baseURL" | "models"

export type CustomProviderValue = {
  readonly id: string
  readonly name: string
  readonly baseURL: string
  readonly models: readonly string[]
}

/** A config key from a display name: lowercase letters, digits, "-" and "_", at most 40 characters. */
export function customProviderID(name: string, taken: ReadonlySet<string> = new Set()): string {
  const slug =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/gu, "-")
      .replace(/^-+|-+$/gu, "")
      .slice(0, 36)
      .replace(/-+$/u, "") || "custom"
  const base = `custom-${slug}`.slice(0, 40)
  if (!taken.has(base)) return base
  for (let n = 2; n < 1000; n++) {
    const next = `${base.slice(0, 40 - String(n).length - 1)}-${n}`
    if (!taken.has(next)) return next
  }
  return base
}

/** Model IDs separated by commas, spaces or new lines. */
export function parseModels(text: string): string[] {
  return [...new Set(text.split(/[\s,]+/u).filter(Boolean))]
}

export function validateCustomProvider(
  form: CustomProviderForm,
  taken: ReadonlySet<string> = new Set(),
):
  | { readonly ok: true; readonly value: CustomProviderValue }
  | { readonly ok: false; readonly error: CustomProviderError } {
  const name = form.name.trim()
  if (!name) return { ok: false, error: "name" }
  let url: URL
  try {
    url = new URL(form.baseURL.trim())
  } catch {
    return { ok: false, error: "baseURL" }
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, error: "baseURL" }
  const models = parseModels(form.models)
  if (models.length === 0) return { ok: false, error: "models" }
  return {
    ok: true,
    value: { id: customProviderID(name, taken), name, baseURL: url.toString().replace(/\/+$/u, ""), models },
  }
}
