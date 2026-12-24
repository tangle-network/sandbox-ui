"use client"

import { Fragment, type ReactNode, useId, useMemo, useState } from "react"
import { ArrowRight } from "lucide-react"
import { Button, CodeBlock, CopyButton, SegmentedControl, Skeleton } from "@tangle-network/ui/primitives"
import { Markdown } from "@tangle-network/ui/markdown"
import { plainTextFromMarkdown } from "@tangle-network/ui/utils"
import { cn } from "../lib/utils"
import { jsonMessage } from "./json-message"

type Time = string | number | null

/** One message between agents, or a row that stands for several alike. Times are ISO strings or epoch ms. */
export interface AgentMessage {
  /** Keeps a row's identity across updates. Without it a row is known by its time, kind and place. */
  id?: string
  /** An agent's id, or the id of something named in `others`. */
  from: string
  to: readonly string[]
  /** What it is for: `task`, `steer`, `result`, `failure`, `feedback`, `handoff`, or a word of the host's own. */
  kind?: string
  /** Shown in place of the kind. */
  label?: string
  /** When it was sent. */
  at?: Time
  /** When it reached the recipient, if recorded. */
  arrivedAt?: Time
  /** One line of it, for the graph and for an agent's card. */
  summary?: string
  text?: string
  /** Characters of the text the record left out. */
  omitted?: number
  /** This row stands for `count` messages, the last of them sent at `until`. */
  count?: number
  until?: Time
  /** What the record says about a sender it does not name. */
  fromNote?: string
}

export interface AgentMember {
  id: string
  name: string
  /** Read against `through`: no message reaches an agent before it starts. Leave it out when the record has no start
   *  times. Null is a start the record should have and does not, which keeps that agent's messages back. */
  startedAt?: Time
}

/** A sender or recipient that is not an agent, such as a checker or the person running the team. */
export interface OtherParty { name: string; icon?: ReactNode }

type Direction = "all" | "to" | "from"
type MessageMode = "read" | "source"
/** What the reader chose, for a host that restores it. */
export interface AgentMessagesView {
  agentsOnly: boolean
  direction?: Direction
  limit: number
  expanded: Record<string, MessageMode>
}

/** How a host reads a message's text. The text itself always stays one press away. */
export interface AgentMessageReading {
  /** The message in words. Leave it out for a message that is only a JSON record. */
  prose?: string
  /** What shows before the message is opened. */
  excerpt?: string
}

interface Scope {
  members: readonly AgentMember[]
  others?: ReadonlyMap<string, OtherParty>
  /** Only the messages this agent sent or received. */
  selected?: string
  /** Epoch ms of the reader's place in time: a message sent later is not here yet. Omit to show the whole record. */
  through?: number
}

export interface AgentMessagesProps<M extends AgentMessage = AgentMessage> extends Scope {
  messages: readonly M[] | undefined
  onOpenAgent?: (id: string) => void
  renderMark?: (member: AgentMember, sender: boolean) => ReactNode
  read?: (message: M, record: ReturnType<typeof jsonMessage>) => AgentMessageReading
  /** What else the record holds about a message, such as its delivery. */
  renderFooter?: (message: M) => ReactNode
  /** The heading, in place of the count. */
  title?: string
  /** Said once above the messages. It is given the messages the reader can choose from. */
  notes?: (messages: readonly M[]) => ReactNode
  /** Said in place of messages when there are none. */
  empty?: string
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  initialView?: AgentMessagesView
  onViewChange?: (view: AgentMessagesView) => void
  className?: string
}

/** What each kind of message is called. */
export const messageKinds: Readonly<Record<string, string>> = {
  task: "Assignment", reentry: "Continued assignment", steer: "Instruction", result: "Result",
  failure: "Failure", feedback: "Check feedback", handoff: "Handoff",
}
const PAGE = 20
const NOTE = "m-0 text-[length:var(--font-size-sm)] leading-[1.5] text-muted-foreground"

export function messageTime(at?: Time) {
  const time = typeof at === "number" ? new Date(at).getTime() : Date.parse(at ?? "")
  return Number.isFinite(time) ? time : null
}

/** The messages a reader at `through` could know about. A row that stands for several and was not complete by
 * then has no times for its parts, so it waits: neither its count nor its text says what had been sent. */
