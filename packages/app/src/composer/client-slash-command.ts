type ClientSlashCommand = {
  id: string
  trigger: string
  arguments?: boolean
  type: "builtin" | "custom"
}

export function parseSlashCommand(text: string) {
  if (!text.startsWith("/")) return
  const separator = text.search(/\s/)
  const name = text.slice(1, separator === -1 ? undefined : separator)

  return { name, input: separator === -1 ? "" : text.slice(separator).trim() }
}

export function parseClientSlashCommand(options: readonly ClientSlashCommand[], text: string) {
  const command = parseSlashCommand(text)

  if (!command) return
  const option = options.find((item) => item.type === "builtin" && item.arguments && item.trigger === command.name)

  if (!option) return

  return {
    id: option.id,
    input: command.input,
  }
}

/** `/approve [notes]` approves the plan the Plan agent wrote and hands the work to the Build agent. */
export function parseApprovePlan(text: string) {
  const command = parseSlashCommand(text)

  if (!command || command.name !== "approve") return

  return { input: command.input }
}

export function approvePlanMessage(notes: string) {
  const base =
    "I approve the plan above. Implement it step by step, then run the project's tests and fix anything that fails."

  return notes ? `${base}\n\nNotes: ${notes}` : base
}
