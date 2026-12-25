"use client"

import { type ComponentProps, type RefObject, useMemo } from "react"
import { History } from "lucide-react"
import { AgentTimeline, AgentTimelineColumn } from "@tangle-network/ui/chat"
import type { RunStatus } from "@tangle-network/ui/run"
import { type AgentStreamOpener, type AgentStreamState, type AgentTranscriptEntry, useAgentStream } from "./agent-stream"
import { recordingNotice, timelineItems } from "./record/timeline-items"
import { structuredReply } from "./record/recorded-result"

export const NO_CONVERSATION = "No conversation was recorded for this agent."
/** Holds while the stream is still being tried, and after it was given up. */
export const NOT_LOADED = "This conversation is not available right now."
export const hasStopped = (status: RunStatus) => status === "done" || status === "failed"

export interface AgentConversationOptions {
  /** The reader's cursor on the trace clock, in ms; null while following live or showing the whole run. */
  cursor?: number | null
  /** Epoch ms of the trace's start, when the page knows it. */
  startedAt?: number
  /** The agent's start on the trace clock; with the stream's first message it anchors a cursor the page cannot. */
  agentStartMs?: number
  /** Why this agent has no conversation, when the host knows (no transcript captured, harness without a stream). */
  silent?: string
  /** The host knows the agent has stopped, so a stream that does not answer has no live output to come back to. */
  settled?: boolean
}

export interface AgentConversation {
  stream: AgentStreamState
  /** The entries said by the cursor; every entry while following live. */
  shown: AgentTranscriptEntry[]
  items: ReturnType<typeof timelineItems>
  /** The stream is open and producing now: an ended, unreachable or scrubbed stream is not. */
  live: boolean
  recording?: AgentStreamState["recording"]
  /** The producer's end frame arrived; a dropped beat is an error while reconnecting, never an ending. */
  ended: boolean
  /** One sentence in place of an empty conversation; undefined while there are words to show. */
  note: string | undefined
  /** The sentence that means no conversation exists, so a host can tell that state from an empty live one. */
  silent: string
}

/** One agent's conversation as of a cursor: its stream, the entries said by then, and the sentence shown when none are. */
export function useAgentConversation(url: string | undefined, openEventSource?: AgentStreamOpener, { cursor = null, startedAt, agentStartMs, silent: why, settled }: AgentConversationOptions = {}): AgentConversation {
  const replay = cursor === null ? undefined : startedAt !== undefined ? { through: startedAt + cursor }
    : agentStartMs !== undefined ? { afterFirstMs: cursor - agentStartMs } : undefined
  const stream = useAgentStream(url, openEventSource, undefined, replay)
  const untimed = cursor !== null && (!replay || stream.untimed)
  const shown = useMemo(() => untimed ? [] : stream.entries, [untimed, stream.entries])
  const live = stream.alive && !stream.error && cursor === null
  const ended = !stream.alive && !stream.error
  const { messages, tail } = useMemo(() => {
    const messages = shown.filter(entry => !recordingNotice(entry))
    return { messages, tail: messages.length < shown.length }
  }, [shown])
  const recording = stream.recording ?? (tail ? "tail" : undefined)
  const items = useMemo(() => {
    const rows = timelineItems(messages, live)
    const last = messages.at(-1)
    if (ended && cursor === null && last?.kind === "message" && last.role === "assistant" &&
        !last.sealed && !last.result && !last.isError && rows.at(-1)?.id === last.id && rows.at(-1)?.kind === "message") {
      const content = structuredReply(last.content)
      if (content) rows[rows.length - 1] = { id: last.id, kind: "custom", content }
    }
    return rows
  }, [messages, live, ended, cursor])
  const silent = why || NO_CONVERSATION
  // Without words to show, one sentence says why, at the top; never a centred void.
  const note = !url ? silent : untimed ? "This conversation has no timestamps to replay at the cursor."
    : items.length > 0 || live ? undefined
    : stream.error ? (settled ? NOT_LOADED : `Reconnecting… ${stream.error}`)
    : ended ? silent : "No messages yet."
  return { stream, shown, items, recording, live, ended, note, silent }
}

/** Coverage describes the whole recording. It is not a message from the worker. */
export function RecordingStatus({ conversation }: { conversation: AgentConversation }) {
  const { recording, note, items, live } = conversation
  if (!recording || recording === "complete" || note || !items.length) return null
  return <p role="status" aria-label="Recording status"
    className="m-0 flex shrink-0 items-center gap-2 border-t border-border px-4 py-2 text-xs text-muted-foreground">
    <History aria-hidden className="size-3.5 shrink-0" />
    {recording === "missing" && !live ? "Full recording unavailable." : "Some messages may be missing."}
  </p>
}

/** The conversation's rows, or the one sentence that stands in for them. */
export function AgentConversationView({ conversation, className, renderToolActions }: {
  conversation: AgentConversation
  className?: string
  renderToolActions?: ComponentProps<typeof AgentTimeline>["renderToolActions"]
}) {
  const { items, live, note, stream, ended } = conversation
  if (note === undefined) return <AgentTimelineColumn className={className ?? "max-w-[46rem] p-0"}><AgentTimeline items={items} renderToolActions={renderToolActions} isThinking={live && items.length === 0} /></AgentTimelineColumn>
  return <p className="m-0 py-1 text-sm text-muted-foreground" data-stream={stream.error ? "reconnecting" : ended ? "ended" : "empty"}>{note}</p>
}

/** The pill that offers the newest output after the reader scrolled up. */
export function NewOutputPill({ unseen, onJump }: { unseen: boolean; onJump: () => void }) {
  if (!unseen) return null
  return <button type="button" onClick={onJump} className="absolute bottom-14 left-1/2 -translate-x-1/2 rounded-full border border-border bg-background px-3 py-1 text-xs shadow-sm">New output</button>
}

export type ConversationScroller = RefObject<HTMLDivElement | null>
