import { createSignal, For, Show, type Component, type JSX } from "solid-js"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody } from "@opencode/ui/dialog"
import "./studio.css"
import {
  findPreviewUrl,
  FLUTTER_CI_PROMPT,
  FLUTTER_NEW_PROMPT,
  flutterCommand,
  normalizePreviewUrl,
  PREVIEW_PORTS,
  PREVIEW_START_PROMPT,
  teamPrompt,
  type FlutterAction,
} from "./studio"

type Tab = "preview" | "team" | "flutter"

export type StudioActions = {
  /** Sends a message to the agent in the current session. */
  prompt(text: string): void
  /** Runs a shell line in the current session; its output shows in the timeline. */
  shell(command: string): void
  /** Text of the agent's messages, used to find a reported preview address. */
  assistantTexts(): string[]
  /** Which tab to open first. */
  tab?: Tab
}

const button: JSX.CSSProperties = {
  "font-size": "13px",
  padding: "6px 12px",
  border: "1px solid var(--border-weak-base, #8884)",
  "border-radius": "6px",
  background: "none",
  color: "var(--text-strong)",
  cursor: "pointer",
}

const muted: JSX.CSSProperties = { "font-size": "12px", color: "var(--text-weak)", margin: "4px 0" }

export const StudioDialog: Component<{ actions: StudioActions }> = (props) => {
  const dialog = useDialog()
  const [tab, setTab] = createSignal<Tab>(props.actions.tab ?? "preview")
  const [address, setAddress] = createSignal("")
  const [shown, setShown] = createSignal<string | undefined>()
  const [reload, setReload] = createSignal(0)
  const [auto, setAuto] = createSignal(false)
  const [bad, setBad] = createSignal(false)
  const [goal, setGoal] = createSignal("")
  const [idea, setIdea] = createSignal("")
  let timer: ReturnType<typeof setInterval> | undefined

  const open = (value: string) => {
    const url = normalizePreviewUrl(value)

    setBad(!url)
    if (url) {
      setAddress(url)
      setShown(url)
      setReload((n) => n + 1)
    }
  }

  const toggleAuto = () => {
    const next = !auto()

    setAuto(next)
    if (timer) clearInterval(timer)
    timer = next ? setInterval(() => setReload((n) => n + 1), 3000) : undefined
  }

  const send = (text: string | undefined, close = true) => {
    if (!text) return
    props.actions.prompt(text)
    if (close) dialog.close()
  }

  const run = (action: FlutterAction) => {
    props.actions.shell(flutterCommand(action))
    dialog.close()
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "preview", label: "Live preview" },
    { id: "team", label: "Team (design / code / test)" },
    { id: "flutter", label: "Flutter and APK" },
  ]

  return (
    <Dialog size="large" fit>
      <div data-component="studio-dialog">
        <div data-slot="studio-title">Studio</div>
        <DialogBody>
          <div style={{ display: "flex", gap: "8px", "margin-bottom": "12px" }}>
            <For each={tabs}>
              {(item) => (
                <button
                  type="button"
                  data-component={`studio-tab-${item.id}`}
                  style={{
                    ...button,
                    "font-weight": tab() === item.id ? "600" : "400",
                    opacity: tab() === item.id ? 1 : 0.7,
                  }}
                  onClick={() => setTab(item.id)}
                >
                  {item.label}
                </button>
              )}
            </For>
          </div>

          <Show when={tab() === "preview"}>
            <div style={{ display: "flex", gap: "8px", "flex-wrap": "wrap", "align-items": "center" }}>
              <input
                data-component="studio-preview-address"
                value={address()}
                placeholder="3000, localhost:5173 or a full http(s) address"
                onInput={(event) => setAddress(event.currentTarget.value)}
                onKeyDown={(event) => event.key === "Enter" && open(address())}
                style={{ flex: "1", "min-width": "240px", padding: "6px 8px" }}
              />
              <button type="button" style={button} onClick={() => open(address())}>
                Open
              </button>
              <button type="button" style={button} onClick={() => setReload((n) => n + 1)} disabled={!shown()}>
                Reload
              </button>
              <button type="button" style={{ ...button, "font-weight": auto() ? "600" : "400" }} onClick={toggleAuto}>
                {auto() ? "Auto refresh: on (3 s)" : "Auto refresh: off"}
              </button>
            </div>
            <div style={{ display: "flex", gap: "6px", "margin-top": "8px", "flex-wrap": "wrap" }}>
              <For each={PREVIEW_PORTS}>
                {(port) => (
                  <button type="button" style={button} onClick={() => open(String(port))}>
                    :{port}
                  </button>
                )}
              </For>
              <button
                type="button"
                style={button}
                onClick={() => {
                  const found = findPreviewUrl(props.actions.assistantTexts())

                  if (found) open(found)
                  else setBad(true)
                }}
              >
                Use the address the agent reported
              </button>
              <button type="button" style={button} onClick={() => send(PREVIEW_START_PROMPT)}>
                Ask the agent to start the dev server
              </button>
            </div>
            <Show when={bad()}>
              <p style={{ ...muted, color: "var(--text-critical-base, #c33)" }}>
                No usable address yet. Type a port or an http(s) address, or ask the agent to start the server first.
              </p>
            </Show>
            <p style={muted}>
              Pages with hot reload update by themselves; for others turn Auto refresh on. Only http and https addresses
              open here.
            </p>
            <Show
              when={shown()}
              fallback={<p style={muted}>Nothing open yet. Start your app, then pick its port above.</p>}
            >
              {(url) => (
                // A new number in the list makes a new frame, which is how Reload and Auto refresh work.
                <For each={[reload()]}>
                  {() => (
                    <iframe
                      data-component="studio-preview-frame"
                      title="Live preview"
                      src={url()}
                      style={{
                        width: "100%",
                        height: "55vh",
                        border: "1px solid var(--border-weak-base, #8884)",
                        "margin-top": "8px",
                        background: "white",
                      }}
                    />
                  )}
                </For>
              )}
            </Show>
          </Show>

          <Show when={tab() === "team"}>
            <p style={muted}>
              Describe the job. The main agent starts a Designer and a Coder at the same time, then a Tester, and gives
              you one summary. Each role is its own sub-agent that you can open from the timeline.
            </p>
            <textarea
              data-component="studio-team-goal"
              value={goal()}
              rows={4}
              placeholder="For example: add a settings page with dark mode and save it to local storage"
              onInput={(event) => setGoal(event.currentTarget.value)}
              style={{ width: "100%", padding: "6px 8px" }}
            />
            <div style={{ "margin-top": "8px" }}>
              <button type="button" style={button} disabled={!goal().trim()} onClick={() => send(teamPrompt(goal()))}>
                Start the team
              </button>
            </div>
          </Show>

          <Show when={tab() === "flutter"}>
            <p style={muted}>
              These run in your project folder. Flutter must be installed on this computer for the local steps; without
              it, use "Build APK on GitHub".
            </p>
            <div style={{ display: "flex", gap: "8px", "flex-wrap": "wrap" }}>
              <button type="button" style={button} onClick={() => run("doctor")}>
                Check Flutter
              </button>
              <button type="button" style={button} onClick={() => run("create")}>
                flutter create here
              </button>
              <button type="button" style={button} onClick={() => run("check")}>
                Analyze and test
              </button>
              <button type="button" style={button} onClick={() => run("apk-debug")}>
                Build debug APK
              </button>
              <button type="button" style={button} onClick={() => run("apk-release")}>
                Build release APK
              </button>
              <button type="button" style={button} onClick={() => send(FLUTTER_CI_PROMPT)}>
                Build APK on GitHub
              </button>
            </div>
            <p style={muted}>The APK appears in build/app/outputs/flutter-apk/ after a local build.</p>
            <input
              data-component="studio-flutter-idea"
              value={idea()}
              placeholder="Describe a new app and let the agent create it"
              onInput={(event) => setIdea(event.currentTarget.value)}
              style={{ width: "100%", padding: "6px 8px", "margin-top": "8px" }}
            />
            <div style={{ "margin-top": "8px" }}>
              <button
                type="button"
                style={button}
                disabled={!idea().trim()}
                onClick={() => send(FLUTTER_NEW_PROMPT(idea()))}
              >
                Create the app with the agent
              </button>
            </div>
          </Show>
        </DialogBody>
      </div>
    </Dialog>
  )
}