export function agentMessagesAt<M extends AgentMessage>(messages: readonly M[] | undefined, { members, others, selected, through }: Scope): M[] {
  const started = through == null ? null : new Set(members.filter(member => member.startedAt === undefined ||
    (messageTime(member.startedAt) ?? Infinity) <= through).map(member => member.id))
  const known = (id: string) => others?.has(id) || started?.has(id)
  return (messages ?? []).filter(row => {
    if (selected && row.from !== selected && !row.to.includes(selected)) return false
    if (through == null) return true
    const at = messageTime(row.at), end = messageTime(row.until)
    if (at == null || at > through || !known(row.from) || !row.to.length || !row.to.every(known)) return false
    return row.until == null && (row.count ?? 1) <= 1 || end != null && end >= at && end <= through
  })
}

/** How many messages the rows stand for. */
export const messageTotal = (rows: readonly AgentMessage[]) => rows.reduce((sum, row) => sum + (row.count ?? 1), 0)
const messagesLabel = (count: number) => count.toLocaleString() + (count === 1 ? " message" : " messages")

const FULL_TIME = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium", hourCycle: "h23", timeZone: "UTC" })
/** When something was said, to the second in UTC, with its date on hover. */
export function MessageStamp({ at }: { at?: Time }) {
  const time = messageTime(at)
  if (time == null) return <span>Time unavailable</span>
  const iso = new Date(time).toISOString()
  return <time dateTime={iso} title={FULL_TIME.format(time) + " UTC"} className="whitespace-nowrap tabular-nums">{iso.slice(11, 19)} UTC</time>
}

