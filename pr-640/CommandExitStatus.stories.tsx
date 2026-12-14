import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react"
import type { AgentStreamOpener } from "../../run"
import { Conversation } from "../../run/workflow-conversation"

// Two command calls as a producer reports them: a reported failure (exit 127) and a success (exit 0).
const start = Date.UTC(2026, 11, 14, 12, 0, 0)
const rows = [
  { kind: "user", text: "Run the two checks and report what each returned." },
  { kind: "tool-call", toolCallId: "a", toolName: "bash", args: { command: "first" } },
  { kind: "tool-result", toolCallId: "a", toolName: "bash", status: "error", exitCode: 127, result: { error: "first failed" } },
  { kind: "tool-call", toolCallId: "b", toolName: "command_execution", args: { command: "second" } },
  { kind: "tool-result", toolCallId: "b", toolName: "command_execution", exitCode: 0, result: "second succeeded" },
  { kind: "text", text: "The first command exited 127; the second exited 0." },
]

const opener: AgentStreamOpener = () => {
  const listeners = new Map<string, ((event: MessageEvent<string>) => void)[]>()
  const timer = setTimeout(() => {
    const events = rows.map((event, seq) => ({ seq, at: new Date(start + seq * 2_000).toISOString(), event }))
    for (const listener of listeners.get("rows") ?? []) listener(new MessageEvent("rows", { data: JSON.stringify({ events, lastSeq: events.length - 1 }) }))
    for (const listener of listeners.get("end") ?? []) listener(new MessageEvent("end", { data: "{}" }))
  }, 50)
  return { addEventListener: (type, listener) => listeners.set(type, [...(listeners.get(type) ?? []), listener]), close: () => clearTimeout(timer) }
}
const transport = { openEventSource: opener }

function View() {
  const [call, setCall] = useState<string | undefined>()
  return <div className="wr-root" style={{ height: "100vh", padding: 16, boxSizing: "border-box" }}>
    <Conversation url="/agents/worker" transport={transport} call={call} onCall={setCall} />
  </div>
}

const meta: Meta = { title: "Run/Command exit status", parameters: { layout: "fullscreen" } }
export default meta
export const Conversation_: StoryObj = { name: "Conversation", render: () => <View /> }
