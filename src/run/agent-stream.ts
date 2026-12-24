"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useEventStream, type AgentStreamOpener } from "./event-stream"
export type { AgentStreamSource, AgentStreamOpener } from "./event-stream"
import { formatSpanDuration } from "@tangle-network/ui/utils"
import type { ToolCallData, ToolCallType } from "@tangle-network/ui/run"

/** One normalized stream row; bounded producer pages also carry opaque native frames. */
export interface AgentStreamRow {
  seq: number
  at: string
  stream?: string
  attempt?: number
  event: {
    kind: "text" | "reasoning" | "tool-call" | "tool-result" | "user" | "notice" | (string & {})
    text?: string
    provenance?: string
    toolCallId?: string
    toolName?: string
    /** What the step is for, in a person's words. The conversation shows it before the command or path. */
    title?: string
    args?: unknown
    result?: unknown
    exitCode?: number
    /** On a unique tool call only. A retained process exit is independent of model-visible output. */
    recordedExit?: { exitCode: number; startedAtMs: number; completedAtMs: number }
    status?: "ok" | "error"
    /** On a tool-result, a producer may distinguish a recorded reply from a final outcome. */
    responseStatus?: string
    error?: { type: string; message: string }
    isError?: boolean
    atBasis?: string
    durationMs?: number
    costUsd?: number
    id?: string
    sealed?: boolean
  }
}

export type RecordedJson = { raw: string; count: number; list: boolean; summary?: string }

export type UnresolvedReply = "running" | "terminated" | "unknown"

export type AgentTranscriptEntry =
  | { id: string; at: number; scope?: string; attempt?: number; provenance?: string; isError?: boolean; kind: "message"; role: "assistant" | "user"; content: string; sealed?: true; result?: RecordedJson }
  | { id: string; at: number; scope?: string; attempt?: number; provenance?: string; isError?: boolean; kind: "reasoning"; text: string }
  | {
      id: string; at: number; scope?: string; attempt?: number; provenance?: string; isError?: boolean; kind: "tool"
      seq?: number; call: ToolCallData; name?: string; title?: string; input?: unknown; costUsd?: number
      /** Result or independently recorded completion time in epoch milliseconds. Omitted for carried clocks and pending calls. */
      resultAt?: number
      /** A reply was recorded without a final outcome. Check before call.status, which stays pending ("running"). */
      responseStatus?: UnresolvedReply
      /** The process outcome, separate from the untouched call output and any JSON it contains. */
      command?: { exitCode: number; output?: string; recorded?: true }
      /** First retained occurrence in this stream and attempt. Reuse alone does not prove re-execution. */
      repeatOf?: { id: string; at: number }
    }
  | { id: string; at: number; scope?: string; attempt?: number; provenance?: string; isError?: boolean; kind: "notice"; text: string }
type ProducerRow = Partial<AgentStreamRow> & Pick<AgentStreamRow, "seq"> & { type?: string; data?: unknown }
type Recording = "complete" | "partial" | "missing"
export interface AgentStreamPage {
  coverage?: { status: Recording }
  window?: "verified-native" | "recorded-tail"
  generation?: string | number
  events: ProducerRow[]
  firstSeq?: number | null
  lastSeq?: number | null
  hasEarlier?: boolean
  hasMore?: boolean
  alive?: boolean
  reset?: boolean
}
/** The actual producer's bounded history. Core projection is product-owned, never a parser in the SDK. */
export interface AgentStreamHistory {
  url: string
  alive: boolean
  /** Where to open a settled recording. Defaults to the first page.
   * Live sessions still follow the tail and retain it at settlement. */
  initialPage?: "first" | "latest"
  /** With initialPage "latest", load earlier pages of a settled recording
   * before the first render, up to the 2,000-row history limit. */
  prefetchEarlier?: boolean
  /** The producer accepts head=1 to read forward from its first record.
   * Use this for opaque cursors such as byte offsets. */
  supportsHead?: boolean
  /** Observe the live tail used to seed the stream, before it subscribes.
   * Historical reads and settled recordings never call this. */
  onLiveTail?: (rows: readonly ProducerRow[]) => void
  projectRows?: (rows: readonly ProducerRow[]) => readonly ProducerRow[]
}
export interface AgentStreamState {
  recording?: Recording | "tail"
  generation?: string | number
  entries: AgentTranscriptEntry[]
  /** A replay was requested but its time cannot be located in this stream. */
  untimed?: true
  lastSeq: number
  alive: boolean
  error?: string
  history?: { loading: boolean; firstSeq?: number | null; earlier: boolean; more: boolean; reading: boolean; beginning: boolean; emptyTail: boolean; older(): void; newer(): void; latest(): void; beginningPage(): void }
}

