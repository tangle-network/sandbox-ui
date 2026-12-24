"use client"

import { type ReactNode, type Ref, useImperativeHandle, useLayoutEffect, useRef, useState } from "react"
import { ArrowUpRight } from "lucide-react"
import { Button, SegmentedControl, StatusPill, type StatusTone } from "@tangle-network/ui/primitives"
import { isOpen, statusMeta, type RunStatus } from "@tangle-network/ui/run"
import { cn } from "../lib/utils"

/** What one agent's card says. Leave out what the record does not hold. */
export interface AgentWallAgent {
  id: string
  name: string
  status: RunStatus
  /** Still working. Read from the status when absent. */
  open?: boolean
  /** The state in words, when the status alone does not say it. */
  state?: string
  tone?: StatusTone
  /** It was started and left no work, so it is drawn apart from one that ran. */
  idle?: boolean
  failure?: string
  /** The harness and model it runs on. */
  seat?: ReactNode
  /** What it is doing now, or did last. */
  activity?: ReactNode
  /** Its own words, or the words it was given, under what they are. */
  words?: { label: string; text: string }
  /** Short figures, such as its tool calls and tokens. */
  readings?: readonly string[]
}

const TONES: Partial<Record<RunStatus, StatusTone>> = { failed: "danger", done: "success", "needs-you": "warning", running: "running" }
const PRESS = "h-auto min-w-0 max-w-full whitespace-normal rounded-[.6rem] p-[.4rem] -m-[.4rem] text-left text-[length:var(--font-size-base)] hover:bg-[var(--ix-hover-bg)] focus-visible:bg-[var(--ix-hover-bg)] active:bg-[var(--ix-sel-bg)]"
const QUIET = "text-[length:var(--font-size-sm)] text-muted-foreground"

export interface AgentWallCardProps extends Omit<AgentWallAgent, "id" | "open"> {
  mark?: ReactNode
  onOpen?: () => void
  /** Opens what the words come from. Defaults to `onOpen`. */
  onOpenWords?: () => void
  /** What the host adds between the words and the figures. */
  detail?: ReactNode
  children?: ReactNode
}

