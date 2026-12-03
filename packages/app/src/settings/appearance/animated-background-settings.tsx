import { Component, createSignal, onCleanup, Show } from "solid-js"
import { SettingsRow } from "@/settings/row"
import {
  backgroundError,
  backgroundState,
  chooseBackground,
  onBackgroundChange,
  removeBackground,
  updateBackground,
} from "./animated-background"
import { BACKGROUND_ACCEPT } from "./animated-background-model"

export const AnimatedBackgroundSetting: Component = () => {
  const [state, setState] = createSignal({ ...backgroundState() })
  const [error, setError] = createSignal(backgroundError.current)
  const stop = onBackgroundChange(() => {
    setState({ ...backgroundState() })
    setError(backgroundError.current)
  })
  onCleanup(stop)
  let input: HTMLInputElement | undefined

  return (
    <SettingsRow
      title="Animated background"
      description="Use a video (MP4, WebM) or animated image (GIF, WebP, APNG) as the app background. It plays muted and loops. Stays on this PC."
      align="start"
    >
      <div data-component="animated-background-setting" class="flex flex-col gap-2 w-full sm:w-[260px]">
        <input
          ref={input}
          data-action="bg-file"
          type="file"
          accept={BACKGROUND_ACCEPT}
          class="hidden"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ""
            if (file) void chooseBackground(file)
          }}
        />
        <div class="flex gap-2 flex-wrap">
          <button data-action="bg-choose" type="button" class="settings-link" onClick={() => input?.click()}>
            {state().name ? "Change file" : "Choose file"}
          </button>
          <Show when={state().name}>
            <button data-action="bg-remove" type="button" class="settings-link" onClick={() => void removeBackground()}>
              Remove
            </button>
          </Show>
        </div>
        <Show when={state().name}>
          <div data-slot="bg-name" class="text-12-regular break-all opacity-80">
            {state().name}
          </div>
          <label class="flex items-center gap-2 text-12-regular">
            <input
              data-action="bg-enabled"
              type="checkbox"
              checked={state().enabled}
              onChange={(event) => updateBackground({ enabled: event.currentTarget.checked })}
            />
            Show background
          </label>
          <label class="flex items-center gap-2 text-12-regular">
            <input
              data-action="bg-paused"
              type="checkbox"
              checked={state().paused}
              onChange={(event) => updateBackground({ paused: event.currentTarget.checked })}
            />
            Pause animation (saves battery)
          </label>
          <label class="flex flex-col gap-1 text-12-regular">
            Strength
            <input
              data-action="bg-opacity"
              type="range"
              min="5"
              max="90"
              value={Math.round(state().opacity * 100)}
              onInput={(event) => updateBackground({ opacity: Number(event.currentTarget.value) / 100 })}
            />
          </label>
        </Show>
        <Show when={error()}>
          <div data-slot="bg-error" class="text-12-regular" style={{ color: "var(--v2-text-text-danger, #e5484d)" }}>
            {error()}
          </div>
        </Show>
      </div>
    </SettingsRow>
  )
}
