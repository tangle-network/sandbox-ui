import type { FlowSpan } from "@tangle-network/charts"
import { toolGlyph } from "@tangle-network/charts/react"
import { toolLabel } from "@tangle-network/charts/react/agent-graph/presentation"
import { getToolCategory } from "@tangle-network/ui/utils"
import type { AgentGraphEvent } from "../workflows/AgentGraph"
import { messageTime, type AgentMessage } from "./agent-messages"

/** A step as the graph and the wall list it. `tool` picks its icon, because its words do not name the tool. */
export interface TraceStepEvent extends AgentGraphEvent { tool?: string }
export const stepGlyph = (event: TraceStepEvent) => toolGlyph(event.tool ?? event.label)

/** The tool behind a step: its name, or its `detail` when the host gave the step a title, such as `Check every date` with `Bash`. */
export const stepTool = (span: Pick<FlowSpan, "kind" | "name" | "detail">) =>
  span.kind === "tool" && /\s/.test(span.name) && span.detail && toolGlyph(span.detail) ? span.detail : span.name

export type StepPhase = "running" | "done" | "failed"
type Words = Readonly<Record<StepPhase, string>>

const WORDS: Partial<Record<ReturnType<typeof getToolCategory>, Words>> = {
  command: { running: "Running a command", done: "Ran a command", failed: "A command failed" },
  read: { running: "Reading a file", done: "Read a file", failed: "Couldn’t read a file" },
  write: { running: "Writing a file", done: "Wrote a file", failed: "Couldn’t write a file" },
  edit: { running: "Editing a file", done: "Edited a file", failed: "Couldn’t edit a file" },
  search: { running: "Searching files", done: "Searched files", failed: "A file search failed" },
  task: { running: "Starting an agent", done: "Started an agent", failed: "Couldn’t start an agent" },
  todo: { running: "Updating its plan", done: "Updated its plan", failed: "Couldn’t update its plan" },
}
/** The same for a step whose name also says on what, such as `Bash make maps` or `Read notes.md`. */
const ON: Partial<Record<ReturnType<typeof getToolCategory>, Words>> = {
  command: { running: "Running ", done: "Ran ", failed: "Failed to run " },
  read: { running: "Reading ", done: "Read ", failed: "Couldn’t read " },
  write: { running: "Writing ", done: "Wrote ", failed: "Couldn’t write " },
  edit: { running: "Editing ", done: "Edited ", failed: "Couldn’t edit " },
}
const SEARCH_WEB: Words = { running: "Searching the web", done: "Searched the web", failed: "A web search failed" }
const READ_WEB: Words = { running: "Reading a web page", done: "Read a web page", failed: "Couldn’t read a web page" }
const THINK: Words = { running: "Thinking", done: "Finished thinking", failed: "The model call failed" }
const MESSAGE = /send|message|hand|steer|reply/i

/** A recorded step in words a person uses: what the agent is doing, did, or could not do. A tool that has no words here
 *  keeps its own name. A step the host titled keeps its title. */
export function stepWords(span: Pick<FlowSpan, "kind" | "name" | "detail">, phase: StepPhase, recipient?: string): string {
  if (recipient) return { running: "Writing to " + recipient, done: "Wrote to " + recipient, failed: "Couldn’t reach " + recipient }[phase]
  if (span.kind === "model" && /^(model|llm)( call)?$/i.test(span.name)) return THINK[phase]
  if ((span.kind === "tool" || span.kind === "handoff") && stepTool(span) === span.name) {
    // One tool is spelled many ways: `WebSearch`, `web_search`, `mcp__browser__web_search`.
    const tool = span.name.replace(/^mcp__.+?__/, "").replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase()
    const words = tool === "web_search" ? SEARCH_WEB : tool === "web_fetch" || tool === "fetch" ? READ_WEB : WORDS[getToolCategory(tool)]
    if (words) return words[phase]
    if (/^send_?message$/.test(tool)) return { running: "Writing a message", done: "Wrote a message", failed: "A message failed" }[phase]
    const [, first = "", subject] = /^([A-Za-z_]+)\s+(\S.*)$/s.exec(span.name) ?? [], on = ON[getToolCategory(first)]
    if (subject && on) return on[phase] + subject
    if (span.kind === "tool" && /^\w+$/.test(span.name)) {
      const name = toolLabel(tool)
      return { running: "Using " + name, done: "Used " + name, failed: "Failed to use " + name }[phase]
    }
  }
  if (/\s/.test(span.name)) return (phase === "failed" ? "Failed: " : "") + span.name
  return { running: "Started ", done: "", failed: "Failed " }[phase] + span.name
}

/** Who each messaging step wrote to: the recipients of the message its agent sent as the step began. */
export function messageRecipients(spans: readonly FlowSpan[], ownerOf: (span: FlowSpan) => string | undefined, messages: readonly AgentMessage[],
  epoch: number, nameOf: (id: string) => string | undefined): Map<FlowSpan, string> {
  const sent = new Map<string, { at: number; to: string }[]>(), recipients = new Map<FlowSpan, string>()
  for (const message of messages) {
    const at = messageTime(message.at), names = [...new Set(message.to)].map(nameOf).filter(name => name !== undefined)
    if (at === null || !names.length) continue
    const row = { at, to: names.length === 1 ? names[0]! : names.length + " agents" }, own = sent.get(message.from)
    if (own) own.push(row)
    else sent.set(message.from, [row])
  }
  for (const span of spans) if ((span.kind === "tool" || span.kind === "handoff") && MESSAGE.test(span.name)) {
    const at = epoch + span.startMs, row = sent.get(ownerOf(span) ?? "")?.find(row => Math.abs(row.at - at) <= 1000)
    if (row) recipients.set(span, row.to)
  }
  return recipients
}
