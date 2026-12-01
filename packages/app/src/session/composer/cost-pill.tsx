import { Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { formatCost, formatTokens, type SessionUsage } from "./usage"

/** A small running total of what this session has used: tokens, and cost when the model has a price. */
export function SessionCostPill(props: { usage: SessionUsage }) {
  const language = useLanguage()

  return (
    <div
      data-component="session-cost-pill"
      title={language.t("session.usage.hint")}
      style={{
        display: "inline-flex",
        gap: "8px",
        padding: "2px 10px",
        "font-size": "12px",
        color: "var(--text-weak)",
        "font-variant-numeric": "tabular-nums",
      }}
    >
      <span>{language.t("session.usage.tokens", { count: formatTokens(props.usage.tokens) })}</span>
      <Show when={props.usage.cost > 0} fallback={<span>{language.t("session.usage.noPrice")}</span>}>
        <span>{formatCost(props.usage.cost)}</span>
      </Show>
    </div>
  )
}
