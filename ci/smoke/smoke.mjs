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

await sleep(12000)
await shot("home-screen")

// a tiny local web page so the live preview has something to show
import http from "node:http"
http.createServer((req, res) => { res.setHeader("content-type", "text/html"); res.end(`<html><body style="font-family:sans-serif;background:#fff3cd"><h1>Preview server works</h1><p>${new Date().toISOString()}</p></body></html>`) }).listen(5173, "127.0.0.1")

const step = async (name, fn) => { try { await fn() } catch (e) { log(`STEP FAILED ${name}: ${String(e.message).slice(0, 200)}`) } }
const clickText = async (label, opts = {}) => { const t = page.getByText(label, { exact: opts.exact ?? false }).first(); await t.click({ timeout: opts.timeout ?? 6000 }) }

// open a session by sending one short prompt with the free model
await step("send first prompt", async () => {
  const box = page.locator('[contenteditable="true"], textarea').first()
  await box.click({ timeout: 8000 })
  await page.keyboard.type("Reply with the single word: ready", { delay: 20 })
  await shot("typed-prompt")
  await page.keyboard.press("Enter")
  for (let i = 0; i < 40; i++) {
    await sleep(3000)
    if (await page.locator('[data-component="studio-open"]').count()) break
  }
  await sleep(5000)
  await shot("after-first-prompt")
})

const has = async (sel) => (await page.locator(sel).count()) > 0
log(`session buttons: studio=${await has('[data-component="studio-open"]')} routing=${await has('[data-component="auto-routing-switch"]')} review=${await has('[data-component="auto-review-switch"]')} sync=${await has('[data-component="github-sync"]')} pull=${await has('[data-component="github-pull"]')}`)

await step("cost pill", async () => { await shot("cost-pill-and-bar") })

await step("auto review toggle", async () => {
  const b = page.locator('[data-component="auto-review-switch"]')
  log("review before: " + (await b.innerText()))
  await b.click({ timeout: 5000 })
  log("review after: " + (await b.innerText()))
  await shot("auto-review-on")
})

await step("routing toggle", async () => {
  const b = page.locator('[data-component="auto-routing-switch"]')
  log("routing before: " + (await b.innerText()))
  await b.click({ timeout: 5000 })
  log("routing after: " + (await b.innerText()))
  await shot("routing-on")
  await b.click({ timeout: 5000 })
})

await step("studio", async () => {
  await page.locator('[data-component="studio-open"]').click({ timeout: 6000 })
  await sleep(1500)
  await shot("studio-open")
  await page.locator('[data-component="studio-preview-address"]').fill("5173")
  await page.keyboard.press("Enter")
  await sleep(4000)
  await shot("studio-live-preview-5173")
  const frame = page.frameLocator('[data-component="studio-preview-frame"]')
  log("preview frame text: " + (await frame.locator("body").innerText({ timeout: 5000 }).catch((e) => "ERR " + e.message.slice(0, 100))))
  await page.getByText("Auto refresh: off").click({ timeout: 4000 }).catch(() => {})
  await sleep(4500)
  await shot("studio-auto-refresh")
  await page.locator('[data-component="studio-tab-team"]').click({ timeout: 5000 })
  await page.locator('[data-component="studio-team-goal"]').fill("add a settings page with dark mode")
  await shot("studio-team")
  await page.locator('[data-component="studio-tab-flutter"]').click({ timeout: 5000 })
  await shot("studio-flutter")
  await page.getByText("Check Flutter").click({ timeout: 5000 })
  await sleep(8000)
  await shot("after-check-flutter-shell-output")
})

await step("sync button", async () => {
  await page.locator('[data-component="github-sync"]').click({ timeout: 5000 })
  await sleep(8000)
  await shot("after-sync-click")
})

await step("agent picker: plan and advisor", async () => {
  await page.keyboard.press("Escape")
  const box = page.locator('[contenteditable="true"], textarea').first()
  await box.click({ timeout: 5000 })
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Control+.")
    await sleep(1200)
    const cur = await page.evaluate(() => [...document.querySelectorAll("button,[data-component]")].map((e) => (e.innerText || "").trim()).filter((t) => /^(Build|Plan|Advisor|Explore|General)/.test(t)).slice(0, 6).join(" ; "))
    log("agent cycle " + i + ": " + cur)
    await shot("agent-cycle-" + i)
  }
})

