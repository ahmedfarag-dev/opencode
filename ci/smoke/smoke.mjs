// Smoke test: launches the unzipped Windows build, drives it over the DevTools protocol, saves screenshots and logs.
import { spawn, spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { chromium } from "playwright-core"

const app = process.env.APP_DIR
const out = process.env.OUT_DIR
fs.mkdirSync(out, { recursive: true })
const log = (m) => { console.log(m); fs.appendFileSync(path.join(out, "report.txt"), m + "\n") }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 1. the bundled CLI
const cli = path.join(app, "resources", "opencode-cli.exe")
for (const args of [["--version"], ["--help"]]) {
  const r = spawnSync(cli, args, { encoding: "utf8", timeout: 60000 })
  log(`CLI ${args.join(" ")} -> exit ${r.status} ${r.error ? "error " + r.error.message : ""}\n${(r.stdout || "").slice(0, 800)}${(r.stderr || "").slice(0, 400)}`)
}

// screen recording (stopped with "q" so the mp4 is finished properly)
const rec = spawn("ffmpeg", ["-y", "-f", "gdigrab", "-framerate", "8", "-i", "desktop", "-vf", "scale=1280:-2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "30", "-pix_fmt", "yuv420p", path.join(out, "session.mp4")], { stdio: ["pipe", "ignore", fs.openSync(path.join(out, "ffmpeg.log"), "w")] })
rec.on("error", (e) => log(`ffmpeg failed to start: ${e.message}`))
const stopRecording = () => new Promise((resolve) => { rec.on("exit", resolve); try { rec.stdin.write("q\n") } catch { resolve() } setTimeout(resolve, 15000) })
process.on("exit", () => {})
await sleep(3000)

// 2. the app
const exe = path.join(app, "AI Code Studio.exe")
const child = spawn(exe, ["--remote-debugging-port=9222"], { env: { ...process.env, ELECTRON_ENABLE_LOGGING: "1" }, stdio: ["ignore", fs.openSync(path.join(out, "app-stdout.log"), "w"), fs.openSync(path.join(out, "app-stderr.log"), "w")] })
let exited
child.on("exit", (code) => { exited = code; log(`APP exited with code ${code}`) })

let up = false
for (let i = 0; i < 60 && !up; i++) {
  await sleep(2000)
  try { up = (await fetch("http://127.0.0.1:9222/json/version")).ok } catch {}
}
log(`APP debug port up: ${up}`)
if (!up) { await stopRecording(); process.exit(0) }

const browser = await chromium.connectOverCDP("http://127.0.0.1:9222")
const errors = []
let page
for (let i = 0; i < 30 && !page; i++) {
  page = browser.contexts().flatMap((c) => c.pages()).find((p) => !p.url().startsWith("devtools"))
  if (!page) await sleep(1000)
}
if (!page) { log("no window found"); process.exit(0) }
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 300)) })
page.on("pageerror", (e) => errors.push("PAGEERROR " + String(e).slice(0, 300)))
await page.setViewportSize({ width: 1400, height: 900 }).catch(() => {})
log(`window url: ${page.url()} title: ${await page.title()}`)

let n = 0
const shot = async (name) => {
  n++
  const file = path.join(out, `${String(n).padStart(2, "0")}-${name}.png`)
  await page.screenshot({ path: file }).catch((e) => log(`screenshot ${name} failed: ${e.message}`))
  const text = await page.evaluate(() => document.body.innerText.slice(0, 1500)).catch(() => "")
  const buttons = await page.evaluate(() => [...document.querySelectorAll("button,[role=tab],a")].map((b) => (b.innerText || b.getAttribute("aria-label") || b.dataset.component || "").trim().replace(/\s+/g, " ")).filter(Boolean).slice(0, 60)).catch(() => [])
  log(`--- ${name}\nTEXT: ${text.replace(/\n+/g, " | ")}\nBUTTONS: ${buttons.join(" ; ")}`)
}

await sleep(15000)
await shot("main-window")

// try to reach a session view: click a project / new session entry if one is offered
for (const label of [/new session/i, /^new$/i, /open project/i, /get started/i, /continue/i]) {
  const target = page.getByText(label).first()
  if (await target.count().catch(() => 0)) {
    log(`clicking ${label}`)
    await target.click({ timeout: 5000 }).catch((e) => log(`click failed: ${e.message.slice(0, 120)}`))
    await sleep(4000)
    await shot(`after-${String(label).replace(/\W/g, "")}`)
  }
}

const studio = page.locator('[data-component="studio-open"]')
if (await studio.count()) {
  log("Studio button found")
  await studio.first().click({ timeout: 5000 }).catch((e) => log(`studio click failed: ${e.message.slice(0, 120)}`))
  await sleep(2000)
  await shot("studio-preview-tab")
  for (const id of ["team", "flutter"]) {
    await page.locator(`[data-component="studio-tab-${id}"]`).click({ timeout: 5000 }).catch((e) => log(`tab ${id} failed: ${e.message.slice(0, 120)}`))
    await sleep(800)
    await shot(`studio-${id}-tab`)
  }
} else log("Studio button NOT visible in this view")

for (const sel of ['[data-component="auto-routing-switch"]', '[data-component="auto-review-switch"]', '[data-component="github-sync"]']) log(`${sel}: ${await page.locator(sel).count()}`)

log(`console/page errors (${errors.length}):\n${errors.slice(0, 25).join("\n")}`)
const crash = path.join(process.env.APPDATA || "", "AI Code Studio", "logs", "crash.log")
log(`crash.log exists: ${fs.existsSync(crash)}${fs.existsSync(crash) ? "\n" + fs.readFileSync(crash, "utf8").slice(0, 2000) : ""}`)
log(`app still running: ${exited === undefined}`)
await stopRecording()
await browser.close().catch(() => {})
child.kill()
process.exit(0)
