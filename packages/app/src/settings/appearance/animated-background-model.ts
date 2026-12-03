export type BackgroundKind = "video" | "image"

export type BackgroundSettings = {
  enabled: boolean
  opacity: number
  paused: boolean
  name: string
  kind: BackgroundKind
}

export const BACKGROUND_ACCEPT =
  "video/mp4,video/webm,video/ogg,video/quicktime,image/gif,image/webp,image/apng,image/png,image/jpeg,.mp4,.m4v,.webm,.ogv,.mov,.gif,.webp,.apng,.png,.jpg,.jpeg"

export const MAX_BYTES = 1024 * 1024 * 1024

export const defaultSettings: BackgroundSettings = { enabled: false, opacity: 0.35, paused: false, name: "", kind: "video" }

const videoExt = /\.(mp4|m4v|webm|ogv|mov)$/i
const imageExt = /\.(gif|webp|apng|png|jpe?g)$/i

export function classify(file: { name: string; type: string }): BackgroundKind | undefined {
  if (file.type.startsWith("video/")) return "video"
  if (file.type.startsWith("image/")) return "image"
  if (videoExt.test(file.name)) return "video"
  if (imageExt.test(file.name)) return "image"
  return undefined
}

export function clampOpacity(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(n)) return defaultSettings.opacity
  return Math.min(0.9, Math.max(0.05, n))
}

export function parseSettings(raw: string | null | undefined): BackgroundSettings {
  if (!raw) return { ...defaultSettings }
  try {
    const value = JSON.parse(raw) as Partial<BackgroundSettings>
    return {
      enabled: value.enabled === true,
      opacity: clampOpacity(value.opacity ?? defaultSettings.opacity),
      paused: value.paused === true,
      name: typeof value.name === "string" ? value.name : "",
      kind: value.kind === "image" ? "image" : "video",
    }
  } catch {
    return { ...defaultSettings }
  }
}

/** Dark UI: "screen" lets the media show through dark surfaces while light text stays light. Light UI: "multiply". */
export function blendFor(scheme: string | undefined): "screen" | "multiply" {
  return scheme === "light" ? "multiply" : "screen"
}