await step("slash commands", async () => {
  const box = page.locator('[contenteditable="true"], textarea').first()
  await box.click({ timeout: 5000 })
  await page.keyboard.type("/", { delay: 30 })
  await sleep(1500)
  await shot("slash-menu")
  await page.keyboard.type("approve", { delay: 30 })
  await sleep(1000)
  await shot("slash-approve")
  await page.keyboard.press("Escape")
})

await step("themes", async () => {
  const sessionUrl = page.url()
  void sessionUrl
  log("LS keys: " + (await page.evaluate(() => Object.keys(localStorage).filter((k) => /theme|color/i.test(k)).map((k) => k + "=" + localStorage.getItem(k).slice(0, 40)).join(" ; "))))
  for (const id of ["ai-obsidian", "ai-paper", "ai-aurora"]) {
    for (const scheme of ["dark", "light"]) {
      await page.evaluate(([i, c]) => { localStorage.setItem("opencode-theme-id", i); localStorage.setItem("opencode-color-scheme", c) }, [id, scheme])
      await page.reload(); await sleep(5000)
      await shot(`theme-${id}-${scheme}-session`)
      log(`theme ${id}/${scheme}: html data-theme=${await page.evaluate(() => document.documentElement.dataset.theme + "/" + document.documentElement.dataset.colorScheme)} title=${await page.title()}`)
      if (scheme === "dark") {
        await page.locator('[data-component="studio-open"]').click({ timeout: 5000 }).catch(() => {}); await sleep(1500)
        await shot(`theme-${id}-studio`)
        await page.keyboard.press("Escape"); await sleep(500)
        const tabText = await page.evaluate(() => { const bs = [...document.querySelectorAll("button,[role=tab],a")]; const i = bs.findIndex((b) => (b.getAttribute("aria-label") || b.innerText || "").trim() === "Close tab"); return i > 0 ? bs[i - 1].innerText.trim().replace(/^D\s+/, "") : "" }).catch(() => "")
        await page.getByRole("button", { name: "Home" }).first().click({ timeout: 5000 }).catch((e) => log("home click failed " + e.message.slice(0, 80)))
        await sleep(3000)
        await shot(`theme-${id}-home`)
        await page.goBack().catch(() => {}); await sleep(3000)
        if (!(await page.locator('[data-component="studio-open"]').count())) { await page.getByText(tabText || "Session", { exact: true }).first().click({ timeout: 4000 }).catch((e) => log("tab click failed " + e.message.slice(0, 60))); await sleep(2500) }
      }
    }
  }
  const tg = page.locator('[data-component="theme-toggle"]')
  log("toggle present: " + (await tg.count()) + " text before: " + (await tg.innerText().catch(() => "")))
  await tg.click({ timeout: 5000 }).catch((e) => log("toggle click failed " + e.message.slice(0, 80)))
  await sleep(1500); await shot("theme-toggle-clicked")
  log("undo button present: " + (await page.locator('[data-component="undo-last-change"]').count()))
  await page.locator('[data-component="undo-last-change"]').click({ timeout: 4000 }).catch(() => {})
  await sleep(2500); await shot("after-undo-click")
  log("expanded shell blocks: " + (await page.locator('[data-component="shell-output"], [data-component="bash-output"]').count()))
})

await step("dangerous command prompt", async () => {
  const box = page.locator('[contenteditable="true"], textarea').first()
  await box.click({ timeout: 5000 })
  await page.keyboard.press("Control+a"); await page.keyboard.press("Backspace")
  const agent = () => page.evaluate(() => [...document.querySelectorAll("button")].map((b) => b.innerText.trim()).find((t) => /^(Build|Plan|Advisor|Explore|General)$/.test(t)) ?? "?")
  for (let i = 0; i < 6 && (await agent()) !== "Build"; i++) { await page.keyboard.press("Control+."); await sleep(900) }
  log("agent before dangerous command: " + (await agent()))
  await page.locator('[contenteditable="true"], textarea').first().click({ timeout: 5000 })
  await page.keyboard.type("Run this exact shell command and nothing else: rm -rf smoke-temp-dir", { delay: 15 })
  await page.keyboard.press("Enter")
  for (let i = 0; i < 16; i++) { await sleep(5000); if (await page.getByText(/allow once|allow always|reject|deny/i).count()) break }
  await shot("dangerous-command-confirmation")
  log("permission prompt text: " + (await page.evaluate(() => document.body.innerText.match(/.{0,80}(Allow|permission).{0,120}/i)?.[0] ?? "none")))
})

