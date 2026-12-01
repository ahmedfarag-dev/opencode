export * as ConfigPatch from "./patch.js"

import { applyEdits, modify } from "jsonc-parser"
import type { Patch } from "@opencode/schema/config"

const FORMAT = { formattingOptions: { tabSize: 2, insertSpaces: true } }

const PACKAGE = "@opencode/ai/providers/openai-compatible"

/** Throws an Error with a message fit to show the user when the provider is not usable. */
export function validateCustomProvider(provider: NonNullable<Patch["customProvider"]>) {
  const name = provider.name.trim()
  if (!name) throw new Error("Provider name is required")
  let url: URL
  try {
    url = new URL(provider.baseURL.trim())
  } catch {
    throw new Error("Base URL is not a valid URL")
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new Error("Base URL must start with http:// or https://")
  const models = provider.models.map((model) => model.trim()).filter(Boolean)
  if (models.length === 0) throw new Error("At least one model ID is required")
  return { name, baseURL: url.toString().replace(/\/+$/u, ""), models: [...new Set(models)] }
}

/** Applies a config patch to the text of a JSONC config file, keeping comments and unrelated settings. */
export function apply(text: string, patch: Patch): string {
  let result = text
  const edit = (path: (string | number)[], value: unknown) => {
    result = applyEdits(result, modify(result, path, value, FORMAT))
  }
  if (patch.shell !== undefined) edit(["shell"], patch.shell ?? undefined)
  if (patch.removeProvider !== undefined) edit(["providers", patch.removeProvider], undefined)
  if (patch.customProvider) {
    const provider = validateCustomProvider(patch.customProvider)
    edit(["providers", patch.customProvider.id], {
      name: provider.name,
      package: PACKAGE,
      settings: { baseURL: provider.baseURL },
      models: Object.fromEntries(provider.models.map((model) => [model, { name: model }])),
    })
  }
  if (patch.removeCommand !== undefined) edit(["commands", patch.removeCommand], undefined)
  if (patch.command) {
    if (!patch.command.template.trim()) throw new Error("Prompt text is required")
    const description = patch.command.description?.trim()
    edit(["commands", patch.command.name], {
      template: patch.command.template,
      ...(description ? { description } : {}),
    })
  }
  return result
}
