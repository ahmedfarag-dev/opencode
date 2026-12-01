import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { TextField } from "@opencode/ui/text-field"
import { createSignal, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { useServerSDK } from "@/runtime/server/client"
import { formatServerError } from "@/runtime/server/errors"
import { showToast } from "@/shell/notifications/toast"
import { validateCustomProvider, type CustomProviderError } from "./custom-provider"

/** Adds an OpenAI-compatible endpoint to the global config; its key is entered afterwards through Connect. */
export function DialogCustomProvider(props: { taken: ReadonlySet<string>; onAdded: (providerID: string) => void }) {
  const dialog = useDialog()
  const language = useLanguage()
  const serverSdk = useServerSDK()
  const [name, setName] = createSignal("")
  const [baseURL, setBaseURL] = createSignal("")
  const [models, setModels] = createSignal("")
  const [error, setError] = createSignal<CustomProviderError | undefined>()
  const [failure, setFailure] = createSignal<string | undefined>()
  const [saving, setSaving] = createSignal(false)

  const save = async () => {
    if (saving() || dialog.closing) return
    const result = validateCustomProvider({ name: name(), baseURL: baseURL(), models: models() }, props.taken)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setError(undefined)
    setFailure(undefined)
    setSaving(true)
    try {
      await serverSdk.api.experimental.config.update({ customProvider: result.value })
      dialog.close()
      showToast({
        title: language.t("settings.providers.custom.added", { name: result.value.name }),
        description: language.t("settings.providers.custom.addedHint"),
      })
      props.onAdded(result.value.id)
    } catch (cause) {
      setFailure(formatServerError(cause, language.t) ?? language.t("common.requestFailed"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog fit>
      <DialogHeader>
        <DialogTitleGroup
          title={language.t("settings.providers.custom.title")}
          description={language.t("settings.providers.custom.description")}
        />
      </DialogHeader>
      <div class="flex flex-col gap-4 px-6 pb-2">
        <TextField
          autofocus
          label={language.t("settings.providers.custom.name")}
          placeholder="My provider"
          value={name()}
          onChange={setName}
          validationState={error() === "name" ? "invalid" : "valid"}
          error={error() === "name" ? language.t("settings.providers.custom.error.name") : undefined}
        />
        <TextField
          label={language.t("settings.providers.custom.baseURL")}
          placeholder="https://api.example.com/v1"
          value={baseURL()}
          onChange={setBaseURL}
          validationState={error() === "baseURL" ? "invalid" : "valid"}
          error={error() === "baseURL" ? language.t("settings.providers.custom.error.baseURL") : undefined}
        />
        <TextField
          label={language.t("settings.providers.custom.models")}
          description={language.t("settings.providers.custom.modelsHint")}
          placeholder="model-id-1, model-id-2"
          value={models()}
          onChange={setModels}
          validationState={error() === "models" ? "invalid" : "valid"}
          error={error() === "models" ? language.t("settings.providers.custom.error.models") : undefined}
        />
        <Show when={failure()}>{(message) => <p role="alert">{message()}</p>}</Show>
      </div>
      <DialogFooter>
        <Button variant="ghost" disabled={saving()} onClick={() => dialog.close()}>
          {language.t("common.cancel")}
        </Button>
        <Button variant="neutral" disabled={saving()} onClick={() => void save()}>
          {language.t("common.save")}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}
