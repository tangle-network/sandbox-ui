"use client"

import { type ReactNode, useMemo } from "react"
import type { FlowSpan, FlowTrace } from "@tangle-network/charts"
import { toolGlyph } from "@tangle-network/charts/react"
import { isOpen, statusMeta } from "@tangle-network/ui/run"
import { formatSpanDuration, plainTextFromMarkdown } from "@tangle-network/ui/utils"
import { ModelBrandStack, modelBrandFor } from "../lib/model-brand"
import { type AgentGraphNode, type AgentGraphProps } from "../workflows/AgentGraph"
import { quietActivity } from "../workflows/run-ui-state"
import type { AgentMessage } from "./agent-messages"
import { AgentWall, type AgentWallAgent } from "./agent-wall"

interface TraceWallProps {
  trace: FlowTrace
  /** The agents as of the cursor. */
  nodes: readonly AgentGraphNode[]
  /** What had been sent by the cursor, oldest first. */
  messages: readonly AgentMessage[]
  at: number | null
  live?: boolean
  now?: number
  onOpenAgent: (id: string) => void
  renderAgentMark?: AgentGraphProps["renderAgentMark"]
  renderAgentSeat?: (agent: AgentGraphNode) => ReactNode
}

type TracedAgent = AgentWallAgent & { node: AgentGraphNode }

/** Every tool call's start, by the agent that made it. */
function toolStarts(spans: readonly FlowSpan[]) {
  const byId = new Map(spans.flatMap(span => span.id ? [[span.id, span] as const] : []))
  const starts = new Map<string, number[]>()
  for (const span of spans) {
    if (span.kind !== "tool" && span.kind !== "handoff") continue
    let owner: FlowSpan | undefined = span
    while (owner && owner.kind !== "pipeline") owner = owner.parentId ? byId.get(owner.parentId) : undefined
    if (!owner?.id) continue
    const own = starts.get(owner.id)
    if (own) own.push(span.startMs)
    else starts.set(owner.id, [span.startMs])
  }
  return starts
}

/** The trace's agents side by side at the cursor: each one's state, its latest step and the last thing it said or was told. */
export function TraceWall({ trace, nodes, messages, at, live, now, onOpenAgent, renderAgentMark, renderAgentSeat }: TraceWallProps) {
  const spans = useMemo(() => new Map(trace.spans.flatMap(span => span.kind === "pipeline" && span.id ? [[span.id, span] as const] : [])), [trace])
  const tools = useMemo(() => toolStarts(trace.spans), [trace])
  const ended = live === false && at === null
  const agents = useMemo(() => {
    const names = new Map(nodes.map(node => [node.id, node.label]))
    const last = new Map<string, AgentMessage>(), told = new Map<string, AgentMessage>()
    for (const message of messages) {
      last.set(message.from, message)
      for (const to of message.to) told.set(to, message)
    }
    return nodes.map((node): TracedAgent => {
      const span = spans.get(node.id), step = node.events?.at(-1), said = last.get(node.id) ?? told.get(node.id)
      const text = said && (said.summary ?? said.text), other = said && (said.from === node.id ? said.to : [said.from]).map(id => names.get(id)).filter(Boolean).join(", ")
      const calls = tools.get(node.id)?.filter(start => at === null || start <= at).length ?? 0
      const quiet = quietActivity(node, now ?? Date.now()), brand = node.model ? modelBrandFor(node.model) : null
      const failure = node.status === "failed" ? span?.facts?.find(fact => fact.label === "Failure")?.value ?? node.result ?? undefined : undefined
      const elapsed = span && Math.max(0, Math.min(span.endMs, at ?? span.endMs) - span.startMs)
      return {
        node, id: node.id, name: node.label, status: node.status, failure,
        // A recording can stop while an agent is still at work. That is where the record ends, not what the agent is doing.
        ...(quiet && { state: quiet.label, tone: "warning" as const }),
        ...(ended && isOpen(node.status) && { state: "Last seen " + statusMeta(node.status).label.toLowerCase(), tone: "neutral" as const }),
        seat: renderAgentSeat ? renderAgentSeat(node) : node.model && <span className="inline-flex min-w-0 items-center gap-1.5">{brand && <ModelBrandStack identity={brand} size="sm" />}{node.model}</span>,
        activity: step && <p className="m-0 flex min-w-0 items-center gap-2 text-sm [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground">
          {toolGlyph(step.label)}<span className="min-w-0 truncate">{step.label}</span>
          {now !== undefined && step.at != null && <span className="ml-auto shrink-0 whitespace-nowrap tabular-nums text-muted-foreground">{formatSpanDuration(Math.max(0, now - step.at))} ago</span>}
        </p>,
        words: text ? { label: said.from === node.id ? "To " + (other || "the team") : "From " + (other || "outside the team"), text: plainTextFromMarkdown(text) } : undefined,
        readings: [calls ? calls.toLocaleString() + (calls === 1 ? " tool call" : " tool calls") : "", elapsed ? formatSpanDuration(elapsed) : ""].filter(Boolean),
      }
    }).sort((a, b) => (spans.get(a.id)?.startMs ?? 0) - (spans.get(b.id)?.startMs ?? 0))
  }, [nodes, messages, spans, tools, at, now, ended, renderAgentSeat])
  const lead = trace.spans.find(span => span.kind === "pipeline" && !span.parentId)?.id
  return <AgentWall<TracedAgent> agents={agents} leadId={lead} current={!ended} onOpenAgent={onOpenAgent}
    renderMark={renderAgentMark && (agent => renderAgentMark(agent.node, "tree", 28))} className="min-h-0 flex-1" />
}
