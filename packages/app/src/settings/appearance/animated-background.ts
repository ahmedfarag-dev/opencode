import {
  blendFor,
  classify,
  clampOpacity,
  defaultSettings,
  MAX_BYTES,
  parseSettings,
  type BackgroundSettings,
} from "./animated-background-model"

const KEY = "aics.animated-background.v1"
const DB = "aics-animated-background"
const STORE = "files"
const LAYER = "aics-animated-background"

let settings: BackgroundSettings = { ...defaultSettings }
let objectUrl: string | undefined
let layer: HTMLDivElement | undefined
let started = false
const listeners = new Set<() => void>()

const openDb = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

const readBlob = async (): Promise<Blob | undefined> => {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).get("file")
    request.onsuccess = () => resolve(request.result as Blob | undefined)
    request.onerror = () => reject(request.error)
  })
}

const writeBlob = async (blob: Blob | undefined) => {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite")
    if (blob) tx.objectStore(STORE).put(blob, "file")
    else tx.objectStore(STORE).delete("file")
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

const persist = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {}
  listeners.forEach((fn) => fn())
}

const ensureLayer = () => {
  if (layer?.isConnected) return layer
  layer = document.createElement("div")
  layer.id = LAYER
  layer.setAttribute("aria-hidden", "true")
  layer.style.cssText = "position:fixed;inset:0;z-index:2147483000;pointer-events:none;overflow:hidden;"
  document.body.appendChild(layer)
  return layer
}

const clearMedia = () => {
  layer?.replaceChildren()
  if (objectUrl) URL.revokeObjectURL(objectUrl)
  objectUrl = undefined
}

const applyStyle = () => {
  if (!layer) return
  layer.style.opacity = String(settings.opacity)
  layer.style.mixBlendMode = blendFor(document.documentElement.dataset.colorScheme)
  layer.style.display = settings.enabled ? "block" : "none"
  const video = layer.querySelector("video")
  if (video) {
    if (settings.paused || document.hidden) video.pause()
    else void video.play().catch(() => {})
  }
}

const mount = (blob: Blob) => {
  const root = ensureLayer()
  clearMedia()
  objectUrl = URL.createObjectURL(blob)
  const kind = settings.kind
  const el = document.createElement(kind === "video" ? "video" : "img")
  el.style.cssText = "width:100%;height:100%;object-fit:cover;display:block;"
  el.setAttribute("data-aics-bg-media", kind)
  if (el instanceof HTMLVideoElement) {
    el.muted = true
    el.loop = true
    el.autoplay = true
    el.playsInline = true
    el.disablePictureInPicture = true
    el.setAttribute("muted", "")
    el.src = objectUrl
  } else {
    el.src = objectUrl
    el.alt = ""
  }
  root.appendChild(el)
  applyStyle()
}

export const backgroundState = () => settings

export const onBackgroundChange = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export const backgroundError = { current: "" }

export async function chooseBackground(file: File): Promise<boolean> {
  backgroundError.current = ""
  const kind = classify(file)
  if (!kind) {
    backgroundError.current = "Unsupported file. Use MP4, WebM, GIF, WebP, APNG, PNG or JPG."
    listeners.forEach((fn) => fn())
    return false
  }
  if (file.size > MAX_BYTES) {
    backgroundError.current = "File is larger than 1 GB."
    listeners.forEach((fn) => fn())
    return false
  }
  try {
    await writeBlob(file)
  } catch {
    backgroundError.current = "Could not store the file."
    listeners.forEach((fn) => fn())
    return false
  }
  settings = { ...settings, enabled: true, name: file.name, kind }
  mount(file)
  persist()
  return true
}

export async function removeBackground() {
  backgroundError.current = ""
  await writeBlob(undefined).catch(() => {})
  clearMedia()
  settings = { ...defaultSettings, opacity: settings.opacity }
  applyStyle()
  persist()
}

export function updateBackground(patch: Partial<Pick<BackgroundSettings, "enabled" | "opacity" | "paused">>) {
  settings = {
    ...settings,
    ...patch,
    opacity: patch.opacity === undefined ? settings.opacity : clampOpacity(patch.opacity),
  }
  applyStyle()
  persist()
}

export async function startAnimatedBackground() {
  if (started || typeof document === "undefined") return
  started = true
  settings = parseSettings(localStorage.getItem(KEY))
  new MutationObserver(applyStyle).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-color-scheme"],
  })
  document.addEventListener("visibilitychange", applyStyle)
  if (!settings.name) return
  try {
    const blob = await readBlob()
    if (blob) mount(blob)
  } catch {}
}