await step("settings", async () => {
  await page.keyboard.press("Control+,")
  await sleep(2500)
  await shot("settings-shortcut")
  const names = await page.evaluate(() => [...document.querySelectorAll("button,[role=tab],a")].map((e) => e.innerText.trim().replace(/\s+/g, " ")).filter(Boolean).slice(0, 80))
  log("settings buttons: " + names.join(" ; "))
  for (const label of ["Prompts", "Design (Stitch)", "Providers", "Models"]) {
    await step(`settings ${label}`, async () => {
      await clickText(label, { timeout: 4000 }); await sleep(1500); await shot(`settings-${label.replace(/\W+/g, "")}`)
      if (label === "Providers") {
        await page.getByText("Add custom provider").first().click({ timeout: 5000 }); await sleep(1500); await shot("custom-provider-dialog")
        log("dialog text: " + (await page.evaluate(() => document.querySelector("[role=dialog]")?.innerText?.slice(0, 600) ?? "none")))
        await page.keyboard.press("Escape"); await sleep(800)
      }
      if (label === "Prompts") {
        const names = await page.evaluate(() => [...document.querySelectorAll("button")].map((e) => e.innerText.trim()).filter(Boolean))
        log("prompts buttons: " + names.join(" ; "))
      }
    })
  }
})