const MATH = /\$[^\s$][^$]*\$/
/** A message's opening paragraph in plain words, ended at a sentence when it is long. */
function opening(text: string) {
  const start = text.trim().split(/\n\s*\n|\n```/, 1)[0] ?? "", first = MATH.test(start) ? start : plainTextFromMarkdown(start)
  if (first.length <= 320) return first
  const cut = first.slice(0, 320), end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "))
  return end >= 120 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, "") + "…"
}

function recordPreview(fields: Record<string, unknown>) {
  if (Array.isArray(fields)) return fields.length.toLocaleString() + (fields.length === 1 ? " item" : " items")
  const keys = Object.keys(fields)
  return keys.length ? keys.slice(0, 6).join(" · ") + (keys.length > 6 ? " …" : "") : "{}"
}

export interface AgentMessageTextProps<M extends AgentMessage = AgentMessage> {
  message: M
  read?: AgentMessagesProps<M>["read"]
  /** Leave it out to show the opening only. */
  mode?: MessageMode
  onModeChange: (mode?: MessageMode) => void
}

/** What one message says: its opening, all of it, or the text exactly as sent. */
export function AgentMessageText<M extends AgentMessage>({ message, read, mode, onModeChange: change }: AgentMessageTextProps<M>) {
  const expanded = mode != null, source = mode === "source"
  const body = useId()
  const text = typeof message.text === "string" ? message.text : message.summary ?? ""
  const record = useMemo(() => message.omitted ? undefined : jsonMessage(text), [message.omitted, text])
  if (!text.trim()) return <p className={NOTE}>The words were not kept.</p>
  const reading: AgentMessageReading = read?.(message, record) ?? (record ? {} : { prose: text, excerpt: opening(text) })
  const direct = !!record && reading.prose === undefined
  const prose = reading.prose ?? text
  const excerpt = reading.excerpt ?? (direct ? "" : opening(prose))
  const math = !direct && MATH.test(excerpt)
  // The whole message already shows when only its formatting is missing.
  const whole = read ? text : plainTextFromMarkdown(text)
  const more = !!record || excerpt !== whole || math || text.split("\n").length > 4
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-1">
    {more && <div className={cn("flex flex-wrap items-center gap-1 [&_button]:text-[var(--accent-text)] [&>button:first-child]:px-[.4rem]", !expanded && "order-1")}>
      <Button size="sm" variant="ghost" aria-expanded={expanded} aria-controls={body} onClick={() => change(expanded ? undefined : "read")}>
        {expanded ? "Show less" : direct ? "View JSON" : "Read message"}
      </Button>
      {expanded && <>
        <Button size="sm" variant="ghost" aria-controls={body} onClick={() => change(source ? "read" : "source")}>
          {source ? "Read" : record && !direct ? "View JSON" : prose !== text ? "Original message" : "Source"}
        </Button>
        <CopyButton text={text} aria-label="Copy original message" />
      </>}
    </div>}
    <div id={body} data-message-text="" className="tangle-transcript-text mt-[.2rem] [&>*]:m-0 [&>div]:max-w-full [&>div]:overflow-x-auto [&>:not(:first-child)]:mt-2.5 [&>p]:whitespace-pre-wrap [&_pre]:max-w-full [&_pre]:overflow-x-auto">
      {expanded && record && direct !== source ? <>
        <CodeBlock language="json" label="JSON" code={record.code} />
        {record.tail && <p dir="auto">{record.tail.trimStart()}</p>}
      </> : source ? <p dir="auto">{text}</p>
        : expanded || math ? <Markdown urlTransform={() => undefined}>{expanded ? prose : excerpt}</Markdown>
        : direct && !excerpt ? <p className="font-mono text-[length:var(--font-size-sm)] text-muted-foreground">{recordPreview(record.fields)}</p>
        : <p dir="auto">{excerpt}</p>}
    </div>
  </div>
}

type Context = Pick<AgentMessagesProps, "others" | "selected" | "onOpenAgent" | "renderMark"> & { people: ReadonlyMap<string, AgentMember> }
const MEMBER = "inline-flex max-w-full min-w-0 items-center gap-2 rounded-[.5rem] text-start [&>span:last-child]:min-w-0"

function Participant({ id, context, sender = false }: { id: string; context: Context; sender?: boolean }) {
  const { people, others, selected, onOpenAgent, renderMark } = context
  const member = people.get(id)
  if (!member) return <span data-message-service="" className="inline-flex items-center gap-1.5 text-[var(--tone-teal-text)]">{others?.get(id)?.icon}{others?.get(id)?.name}</span>
  const label = <>{renderMark?.(member, sender)}<span>{member.name}</span></>
  return onOpenAgent && id !== selected
    ? <Button variant="bare" data-message-member="" aria-label={"Open " + member.name} onClick={() => onOpenAgent(id)}
      className={cn(MEMBER, "min-h-[var(--control-height)] focus-visible:-outline-offset-2 [@media(pointer:coarse)]:min-h-[var(--control-height-lg)]")}>{label}</Button>
    : <span className={MEMBER}>{label}</span>
}

function Participants({ message, context }: { message: AgentMessage; context: Context }) {
  const named = (id: string) => context.people.has(id) || !!context.others?.has(id)
  const sender = named(message.from), all = [...new Set(message.to)], to = all.filter(named)
  if (!sender && !to.length) return <p className={NOTE}>The record doesn’t identify either participant.</p>
  return <>
    <header className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[length:var(--font-size-base)] font-[550] [&>svg]:shrink-0 [&>svg]:text-muted-foreground">
      {!sender ? <span>To</span> : <>
        {!to.length && <span>From</span>}
        <Participant id={message.from} context={context} sender />
        {to.length > 0 && <ArrowRight size={15} aria-label="to" />}
      </>}
      {to.map((id, index) => <Fragment key={id}>
        <Participant id={id} context={context} />
        {/* Marks set names apart. Without them a comma does. */}
        {!context.renderMark && index < to.length - 1 && <span aria-hidden className="-ms-2">,</span>}
      </Fragment>)}
    </header>
    {!sender && <p className={NOTE}>{message.fromNote ?? "The sender couldn’t be verified."}</p>}
    {!to.length ? <p className={NOTE}>The recipient couldn’t be verified.</p>
      : to.length < all.length && <p className={NOTE}>Some recipients couldn’t be verified.</p>}
  </>
}

function Message<M extends AgentMessage>({ context, anchor, renderFooter, ...body }: AgentMessageTextProps<M> & { context: Context; anchor: string; renderFooter?: (message: M) => ReactNode }) {
  const { message } = body
  const label = message.label ?? (message.kind && (messageKinds[message.kind] ?? message.kind)), count = message.count ?? 1
  return <article data-message={anchor} data-kind={message.kind} data-member={context.people.has(message.from) || undefined}
    className="grid grid-cols-[minmax(0,1fr)] gap-[.35rem] border-t border-[hsl(var(--border)/.65)] py-4 first-of-type:mt-3">
    <Participants message={message} context={context} />
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[length:var(--font-size-sm)] leading-[1.5] text-muted-foreground">
      {(label || count > 1) && <span>{label}{count > 1 && " × " + count}</span>}
      <MessageStamp at={message.at} />
      {count > 1 && message.until != null && <span>to <MessageStamp at={message.until} /></span>}
    </div>
    <AgentMessageText {...body} />
    {message.omitted != null && message.omitted > 0 && <p className={NOTE}>
      Partial message · {message.omitted.toLocaleString()} {message.omitted === 1 ? "character" : "characters"} omitted
    </p>}
    {renderFooter?.(message)}
  </article>
}

/**
 * What a team's agents said to each other, newest first: who wrote to whom, when, and the message itself.
 * Live, new messages arrive at the top. Give it `through` and it shows what had been sent by then, so it follows a
 * replay's playhead. It reads only the messages it is given.
 */
export function AgentMessages<M extends AgentMessage = AgentMessage>(props: AgentMessagesProps<M>) {
  const { messages, members, others, selected, through, onOpenAgent, renderMark, read, renderFooter, title, notes, empty, loading, error, onRetry, className } = props
  const rows = useMemo(() => agentMessagesAt(messages, { members, others, selected, through }), [messages, members, others, selected, through])
  const people = useMemo(() => new Map(members.map(member => [member.id, member])), [members])
  const positions = useMemo(() => new Map(rows.map((row, index) => [row, index])), [rows])
  const [view, setView] = useState<AgentMessagesView>(() => props.initialView ?? { agentsOnly: false, limit: PAGE, expanded: {} })
  const { agentsOnly, limit } = view
  function update(change: Partial<AgentMessagesView>) {
    const next = { ...view, ...change }
    setView(next)
    props.onViewChange?.(next)
  }
  function expand(key: string, mode?: MessageMode) {
    const expanded = { ...view.expanded }
    if (mode) expanded[key] = mode
    else delete expanded[key]
    update({ expanded })
  }
  if (loading) return <div role="status" aria-label="Loading messages"><Skeleton className="mb-3 h-8 w-40" /><Skeleton className="h-20 w-full" /></div>
  if (error) return <div role="status" className={NOTE}>
    Couldn’t load messages. {error}
    {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Try again</Button>}
  </div>
  const direct = rows.filter(row => people.has(row.from) && row.to.some(id => id !== row.from && people.has(id)))
  const canFilter = direct.length > 0 && direct.length < rows.length
  const all = agentsOnly && canFilter ? direct : rows
  const focus = selected ?? (members.length === 1 ? members[0]?.id : undefined)
  const name = focus && people.get(focus)?.name
  const to = focus ? all.filter(row => row.to.includes(focus)) : []
  const from = focus ? all.filter(row => row.from === focus) : []
  const direction = name ? view.direction ?? "all" : "all"
  const visible = direction === "from" ? from : direction === "to" ? to : all
  const count = messageTotal(visible), note = notes?.(all)
  const context: Context = { people, others, selected, onOpenAgent, renderMark }
  return <section aria-label="Recorded messages" data-agent-messages="" className={cn("@container min-w-0 text-start text-foreground [overflow-wrap:anywhere]", className)}>
    {(!name || canFilter || count > visible.length) && <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[length:var(--font-size-sm)] tabular-nums [&_button]:text-[var(--accent-text)]">
      <strong>{title ?? messagesLabel(count) + (count > visible.length ? " in " + visible.length.toLocaleString() + " entries" : "")}</strong>
      {canFilter && <Button size="sm" variant="ghost" aria-pressed={agentsOnly} onClick={() => update({ agentsOnly: !agentsOnly, direction: "all", limit: PAGE })}>
        Between agents · {messageTotal(direct).toLocaleString()}
      </Button>}
    </div>}
    {name && all.length > 0 && <SegmentedControl<Direction> className="my-2.5 tabular-nums" aria-label={"Message direction for " + name}
      value={direction} fill options={[
        { value: "all", label: "All", adornment: messageTotal(all).toLocaleString() },
        { value: "to", label: name.length > 12 ? "Incoming" : "To " + name, adornment: messageTotal(to).toLocaleString() },
        { value: "from", label: name.length > 12 ? "Outgoing" : "From " + name, adornment: messageTotal(from).toLocaleString() },
      ]} onValueChange={next => update({ direction: next, limit: PAGE })} />}
    {note && <div className={NOTE}>{note}</div>}
    {!count && <p className={NOTE}>{empty ?? (through != null ? "No messages yet." : "No messages were recorded here.")}</p>}
    {visible.slice(-limit).reverse().map(row => {
      // Use the original position across filters, never a message body in history.
      const key = row.id ?? JSON.stringify([row.at, row.kind, positions.get(row)])
      return <Message key={key} anchor={key} message={row} context={context} read={read} renderFooter={renderFooter} mode={view.expanded[key]} onModeChange={mode => expand(key, mode)} />
    })}
    {visible.length > limit && <Button size="sm" variant="secondary" onClick={() => update({ limit: limit + PAGE })}>Show earlier messages</Button>}
  </section>
}
