import { Button } from "@opencode/ui/button"
import { TextField } from "@opencode/ui/text-field"
import { createSignal, onCleanup, onMount, Show, type Component, type JSX } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { useServerSDK } from "@/runtime/server/client"
import { formatServerError } from "@/runtime/server/errors"
import { showToast } from "@/shell/notifications/toast"
import "@/settings/settings.css"

/** Connects Google Stitch: the key is saved as the Stitch MCP server's header in the user's own global config. */
export const SettingsDesign: Component<{ headerAction?: JSX.Element }> = (props) => {
  const language = useLanguage()
  const sdk = useServerSDK()
  const [connected, setConnected] = createSignal(false)
  const [key, setKey] = createSignal("")
  const [saving, setSaving] = createSignal(false)

  const refresh = async () => {
    try {
      const entries = await sdk.api.config.get()
      const boundary = entries.findIndex((entry) => entry.type === "directory")
      const global = boundary === -1 ? entries : entries.slice(0, boundary)

      setConnected(global.some((entry) => entry.type === "document" && entry.info.mcp?.servers?.stitch !== undefined))
    } catch {
      // Keeps the last known state.
    }
  }

  onMount(() => {
    void refresh()
    onCleanup(sdk.event.on("config.updated", () => void refresh()))
  })

  const run = async (patch: { stitchKey: string } | { removeStitch: true }) => {
    if (saving()) return
    setSaving(true)
    try {
      await sdk.api.experimental.config.update(patch)
      setKey("")
      await refresh()
      showToast({
        title: language.t("removeStitch" in patch ? "settings.design.removed" : "settings.design.saved"),
      })
    } catch (cause) {
      showToast({
        variant: "error",
        title: language.t("common.requestFailed"),
        description: formatServerError(cause, language.t) ?? undefined,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div class="settings-tab-header">
        <div class="settings-tab-header-row">
          <div class="flex min-w-0 flex-col gap-1">
            <h2 class="settings-tab-title">{language.t("settings.design.title")}</h2>
            <span class="text-11-regular text-v2-text-text-muted">{language.t("settings.design.description")}</span>
          </div>
          <div class="settings-tab-header-actions">{props.headerAction}</div>
        </div>
      </div>
      <div class="settings-tab-body settings-tab-body--sectioned">
        <div class="settings-section flex flex-col gap-3">
          <span class="text-13-regular">
            {language.t(connected() ? "settings.design.connected" : "settings.design.disconnected")}
          </span>
          <TextField
            type="password"
            label={language.t("settings.design.key")}
            description={language.t("settings.design.keyHint")}
            value={key()}
            onChange={setKey}
          />
          <div class="flex flex-wrap gap-2">
            <Button
              size="normal"
              variant="neutral"
              disabled={saving() || !key().trim()}
              onClick={() => void run({ stitchKey: key() })}
            >
              {language.t("common.save")}
            </Button>
            <Show when={connected()}>
              <Button
                size="normal"
                variant="ghost-muted"
                disabled={saving()}
                onClick={() => void run({ removeStitch: true })}
              >
                {language.t("settings.design.remove")}
              </Button>
            </Show>
          </div>
          <span class="text-11-regular text-v2-text-text-muted">{language.t("settings.design.usage")}</span>
        </div>
      </div>
    </>
  )
}