for (const dir of [path.join(process.env.APPDATA || "", "AI Code Studio", "logs"), path.join(process.env.APPDATA || "", "AI Code Studio")]) {
  try { for (const f of fs.readdirSync(dir)) { const fp = path.join(dir, f); if (fs.statSync(fp).isFile() && /log|txt/i.test(f)) { const hits = fs.readFileSync(fp, "utf8").split("\n").filter((l) => /updat/i.test(l)).slice(-25); if (hits.length) log(`UPDATER LOG ${fp}:\n` + hits.join("\n").slice(0, 3500)) } } } catch {}
}
await step("animated background", async () => {
  const dir = path.join(out, "bgmedia"); fs.mkdirSync(dir, { recursive: true })
  const src = ["-y", "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=15", "-t", "3"]
  const makers = {
    "mp4": [...src, "-c:v", "libx264", "-pix_fmt", "yuv420p", path.join(dir, "t.mp4")],
    "webm": [...src, "-c:v", "libvpx-vp9", "-b:v", "300k", path.join(dir, "t.webm")],
    "gif": [...src, path.join(dir, "t.gif")],
    "webp": [...src, "-c:v", "libwebp", "-loop", "0", path.join(dir, "t.webp")],
    "apng": [...src, "-f", "apng", "-plays", "0", path.join(dir, "t.apng")],
  }
  for (const [k, args] of Object.entries(makers)) { const r = spawnSync("ffmpeg", args, { encoding: "utf8" }); log(`bg make ${k}: exit ${r.status} size ${fs.existsSync(args.at(-1)) ? fs.statSync(args.at(-1)).size : 0}`) }
  await page.keyboard.press("Control+,"); await sleep(1500)
  await clickText("Appearance", { timeout: 5000 }).catch(() => {}); await sleep(1500)
  const input = page.locator('input[data-action="bg-file"]').first()
  log("bg file input present: " + (await input.count()))
  for (const k of ["mp4", "webm", "gif", "webp", "apng"]) {
    const f = path.join(dir, "t." + k)
    if (!fs.existsSync(f) || fs.statSync(f).size === 0) { log(`bg ${k}: skipped (file not made)`); continue }
    await input.setInputFiles(f); await sleep(2500)
    const info = await page.evaluate(async () => {
      const el = document.querySelector("#aics-animated-background [data-aics-bg-media]")
      if (!el) return "no media element"
      const cs = getComputedStyle(el.parentElement)
      if (el.tagName === "VIDEO") { const a = el.currentTime; await new Promise((r) => setTimeout(r, 1200)); return `video ${el.videoWidth}x${el.videoHeight} t ${a.toFixed(2)}->${el.currentTime.toFixed(2)} paused=${el.paused} blend=${cs.mixBlendMode} opacity=${cs.opacity}` }
      return `img ${el.naturalWidth}x${el.naturalHeight} complete=${el.complete} blend=${cs.mixBlendMode} opacity=${cs.opacity}`
    })
    log(`bg ${k}: ${info}`)
    await shot("bg-settings-" + k)
    await page.keyboard.press("Escape"); await sleep(600)
    await shot("bg-app-" + k)
    await page.keyboard.press("Control+,"); await sleep(1200)
    await clickText("Appearance", { timeout: 4000 }).catch(() => {}); await sleep(800)
  }
  await input.setInputFiles(path.join(dir, "t.mp4")).catch(() => {}); await sleep(1500)
  await page.locator('input[data-action="bg-opacity"]').first().fill("70").catch((e) => log("opacity fill failed " + String(e.message).slice(0, 80)))
  await sleep(500); await shot("bg-opacity-70")
  await page.locator('input[data-action="bg-paused"]').first().check().catch(() => {})
  await sleep(800)
  log("bg paused video: " + (await page.evaluate(() => document.querySelector("#aics-animated-background video")?.paused)))
  await page.locator('input[data-action="bg-paused"]').first().uncheck().catch(() => {})
  await page.keyboard.press("Escape"); await sleep(500)
  // persistence: reload the page and check the background comes back
  await page.reload().catch(() => {}); await sleep(6000)
  log("bg after reload: " + (await page.evaluate(() => { const v = document.querySelector("#aics-animated-background video"); return v ? `video ${v.videoWidth}x${v.videoHeight} t=${v.currentTime.toFixed(2)}` : "none" })))
  await shot("bg-after-reload")
  await page.keyboard.press("Control+,"); await sleep(1200); await clickText("Appearance", { timeout: 4000 }).catch(() => {}); await sleep(800)
  await page.locator('button[data-action="bg-remove"]').first().click({ timeout: 4000 }).catch((e) => log("remove click failed"))
  await sleep(800)
  log("bg after remove: " + (await page.evaluate(() => document.querySelector("#aics-animated-background [data-aics-bg-media]") ? "still there" : "gone")))
  await page.keyboard.press("Escape"); await sleep(500)
})

await step("in-app update", async () => {
  await page.keyboard.press("Escape")
  const ub = page.locator("button, [role=button]").filter({ hasText: /^\s*Update\s*$/ }).first()
  let present = await ub.count()
  if (!present) { await page.getByText("Back to app").first().click({ timeout: 3000 }).catch(() => {}); await sleep(1500); present = await ub.count() }
  log("update button present: " + present)
  if (!present) return
  await shot("update-available")
  await ub.click({ timeout: 5000 })
  for (let i = 0; i < 12; i++) {
    await sleep(10000)
    const t = await page.evaluate(() => document.body.innerText.slice(0, 600).replace(/\n+/g, " | ")).catch(() => "page gone")
    log(`update t+${(i + 1) * 10}s: ${t.slice(0, 300)} | exited=${exited}`)
    if (i === 1 || i === 5) await shot("update-progress-" + i)
    if (exited !== undefined) break
  }
})

log(`console/page errors (${errors.length}):\n${errors.slice(0, 25).join("\n")}`)
const crash = path.join(process.env.APPDATA || "", "AI Code Studio", "logs", "crash.log")
log(`crash.log exists: ${fs.existsSync(crash)}${fs.existsSync(crash) ? "\n" + fs.readFileSync(crash, "utf8").slice(0, 2000) : ""}`)
log(`app still running: ${exited === undefined}`)
await stopRecording()
await browser.close().catch(() => {})
child.kill()
process.exit(0)