export function replyLabel(status: UnresolvedReply) {
  return status === "running" ? "Last seen running" : status === "terminated" ? "Interrupted" : "No final outcome"
}

/** The top snapshot carries bounded, serialized transcript rows, or plain progress lines from older producers.
 * Project each at its own time so replay never shows a tool result before it arrived. Full arguments and
 * output stay in the transcript opened by selecting the worker. */
export function liveActivity(lines: readonly string[] = []) {
  return lines.flatMap((raw, index) => {
    const line = raw.trim()
    let label = line, at: number | undefined, id = JSON.stringify([index, line])
    if (line.startsWith("{") || /^\[\s*[{["]/.test(line)) {
      let row: ProducerRow
      try { row = JSON.parse(line) } catch { return [] }
      if (!row || typeof row !== "object" || Array.isArray(row)) return []
      if (row.event && (typeof row.event.kind !== "string" ||
        (row.event.text != null && typeof row.event.text !== "string") ||
        (row.event.toolName != null && typeof row.event.toolName !== "string"))) return []
      const [entry] = foldAgentRows([], [{ ...row, seq: row.seq ?? index }])
      if (!entry || entry.kind === "reasoning") return []
      if (entry.kind === "tool") {
        const action = entry.call.status === "success" ? "Finished" : entry.call.status === "error" ? "Failed" : "Called"
        const name = entry.name ?? row.event?.toolName ?? "tool"
        label = entry.responseStatus ? `${name} · ${replyLabel(entry.responseStatus)}` : `${action} ${name}`
      } else label = entry.kind === "message" ? entry.content : entry.text
      if (row.event?.atBasis !== "carried" && Number.isFinite(entry.at)) at = entry.at
      id = JSON.stringify([row.stream, row.attempt, row.seq ?? index, row.at])
    }
    label = label.replace(/\s+/g, " ").trim()
    if (!label) return []
    if (label.startsWith("```") || label.startsWith("{") || /^\[\s*[{["]/.test(label)) label = "Recorded output"
    if (label.length > 180) label = label.slice(0, 179).trimEnd() + "…"
    return [{ id, label, at }]
  })
}

const textOf = (value: unknown): string | undefined => value == null ? undefined : typeof value === "string" ? value : JSON.stringify(value)

/** Native snapshot metadata belongs to the run reader, not the public delta wire format. */
type FoldEvent = AgentStreamRow["event"] & {
  nativeScope?: string
  snapshot?: boolean
  partId?: string
  heartbeatId?: string
}
type NativeData = {
  type?: string
  backend?: string
  item?: NativeItem
  properties?: NativeData
  event?: NativeData
  sessionID?: string
  sessionId?: string
  partId?: string
  elapsedMs?: number
  toolName?: string
  info?: { id?: string; sessionID?: string; role?: string; content?: unknown; text?: unknown }
  part?: {
    id?: string; sessionID?: string; messageID?: string; role?: string
    type?: string; text?: unknown; tool?: string; callID?: string
    state?: {
      status?: string; input?: unknown; output?: unknown; error?: unknown
      metadata?: {
        input?: unknown; output?: unknown; error?: unknown; exitCode?: number; exit?: number | null
        argsCaptured?: boolean; outputCaptured?: boolean
      }
      time?: { start?: number; end?: number }
    }
  }
  delta?: unknown
  text?: unknown
}

type NativeItem = {
  id?: string; type?: string; status?: string; tool?: string; server?: string
  command?: string; exit_code?: number | null; aggregated_output?: string
  arguments?: unknown; result?: unknown; error?: { message?: string } | string
  query?: string; action?: unknown; changes?: unknown; results?: unknown
}

/** Older Codex executions retain item snapshots, either directly in data or
 * under data.event. Only tool items can enter the transcript through this path. */
function codexTool(phase: string, item: NativeItem, scope: string): FoldEvent | undefined {
  if (!item.id || typeof item.id !== "string") return
  const done = phase === "item.completed"
  if (!done && phase !== "item.started" && phase !== "item.updated") return
  let toolName: string, args: unknown, result: unknown, exitCode: number | undefined
  switch (item.type) {
    case "command_execution":
      toolName = "command_execution"
      args = typeof item.command === "string" ? { command: item.command } : undefined
      result = item.aggregated_output
      if (done && typeof item.exit_code === "number" && Number.isSafeInteger(item.exit_code)) exitCode = item.exit_code
      break
    case "web_search":
      toolName = "web_search"
      args = { query: item.query, action: item.action }
      result = item.results
      break
    case "file_change":
      toolName = "file_change"
      args = { changes: item.changes }
      break
    case "mcp_tool_call":
    case "collab_tool_call":
      toolName = [item.server, item.tool].filter(value => typeof value === "string" && value).join("/") || item.type
      args = item.arguments
      result = item.result
      break
    default: return
  }
  const reason = typeof item.error === "string" ? item.error : item.error?.message
  const mcp = item.type === "mcp_tool_call" ? item.result as { isError?: unknown; is_error?: unknown } | null : null
  const error = item.status === "failed" || item.status === "declined" || item.error != null ||
    mcp?.isError === true || mcp?.is_error === true
  return {
    kind: done ? "tool-result" : "tool-call", toolCallId: item.id, toolName, nativeScope: scope, args, exitCode,
    isError: done && error, result: done ? result ?? reason : undefined,
  }
}

function nativeEventOf(row: ProducerRow): FoldEvent | undefined {
  const data = row.data as NativeData | undefined
  if (!data || typeof data !== "object") return undefined
  const source = data.event?.type ? data.event : data
  const type = source.type ?? row.type
  const props = source.properties ?? source
  const part = props.part
  const session = [row.stream, row.attempt, part?.sessionID ?? props.info?.sessionID ?? source.sessionID ?? source.sessionId]
  if ((row.type === "raw" || data.type === "raw") && type && source.item && (!data.backend || data.backend === "codex")) {
    return codexTool(type, source.item, JSON.stringify(session))
  }
  const heartbeat = (id: string) => `heartbeat:${JSON.stringify([row.stream, row.attempt, id])}`
  if (type === "tool-heartbeat") {
    // The heartbeat identifies a part, not a new call. A redacted beat has no displayable facts.
    const elapsed = props.elapsedMs
    if (!props.partId || typeof elapsed !== "number" || !Number.isFinite(elapsed) || elapsed < 0) return undefined
    const name = typeof props.toolName === "string" ? props.toolName : "A tool"
    return { kind: "notice", provenance: "tool-heartbeat", id: heartbeat(props.partId), text: `${name} running for ${formatSpanDuration(elapsed)}` }
  }
  if (type === "message.part.updated" && part) {
    if (part.type === "text" || part.type === "reasoning" || part.type === "thinking") {
      // Sparse pages can omit many intermediate deltas. part.text already includes them all.
      // Some producers rotate messageID on every token, others reuse every ID after a tool.
      // Only identified snapshots can continue an earlier paragraph across tool rows.
      const snapshot = typeof part.text === "string"
      const text = snapshot ? part.text : props.delta ?? source.delta
      if (typeof text !== "string") return undefined
      const kind = part.type !== "text" ? "reasoning" : (part.role ?? props.info?.role) === "user" ? "user" : "text"
      return { kind, text, snapshot, partId: part.id, nativeScope: JSON.stringify([...session, part.id ?? part.messageID]) }
    }
    const state = part.state
    if (part.type === "tool" && state) {
      const error = /^(error|errored|failed|failure|cancelled|canceled|timeout|timed_out)$/i.test(state.status ?? "")
      const done = error || state.status === "completed" || state.status === "success"
      if (!done && state.status !== "running" && state.status !== "pending") return undefined
      // The OpenCode bash tool completes even on process failure. Its native
      // exit is null on timeout or abort, and absent on older recordings.
      // https://github.com/anomalyco/opencode/blob/v1.19.6/packages/opencode/src/tool/shell.ts#L505-L551
      const exit = done && part.tool === "bash" ? state.metadata?.exit : undefined
      const exitCode = exit === undefined ? state.metadata?.exitCode : exit ?? undefined
      const start = state.time?.start, end = state.time?.end
      const output = state.metadata?.outputCaptured === false ? undefined : state.output ?? state.metadata?.output
      const reason = state.error ?? state.metadata?.error
      const both = error && reason != null && output != null && reason !== output && Number.isSafeInteger(exitCode)
      return {
        kind: done ? "tool-result" : "tool-call",
        toolCallId: part.callID ?? part.id, toolName: typeof part.tool === "string" ? part.tool : undefined,
        nativeScope: JSON.stringify(session), isError: error || exit === null,
        args: state.metadata?.argsCaptured === false ? undefined : state.input ?? state.metadata?.input,
        exitCode,
        result: both ? { error: reason, output } : error ? reason ?? output : output,
        heartbeatId: done && part.id ? heartbeat(part.id) : undefined,
        durationMs: start != null && end != null && end >= start && Number.isFinite(end - start) ? end - start : undefined,
      }
    }
  }
  // OpenCode raw text and reasoning are true fragments, even when the part ID repeats.
  if (type === "text" || type === "reasoning") {
    const text = part?.type === type ? part.text : source.text
    if (typeof text === "string") return { kind: type, text, nativeScope: JSON.stringify(session) }
  }
  const info = props.info
  if ((type === "message" || type === "message.updated") && info?.role === "user") {
    const words = typeof info.content === "string" ? info.content : typeof info.text === "string" ? info.text : undefined
    if (words) return { kind: "user", text: words, ...(info.id ? { snapshot: true, nativeScope: JSON.stringify([...session, info.id]) } : {}) }
  }
  return undefined
}
const failed = (value: unknown) => typeof value === "object" && value !== null && ("error" in value || (value as { is_error?: unknown }).is_error === true || (value as { isError?: unknown }).isError === true)
/** Keep the Markdown transcript intact. Only a structured result gets an expandable JSON view. */
function recorded(text: string, isResult: boolean): { content: string; result?: RecordedJson } {
  let value: unknown
  try { value = JSON.parse(text) } catch { return { content: text } }
  if (!value || typeof value !== "object") return { content: text }
  const content = `\`\`\`json\n${text}\n\`\`\``
  if (!isResult) return { content }
  if (Array.isArray(value)) return { content, result: { raw: text, list: true, count: value.length } }
  const summary = "summary" in value && typeof value.summary === "string" ? value.summary.trim() : undefined
  return { content, result: { raw: text, list: false, count: Object.keys(value).length, summary } }
}
const TOOL_TYPES: ReadonlySet<string> = new Set(["bash", "read", "write", "edit", "glob", "grep", "list", "download", "inspect", "audit"])

/** One fold for live entries; attempt/session identity prevents repeated native call IDs from crossing turns. */
export function foldAgentRows(entries: AgentTranscriptEntry[], rows: readonly AgentStreamRow[]): AgentTranscriptEntry[]
export function foldAgentRows(entries: AgentTranscriptEntry[], rows: readonly ProducerRow[]): AgentTranscriptEntry[]
export function foldAgentRows(entries: AgentTranscriptEntry[], rows: readonly ProducerRow[]): AgentTranscriptEntry[] {
  const next = [...entries]
  // A bounded history can contain hundreds of tool snapshots, including results without starts.
  let positions: Map<string, number> | undefined
  const byId = () => {
    if (!positions) {
      positions = new Map()
      for (const [i, entry] of next.entries()) {
        if (entry.kind === "tool") positions.set(entry.repeatOf?.id ?? entry.id, i)
        else if (entry.provenance === "tool-heartbeat") positions.set(entry.id, i)
        else if (entry.kind === "message" && entry.role === "assistant" && entry.scope && !entry.sealed)
          positions.set(`text:${entry.scope}`, i)
      }
    }
    return positions
  }
  const retired = new Set<number>()
  for (const row of rows) {
    const event: FoldEvent | undefined = row.event ?? nativeEventOf(row)
    if (!event) continue
    const at = Date.parse(row.at ?? ""), scope = event.nativeScope ?? JSON.stringify([row.stream, row.attempt])
    const base = { id: event.id ?? `${scope}:${row.seq}`, at, scope, attempt: row.attempt, provenance: event.provenance, isError: event.isError }
    const kind = event.kind.replaceAll("_", "-").replace(/-delta$/, "")
    if ((kind === "text" || kind === "user" || kind === "reasoning") && event.text !== undefined) {
      // A background heartbeat can arrive between two updates of the same paragraph.
      let index = next.length - 1
      while (next[index]?.provenance === "tool-heartbeat") --index
      const text = event.text
      // A sampled paragraph can continue many tools later. Only resume its
      // latest occurrence if the new snapshot includes the entire old text.
      // Deltas and fresh items keep their place after the intervening tools.
      if (kind === "text" && event.snapshot && event.partId && index >= 0 && next[index].scope !== scope) {
        const earlier = byId().get(`text:${scope}`)
        if (earlier !== undefined) {
          const previous = next[earlier]
          if (previous.kind === "message" && text.startsWith(previous.content)) index = earlier
        }
      }
      const last = next[index]
      const merge = (previous: string) => event.snapshot ? text : previous + text
      if (kind === "reasoning") {
        if (last?.kind === "reasoning" && last.scope === scope) next[index] = { ...last, text: merge(last.text) }
        else if (event.text) next.push({ ...base, kind: "reasoning", text: event.text })
      } else {
        const role = kind === "user" ? "user" : "assistant"
        if (last?.kind === "message" && last.role === role && !last.sealed && last.scope === scope && !event.sealed && (role === "assistant" || event.nativeScope))
          next[index] = { ...last, content: merge(last.content) }
        else if (event.text) {
          if (role === "assistant" && !event.sealed) positions?.set(`text:${scope}`, next.length)
          next.push({ ...base, kind: "message", role, content: event.text, sealed: event.sealed ? true : undefined })
        }
      }
    } else if (kind === "notice" && event.text) {
      if (event.provenance === "tool-heartbeat") {
        const index = byId().get(base.id) ?? next.length
        next[index] = { ...base, kind: "notice", text: event.text }
        byId().set(base.id, index)
      } else if (event.provenance === "delegated-input" || event.provenance === "recorded-result") {
        const isResult = event.provenance === "recorded-result"
        next.push({ ...base, kind: "message", role: isResult ? "assistant" : "user", ...recorded(event.text, isResult), sealed: true })
      } else next.push({ ...base, kind: "notice", text: event.text })
    } else if (kind === "tool-call" || kind === "tool-result") {
      const key = event.toolCallId ?? row.seq
      const sourceId = JSON.stringify(event.nativeScope ? [scope, key] : [row.stream, row.attempt, key])
      if (event.heartbeatId) {
        const notice = byId().get(event.heartbeatId)
        if (notice !== undefined) {
          retired.add(notice)
          byId().delete(event.heartbeatId)
        }
      }
      const position = byId().get(sourceId) ?? next.length
      const prior = next[position]
      const done = kind === "tool-result"
      // Native frames update one part in place. In the normalized journal a
      // new start *after* a result is a separate observation, even when a
      // resumed session emits an earlier call ID. receive() filters duplicate
      // cursors first. Pair the next result with this observation on any page.
      const restarted = !done && prior?.kind === "tool" && (prior.call.status !== "running" || !!prior.responseStatus)
      if (restarted && event.nativeScope) continue
      const repeatOf = restarted ? prior.repeatOf ?? { id: prior.id, at: prior.at } : undefined
      const index = restarted ? next.length : position
      const existing = !restarted && prior?.kind === "tool" ? prior : undefined
      const id = existing?.id ?? (restarted ? sourceId + ":" + row.seq : sourceId)
      const name = existing?.name ?? event.toolName ?? (done ? "Tool result" : "tool")
      const type = name === "command_execution" ? "bash" : name.toLowerCase()
      const input = event.args ?? existing?.input
      const title = (typeof event.title === "string" && event.title.trim()) || existing?.title
      // A result-only page records the result at observation time. state.time.start
      // measures duration and must not backdate output to before it was available.
      const started = existing?.at ?? at
      // A journal can write a call and its result in the same flush. The
      // matching timestamps tell us nothing about how long the tool ran.
      const elapsed = at - started
      const duration = event.durationMs != null && event.durationMs >= 0 && Number.isFinite(event.durationMs)
        ? event.durationMs
        : existing && event.atBasis !== "carried" && elapsed > 0 && Number.isFinite(elapsed) ? elapsed : undefined
      const exitCode = done && typeof event.exitCode === "number" && Number.isSafeInteger(event.exitCode) ? event.exitCode : undefined
      const status = done ? event.responseStatus : undefined
      const unresolved = status === "running" || status === "terminated" || status === "unknown"
      // An explicit outcome takes precedence over fields inside an opaque payload.
      const reportedError = event.status === "error" || status === "error" ||
        (!unresolved && status !== "completed" && event.status === undefined && !event.nativeScope && failed(event.result))
      const error = event.isError || reportedError || (exitCode !== undefined && exitCode !== 0)
      const output = event.result === null ? "null" : textOf(event.result ?? event.error)
      const failure = error && event.result && typeof event.result === "object"
        ? event.result as { output?: unknown; error?: unknown } : undefined
      const tool: Extract<AgentTranscriptEntry, { kind: "tool" }> = {
        ...(existing ?? base), ...(repeatOf && { repeatOf }), id, kind: "tool", seq: existing?.seq ?? row.seq,
        ...(done && event.atBasis !== "carried" && Number.isFinite(at) ? { resultAt: at } : {}),
        ...(exitCode === undefined ? {} : { command: { exitCode, output: failure ? textOf(failure.output ?? failure.error) : output } }),
        name, ...(title && { title }), input, isError: unresolved && !error ? undefined : error, costUsd: event.costUsd ?? existing?.costUsd,
        call: { id, type: (TOOL_TYPES.has(type) ? type : "unknown") as ToolCallType, label: name, detail: textOf(input),
          status: !done ? "running" : error ? "error" : unresolved ? "running" : "success",
          ...(done ? { output, duration } : {}) },
      }
      // A process can outlive its turn. Preserve the original call, never invent
      // output, and let an actual result on a later page take precedence.
      const exit = event.recordedExit
      if (exit && !done && !prior && !event.nativeScope && event.toolCallId && event.atBasis !== "carried" &&
          Number.isSafeInteger(exit.exitCode) && Number.isSafeInteger(exit.startedAtMs) &&
          Number.isSafeInteger(exit.completedAtMs) && exit.startedAtMs > 0 && exit.startedAtMs <= at &&
          at <= exit.completedAtMs && exit.completedAtMs <= 8_640_000_000_000_000) {
        tool.command = { exitCode: exit.exitCode, recorded: true }
        tool.resultAt = exit.completedAtMs
        tool.isError = exit.exitCode !== 0
        tool.call.status = tool.isError ? "error" : "success"
        tool.call.duration = exit.completedAtMs - exit.startedAtMs
      } else if (done && existing?.command?.recorded && exitCode === undefined) {
        delete tool.command
        if (event.atBasis === "carried" || !Number.isFinite(at)) delete tool.resultAt
      }
      if (unresolved && !error) tool.responseStatus = status
      else if (existing?.responseStatus) delete tool.responseStatus
      next[index] = tool
      byId().set(sourceId, index)
    } else if (event.text) next.push({ ...base, kind: "notice", text: event.text })
  }
  return retired.size ? next.filter((_, index) => !retired.has(index)) : next
}

type Direction = "tail" | "head" | "after" | "before"
type Window = {
  identity?: string; generation?: string | number; recording?: AgentStreamState["recording"]
  rows: ProducerRow[]; entries: AgentTranscriptEntry[]; first: number | null; lastSeq: number
  alive: boolean; ended: boolean; loading: boolean; ready: boolean
  earlier: boolean; more: boolean; reading: boolean; error?: string; disconnected?: boolean
}
const empty = (identity: string | undefined, history?: AgentStreamHistory): Window => ({ identity, rows: [], entries: [], first: null, lastSeq: -1, alive: !!identity && (history?.alive ?? true), ended: false, loading: !!history, ready: !history, earlier: false, more: false, reading: false })
const windowLimit = 2000
function receive(prior: Window, page: AgentStreamPage, direction: Direction, fromHead: boolean): Window {
  if (!Array.isArray(page.events)) throw new Error("Invalid agent rows stream")
  const fresh = direction === "tail" || direction === "head" || page.reset || page.generation !== undefined && page.generation !== prior.generation
  // A reconnect may repeat a page boundary. Deduplicate by producer cursor, never by
  // content. An append only sorts the arriving page, not the existing 2,000-row window.
  const appending = !fresh && direction === "after"
  const incoming = appending ? page.events.filter(row => row.seq > prior.lastSeq) :
    fresh ? page.events : [...page.events, ...prior.rows]
  const ordered = [...new Map(incoming.map(row => [row.seq, row])).values()].sort((a, b) => a.seq - b.seq)
  let rows = appending ? [...prior.rows, ...ordered] : ordered
  const trimmed = rows.length > windowLimit
  // Keep the edge the reader just requested. A backward page may evict the
  // newest rows, so Newer must resume from the last row still on screen.
  const prepending = !fresh && direction === "before"
  const trimEnd = trimmed && (prepending || direction === "head")
  if (trimmed) rows = trimEnd ? rows.slice(0, windowLimit) : rows.slice(-windowLimit)
  const first = (trimmed ? undefined : appending ? prior.first : page.firstSeq) ?? rows[0]?.seq ?? null
  const tail = Math.max(page.lastSeq ?? -1, rows.at(-1)?.seq ?? -1)
  const lastSeq = trimEnd ? rows.at(-1)!.seq : fresh ? tail : appending ? Math.max(prior.lastSeq, tail) : prior.lastSeq
  const earlier = trimmed && !trimEnd || (appending ? prior.earlier : page.hasEarlier ?? (first !== null && first > 0))
  const more = trimEnd || (prepending ? prior.more : (fromHead || prior.reading) && !!page.hasMore)
  // Prepending or trimming changes the first retained part. Never keep entries from a
  // discarded page, including a large first batch sent just after a generation reset.
  const entries = appending && !trimmed ? foldAgentRows(prior.entries, ordered) : foldAgentRows([], rows)
  const recording = page.coverage?.status ?? (page.window === "verified-native" ? "complete" :
    page.window === "recorded-tail" ? "tail" : fresh ? undefined : prior.recording)
  return { ...prior, recording, rows, entries, first, lastSeq, earlier, more, generation: page.generation ?? prior.generation,
    alive: page.alive ?? prior.alive, ended: page.alive === false, loading: false, ready: true, disconnected: false, error: undefined }
}

class HistoryReadError extends Error {
  constructor(readonly status: number) { super(`Transcript unavailable (HTTP ${status})`) }
}

async function readPage(history: AgentStreamHistory, direction: Direction, before: Window, signal: AbortSignal, limit = 200): Promise<AgentStreamPage> {
  const query = new URL(history.url, location.href)
  const cursor = direction === "after" ? before.lastSeq : direction === "before" ? before.first : null
  query.searchParams.set("limit", String(limit))
  if (direction === "head") {
    if (history.supportsHead) query.searchParams.set("head", "1")
    else query.searchParams.set("before", "200")
  }
  if (cursor !== null && cursor >= 0) query.searchParams.set(direction, String(cursor))
  if (before.generation !== undefined && cursor !== null) query.searchParams.set("generation", String(before.generation))
  const response = await fetch(query, { credentials: "same-origin", signal })
  if (!response.ok) throw new HistoryReadError(response.status)
  return response.json() as Promise<AgentStreamPage>
}

function useAgentWindow(url: string | undefined, history?: AgentStreamHistory) {
  const initial = history?.initialPage === "latest" && history.prefetchEarlier
    ? "window" : history?.initialPage ?? "first"
  const identity = url ? JSON.stringify([url, history?.url, !!history?.supportsHead, initial]) : undefined
  const [stored, put] = useState(() => empty(identity, history)), current = useRef(stored)
  const state = stored.identity === identity ? stored : empty(identity, history)
  const [head, begin] = useState<string>(), [revision, reload] = useState(0)
  const beginning = identity !== undefined && head === identity
  const pageReader = useRef<(direction: Direction) => void>(() => {}), previous = useRef({ identity, alive: history?.alive })
  const update = (value: Window) => { if (value.identity === identity) { current.current = value; put(value) } }
  useEffect(() => {
    const retain = previous.current.identity === identity && previous.current.alive && history?.alive === false
    previous.current = { identity, alive: history?.alive }
    if (!retain) update(empty(identity, history))
    if (!url || !history) return
    const controller = new AbortController(), fromHead = beginning || (!history.alive && !retain && initial === "first")
    let cancelled = false, pending = false
    const load = async (direction: Direction) => {
      if (cancelled || pending) return
      pending = true
      const cursor = current.current.lastSeq
      let saved = current.current
      try {
        const recording = initial === "window" && !history.alive && direction === "tail"
        const page = await readPage(history, direction, saved, controller.signal, recording ? 500 : 200)
        if (cancelled) return
        if (direction === "head" && !history.supportsHead && !page.events.length) { queueMicrotask(() => void load("tail")); return }
        // Keep one render boundary. Inserting each older page under a
        // reader's pointer moves both prose and the controls for a call.
        // Forward pages may carry every transient sample. The producer
        // can compact them in history without changing the stream cursor.
        saved = receive(current.current, page, direction, fromHead)
        if (recording && !page.hasMore) {
          for (let reads = 1; reads < 10 && saved.earlier && saved.first != null && saved.rows.length < windowLimit; reads++) {
            const edge = saved.first
            const older = await readPage(history, "before", saved, controller.signal, Math.min(500, windowLimit - saved.rows.length))
            if (cancelled) return
            const next = receive(saved, older, "before", false)
            // A reset replaces the entire recording. Never mix generations,
            // loop on a repeated cursor, or evict the requested last reply.
            if (next.generation === saved.generation && !older.reset && (next.more || next.first == null || next.first >= edge)) break
            saved = next
          }
        }
        if (direction === "tail" && history.alive && saved.alive && !page.hasMore && !fromHead) {
          history.onLiveTail?.(page.events)
        }
        update(saved)
        if (!fromHead && direction !== "before" && !history.alive && page.hasMore && current.current.lastSeq !== cursor) queueMicrotask(() => void load("after"))
      } catch (cause) {
        if (!cancelled && !controller.signal.aborted) {
          const refused = cause instanceof HistoryReadError && [401, 403, 404, 410].includes(cause.status)
          const kept = refused ? empty(identity, history) : initial === "window" && !history.alive ? saved : current.current
          update({ ...kept, loading: false, error: cause instanceof Error ? cause.message : String(cause) })
        }
      }
      finally { pending = false }
    }
    pageReader.current = direction => {
      if (pending || cancelled) return
      if (direction === "before" || initial === "window") {
        update({ ...current.current, reading: direction === "before" || current.current.reading, loading: initial === "window" })
      }
      void load(direction)
    }
    void load(retain && current.current.lastSeq >= 0 ? "after" : fromHead ? "head" : "tail")
    return () => { cancelled = true; controller.abort(); pageReader.current = () => {} }
  }, [identity, history?.alive, initial, beginning, revision]) // eslint-disable-line react-hooks/exhaustive-deps
  return { state, current, update, beginning, begin, reload, pageReader }
}

/** Replay original rows before folding. A process can finish after the call
 * and even after the turn. For an immutable history this view is unchanged
 * throughout [from, before), so a moving cursor can reuse the same entries. */
export function agentRowsThrough(rows: readonly AgentStreamRow[], through: number): { rows: AgentStreamRow[]; from: number; before: number }
export function agentRowsThrough(rows: readonly ProducerRow[], through: number): { rows: ProducerRow[]; from: number; before: number }
export function agentRowsThrough(history: readonly ProducerRow[], through: number) {
  const rows: ProducerRow[] = []
  let from = -Infinity, before = Infinity
  if (!Number.isFinite(through)) return { rows, from: NaN, before: NaN }
  for (const row of history) {
    if (row.event?.atBasis === "carried") continue
    const at = Date.parse(row.at ?? "")
    if (!Number.isFinite(at)) continue
    if (at > through) {
      before = Math.min(before, at)
      continue
    }
    from = Math.max(from, at)
    const event = row.event
    if (event?.recordedExit) {
      const { recordedExit, ...request } = event
      const end = recordedExit.completedAtMs
      if (!Number.isSafeInteger(end) || end > through) {
        if (Number.isSafeInteger(end)) before = Math.min(before, end)
        rows.push({ ...row, event: request })
        continue
      }
      from = Math.max(from, end)
    }
    rows.push(row)
  }
  return { rows, from, before }
}

/** Selection is presentation only. Keep the full bounded window and producer
 * cursor so returning to live never needs a reconnect. Use epoch milliseconds
 * when available, or an offset from the first entry for an unanchored trace. */
export function useAgentStream(url: string | undefined, openEventSource?: AgentStreamOpener, history?: AgentStreamHistory,
  replay?: { through: number } | { afterFirstMs: number }): AgentStreamState {
  const { state, current, update, beginning, begin, reload, pageReader } = useAgentWindow(url, history)
  const streamUrl = useCallback(() => {
    const target = new URL(url!, location.href)
    if (current.current.generation !== undefined) target.searchParams.set("generation", String(current.current.generation))
    return target.toString()
  }, [url])
  useEventStream(!url || history && (!state.ready || state.ended || state.reading || beginning || !history.alive) ? undefined : streamUrl, { opener: openEventSource, after: () => current.current.lastSeq,
    // A quiet reconnect may carry only keep-alive comments. Opening the
    // transport clears its own warning, never a producer or history error.
    onLiveChange: live => {
      const prior = current.current
      const disconnected = !live
      if (!prior.ended && Boolean(prior.disconnected) !== disconnected) update({ ...prior, disconnected })
    },
    events: {
      rows: message => { try { update(receive(current.current, JSON.parse(message.data) as AgentStreamPage, "after", false)) } catch (cause) { update({ ...current.current, error: String(cause) }) } },
      reset: message => { try { update({ ...empty(state.identity, history), generation: (JSON.parse(message.data) as AgentStreamPage).generation, ready: true, loading: false }) } catch (cause) { update({ ...current.current, error: String(cause) }) } },
      end: () => update({ ...current.current, alive: false, ended: true, loading: false, error: undefined }),
      unavailable: () => update({ ...current.current, error: "Live updates are temporarily unavailable" }),
    },
  })
  // A result updates its call in place. A delta extends an earlier message.
  // Cut the producer rows first or both will appear before they were recorded.
  const through = replay && ("through" in replay ? replay.through : (state.entries[0]?.at ?? NaN) + replay.afterFirstMs)
  const project = history?.projectRows
  const view = useMemo(() => {
    if (!project && through === undefined) return { entries: state.entries }
    if (through !== undefined && !Number.isFinite(through)) return { entries: [], untimed: true as const }
    try {
      // A carried timestamp orders a row but cannot establish that its
      // reply (or its cost) was already known at this moment.
      const rows = through === undefined ? state.rows : agentRowsThrough(state.rows, through).rows
      return { entries: foldAgentRows([], project ? project(rows) : rows) }
    } catch (cause) {
      // Raw entries may contain material excluded by the host projection.
      return { entries: [], error: cause instanceof Error ? cause.message : String(cause) }
    }
  }, [project, state.rows, state.entries, through])
  const error = state.error ?? (state.disconnected && !state.ended ? "The agent stream is unreachable; the viewer may be closed." : undefined)
  return { generation: state.generation, recording: state.recording, lastSeq: state.lastSeq, alive: state.alive, error, ...view,
    ...(history ? { history: { loading: state.loading, firstSeq: state.first, earlier: state.earlier, more: state.more, reading: state.reading, beginning, emptyTail: state.ended && !state.rows.length && state.first === null && state.lastSeq < 0,
      older: () => { if (current.current.identity === state.identity) pageReader.current("before") }, newer: () => { if (current.current.identity === state.identity) pageReader.current("after") }, latest: () => { begin(undefined); reload(value => value + 1) }, beginningPage: () => begin(state.identity) } } : {}) }
}