/** One agent of a team at work: who it is, what it is doing, and what it last said. */
export function AgentWallCard({ name, mark, status, state, tone, idle, failure, seat, activity, words, detail, readings, onOpen, onOpenWords = onOpen, children }: AgentWallCardProps) {
  const title = <>{mark}<strong className="font-semibold">{name}</strong></>
  const said = words && <>
    <span className={cn("inline-flex items-center gap-[.35rem]", QUIET)}>{words.label}{onOpenWords && <> <ArrowUpRight size={14} aria-hidden /></>}</span>
    <span className="line-clamp-3">{words.text}</span>
  </>
  return <article data-idle={idle || undefined} data-status={status}
    className={cn("flex min-w-0 flex-col gap-[.85rem] rounded-2xl border border-border p-[1.1rem] [overflow-wrap:anywhere]",
      idle ? "border-dashed bg-transparent" : "bg-[light-dark(hsl(var(--card)),var(--md3-surface-container-high))]")}>
    <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      {onOpen ? <Button variant="bare" onClick={onOpen} title={"Open " + name} className={cn(PRESS, "flex items-center gap-[.55rem]")}>{title}<ArrowUpRight size={16} aria-hidden /></Button>
        : <span className="flex min-w-0 items-center gap-[.55rem] text-[length:var(--font-size-base)]">{title}</span>}
      <StatusPill tone={tone ?? TONES[status] ?? "neutral"} size="md">{state ?? statusMeta(status).label}</StatusPill>
    </header>
    {failure && <p className="m-0 line-clamp-3 text-sm">{failure}</p>}
    {seat && <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-2", QUIET)}>{seat}</div>}
    {activity}
    {said && (onOpenWords ? <Button variant="bare" onClick={onOpenWords} className={cn(PRESS, "grid justify-items-start gap-[.2rem] font-normal leading-[1.5]")}>{said}</Button>
      : <div className="grid justify-items-start gap-[.2rem] leading-[1.5]">{said}</div>)}
    {detail}
    {readings && readings.length > 0 && <div className={cn(QUIET, "tabular-nums leading-[1.55]")}>{readings.join(" · ")}</div>}
    {children}
  </article>
}

// A wall can be hidden and shown again, and its cards change height as a stream reconnects. Keep the same
// agent in view until the reader takes over, even on mobile WebKit.
function useWallPosition(remember?: Ref<() => void>) {
  const pane = useRef<HTMLElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const anchor = useRef<{ card: Element; offset: number } | null>(null)
  // Remember the visible card before the view is hidden and its size changes.
  useImperativeHandle(remember, () => () => {
    const view = pane.current, cards = grid.current
    if (!view || !cards) return
    const top = view.getBoundingClientRect().top
    const card = view.scrollTop > 0 && Array.from(cards.children).find(child => child.getBoundingClientRect().bottom > top)
    anchor.current = card ? { card, offset: card.getBoundingClientRect().top - top } : null
  }, [])
  useLayoutEffect(() => {
    const view = pane.current, cards = grid.current, saved = anchor.current
    if (!view || !cards || !saved) return
    const restore = () => {
      if (!cards.contains(saved.card) || !view.clientHeight) return
      const delta = saved.card.getBoundingClientRect().top - view.getBoundingClientRect().top - saved.offset
      if (Math.abs(delta) > 1) view.scrollTop += delta
    }
    const stop = new AbortController()
    restore()
    const observer = new ResizeObserver(restore)
    observer.observe(cards)
    observer.observe(view)
    stop.signal.addEventListener("abort", () => observer.disconnect())
    for (const event of ["wheel", "pointerdown", "touchstart", "keydown", "focusin"]) {
      view.addEventListener(event, () => stop.abort(), { signal: stop.signal, passive: true })
    }
    return () => stop.abort()
  }, [])
  return { pane, grid }
}

export interface AgentWallProps<A extends AgentWallAgent = AgentWallAgent> {
  agents: readonly A[]
  /** The agent that runs the team stays first. The others keep the order they are given in, so an update never moves a card. */
  leadId?: string
  /** The states are those of one moment, now or a replay's playhead, so the agents still working can be picked out. */
  current?: boolean
  onOpenAgent?: (id: string) => void
  renderMark?: (agent: A) => ReactNode
  /** Draw an agent's card, usually as an `AgentWallCard` with more in it. */
  renderAgent?: (agent: A) => ReactNode
  /** Draw the bar above the wall around its filter. The filter is null when every agent would pass it. */
  renderBar?: (filter: ReactNode) => ReactNode
  /** Call it before hiding the wall, and the same agent is in view when it returns. */
  remember?: Ref<() => void>
  className?: string
}

/**
 * A team at work, one card per agent, side by side. It draws the states it is given, live or as of a replay's playhead,
 * and holds no connection or clock of its own. Put it in a column that has a height: the cards scroll inside it.
 */
export function AgentWall<A extends AgentWallAgent = AgentWallAgent>({ agents, leadId, current = false, onOpenAgent, renderMark, renderAgent, renderBar, remember, className }: AgentWallProps<A>) {
  const { pane, grid } = useWallPosition(remember)
  const active = agents.filter(agent => agent.open ?? isOpen(agent.status))
  const failed = agents.filter(agent => agent.status === "failed")
  const [choice, choose] = useState<string>()
  const canShowOpen = current && active.length > 0 && active.length < agents.length
  const options = [{ value: "all", label: "All", adornment: agents.length }]
  if (canShowOpen) options.push({ value: "open", label: "Open", adornment: active.length })
  if (failed.length && failed.length < agents.length) options.push({ value: "failed", label: "Failed", adornment: failed.length })
  // Keep an explicit choice while it still has results, even as the last open agent finishes.
  const selected = options.find(option => option.value === choice)?.value ?? (canShowOpen && agents.length > 6 ? "open" : "all")
  const visible = selected === "open" ? active : selected === "failed" ? failed : agents
  // Producers can list children before the lead. An update must not reorder the other cards while someone reads one.
  const lead = visible.find(agent => agent.id === leadId)
  const shown = lead ? [lead, ...visible.filter(agent => agent !== lead)] : visible
  const filter = options.length > 1 ? <SegmentedControl aria-label="Agents to show" value={selected} options={options} onValueChange={choose} /> : null
  return <>
    {renderBar ? renderBar(filter) : filter && <header className="flex min-h-[var(--control-height-lg)] shrink-0 flex-wrap items-center gap-2 px-2 py-1">{filter}</header>}
    <section ref={pane} data-agent-wall="" aria-label="Fleet activity" className={cn("overflow-y-auto", className)}>
      <div ref={grid} className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] items-start gap-4 px-2 pb-4 pt-[.35rem]">
        {shown.map(agent => renderAgent ? <WallItem key={agent.id}>{renderAgent(agent)}</WallItem>
          : <AgentWallCard key={agent.id} {...agent} mark={renderMark?.(agent)} onOpen={onOpenAgent && (() => onOpenAgent(agent.id))} />)}
      </div>
    </section>
  </>
}

/** Keeps the host's card keyed by its agent, whatever key the host gave it. */
function WallItem({ children }: { children: ReactNode }) { return children }
