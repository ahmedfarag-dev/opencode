import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { TextField } from "@opencode/ui/text-field"
import { createSignal, For, onCleanup, onMount, Show, type Component, type JSX } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { useServerSDK } from "@/runtime/server/client"
import { formatServerError } from "@/runtime/server/errors"
import { SettingsList } from "@/settings/list"
import { showToast } from "@/shell/notifications/toast"
import {
  STARTER_PROMPTS,
  exportPrompts,
  groupPrompts,
  importPrompts,
  promptKey,
  promptsFromCommands,
  type ImportedPrompt,
  type SavedPrompt,
} from "./prompts"
import "@/settings/settings.css"

type ServerSDK = ReturnType<typeof useServerSDK>

function DialogEditPrompt(props: {
  prompt: SavedPrompt | undefined
  folders: readonly string[]
  taken: ReadonlySet<string>
  onSave: (prompt: ImportedPrompt, previousKey: string | undefined) => Promise<void>
}) {
  const dialog = useDialog()
  const language = useLanguage()
  const [folder, setFolder] = createSignal(props.prompt?.folder ?? "")
  const [name, setName] = createSignal(props.prompt?.name ?? "")
  const [description, setDescription] = createSignal(props.prompt?.description ?? "")
  const [template, setTemplate] = createSignal(props.prompt?.template ?? "")
  const [error, setError] = createSignal<"name" | "template" | "exists" | undefined>()
  const [saving, setSaving] = createSignal(false)

  const save = async () => {
    if (saving() || dialog.closing) return
    const key = promptKey(folder(), name())
    if (!key) return setError("name")
    if (!template().trim()) return setError("template")
    if (key !== props.prompt?.key && props.taken.has(key)) return setError("exists")
    setError(undefined)
    setSaving(true)
    try {
      await props.onSave({ key, template: template(), description: description().trim() }, props.prompt?.key)
      dialog.close()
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
    <Dialog fit>
      <DialogHeader>
        <DialogTitleGroup
          title={language.t(props.prompt ? "settings.prompts.edit" : "settings.prompts.new")}
          description={language.t("settings.prompts.editHint")}
        />
      </DialogHeader>
      <div class="flex flex-col gap-4 px-6 pb-2">
        <TextField
          autofocus
          label={language.t("settings.prompts.field.name")}
          placeholder="review"
          value={name()}
          onChange={setName}
          validationState={error() === "name" || error() === "exists" ? "invalid" : "valid"}
          error={
            error() === "name"
              ? language.t("settings.prompts.error.name")
              : error() === "exists"
                ? language.t("settings.prompts.error.exists")
                : undefined
          }
        />
        <TextField
          label={language.t("settings.prompts.field.folder")}
          description={props.folders.length ? props.folders.join(", ") : undefined}
          placeholder="templates"
          value={folder()}
          onChange={setFolder}
        />
        <TextField
          label={language.t("settings.prompts.field.description")}
          value={description()}
          onChange={setDescription}
        />
        <TextField
          multiline
          label={language.t("settings.prompts.field.template")}
          description={language.t("settings.prompts.templateHint")}
          value={template()}
          onChange={setTemplate}
          validationState={error() === "template" ? "invalid" : "valid"}
          error={error() === "template" ? language.t("settings.prompts.error.template") : undefined}
        />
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

async function loadPrompts(sdk: ServerSDK): Promise<SavedPrompt[]> {
  const entries = await sdk.api.config.get()
  const boundary = entries.findIndex((entry) => entry.type === "directory")
  const global = boundary === -1 ? entries : entries.slice(0, boundary)
  // Later documents override earlier ones, as in config loading.
  const commands = Object.assign(
    {},
    ...global.map((entry) => (entry.type === "document" ? (entry.info.commands ?? {}) : {})),
  ) as Record<string, { template?: string; description?: string }>
  return promptsFromCommands(commands)
}

export const SettingsPrompts: Component<{ headerAction?: JSX.Element }> = (props) => {
  const dialog = useDialog()
  const language = useLanguage()
  const serverSdk = useServerSDK()
  const [prompts, setPrompts] = createSignal<SavedPrompt[]>([])
  const [loaded, setLoaded] = createSignal(false)
  const [confirming, setConfirming] = createSignal<string | undefined>()
  let fileInput: HTMLInputElement | undefined

  const refresh = async () => {
    try {
      setPrompts(await loadPrompts(serverSdk))
    } catch {
      // Keeps the last list; a failed read must not look like an empty library.
    } finally {
      setLoaded(true)
    }
  }

  onMount(() => {
    void refresh()
    onCleanup(serverSdk.event.on("config.updated", () => void refresh()))
  })

  const fail = (cause: unknown) =>
    showToast({
      variant: "error",
      title: language.t("common.requestFailed"),
      description: formatServerError(cause, language.t) ?? undefined,
    })

  const write = async (prompt: ImportedPrompt) => {
    await serverSdk.api.experimental.config.update({
      command: { name: prompt.key, template: prompt.template, description: prompt.description || undefined },
    })
  }

  const edit = (prompt: SavedPrompt | undefined) =>
    void dialog.show(() => (
      <DialogEditPrompt
        prompt={prompt}
        folders={[
          ...new Set(
            prompts()
              .map((item) => item.folder)
              .filter(Boolean),
          ),
        ]}
        taken={new Set(prompts().map((item) => item.key))}
        onSave={async (next, previousKey) => {
          await write(next)
          if (previousKey && previousKey !== next.key)
            await serverSdk.api.experimental.config.update({ removeCommand: previousKey })
          await refresh()
        }}
      />
    ))

  const remove = async (prompt: SavedPrompt) => {
    setConfirming(undefined)
    try {
      await serverSdk.api.experimental.config.update({ removeCommand: prompt.key })
      await refresh()
    } catch (cause) {
      fail(cause)
    }
  }

  const addMany = async (items: readonly ImportedPrompt[]) => {
    const existing = new Set(prompts().map((item) => item.key))
    const fresh = items.filter((item) => !existing.has(item.key))
    try {
      for (const item of fresh) await write(item)
      await refresh()
    } catch (cause) {
      fail(cause)
      return 0
    }
    return fresh.length
  }

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([exportPrompts(prompts())], { type: "application/json" }))
    const link = document.createElement("a")
    link.href = url
    link.download = "prompts.json"
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const importFile = async (file: File | undefined) => {
    if (!file) return
    const result = importPrompts(await file.text())
    if (!result.ok) {
      showToast({ variant: "error", title: language.t("settings.prompts.import.invalid") })
      return
    }
    const added = await addMany(result.prompts)
    showToast({
      title: language.t("settings.prompts.import.done", { count: added }),
      description:
        result.prompts.length - added + result.skipped > 0 ? language.t("settings.prompts.import.skipped") : undefined,
    })
  }

  const addStarters = async () => {
    const added = await addMany(STARTER_PROMPTS)
    showToast({ title: language.t("settings.prompts.starters.done", { count: added }) })
  }

  return (
    <>
      <div class="settings-tab-header">
        <div class="settings-tab-header-row">
          <div class="flex min-w-0 flex-col gap-1">
            <h2 class="settings-tab-title">{language.t("settings.prompts.title")}</h2>
            <span class="text-11-regular text-v2-text-text-muted">{language.t("settings.prompts.description")}</span>
          </div>
          <div class="settings-tab-header-actions">{props.headerAction}</div>
        </div>
      </div>

      <div class="settings-tab-body settings-tab-body--sectioned">
        <div class="settings-section">
          <div class="flex flex-wrap gap-2">
            <Button size="normal" variant="neutral" icon="plus" onClick={() => edit(undefined)}>
              {language.t("settings.prompts.new")}
            </Button>
            <Button size="normal" variant="ghost-muted" onClick={() => void addStarters()}>
              {language.t("settings.prompts.starters")}
            </Button>
            <Button size="normal" variant="ghost-muted" onClick={() => fileInput?.click()}>
              {language.t("settings.prompts.import")}
            </Button>
            <Button size="normal" variant="ghost-muted" disabled={prompts().length === 0} onClick={exportFile}>
              {language.t("settings.prompts.export")}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(event) => {
                void importFile(event.currentTarget.files?.[0])
                event.currentTarget.value = ""
              }}
            />
          </div>
        </div>

        <Show
          when={prompts().length > 0}
          fallback={
            <Show when={loaded()}>
              <div class="settings-provider-empty">{language.t("settings.prompts.empty")}</div>
            </Show>
          }
        >
          <For each={groupPrompts(prompts())}>
            {(group) => (
              <div class="settings-section">
                <h3 class="settings-section-title">{group.folder || language.t("settings.prompts.unfiled")}</h3>
                <SettingsList variant="catalog">
                  <For each={group.prompts}>
                    {(prompt) => (
                      <div class="settings-provider-row">
                        <div class="settings-provider-copy">
                          <div class="settings-provider-main">
                            <span class="settings-provider-name">/{prompt.key}</span>
                          </div>
                          <p class="settings-provider-description">
                            {prompt.description || prompt.template.slice(0, 120)}
                          </p>
                        </div>
                        <div class="flex gap-2">
                          <Button size="normal" variant="ghost-muted" onClick={() => edit(prompt)}>
                            {language.t("common.edit")}
                          </Button>
                          <Show
                            when={confirming() === prompt.key}
                            fallback={
                              <Button size="normal" variant="ghost-muted" onClick={() => setConfirming(prompt.key)}>
                                {language.t("common.delete")}
                              </Button>
                            }
                          >
                            <Button size="normal" variant="danger" onClick={() => void remove(prompt)}>
                              {language.t("settings.prompts.confirmDelete")}
                            </Button>
                          </Show>
                        </div>
                      </div>
                    )}
                  </For>
                </SettingsList>
              </div>
            )}
          </For>
        </Show>
      </div>
    </>
  )
}
