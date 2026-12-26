import { isOpen, runStatus, statusMeta } from '@tangle-network/ui/run/status-meta'
import { useCallback, useMemo, useRef, useState } from 'react'
import type { FlowSpan, FlowTrace } from '@tangle-network/charts'
import { TraceWorkspace } from './trace-workspace'
import { useEventStream, type AgentStreamOpener } from './event-stream'
import { type AgentGraphNode } from '../workflows/AgentGraph'
import { liveActivity } from './agent-stream'
import { useLiveInspection } from './live-inspection'
import { useRunLocation } from './workflow-location'
import { WorkflowReview } from './workflow-review'
import type { RunEvidence, WorkflowSnapshot } from './workflow-model'

// The TopSnapshot wire contract lives in wire.ts beside its drift guard (a dev-time, bidirectional
// assignability check against agent-runtime's exported type). Runtime owns all lifecycle/accounting projection.
import type { Snapshot } from './wire'
type Spend = { usd: number; usdKnown?: boolean }
type Worker = Snapshot['supervisors'][number]['workers'][number]
type Node = NonNullable<Snapshot['pursuit']>['nodes'][number]
const time = (value?: string) => { const ms = value ? Date.parse(value) : Number.NaN; return Number.isFinite(ms) ? ms : undefined }
const iso = (ms?: number) => ms !== undefined && Number.isFinite(ms) ? new Date(ms).toISOString() : undefined
// A run with no spawn journal (a retained or observer-only run) has its agents only as pursuit nodes; their spawn and
// settle clocks fill the times a worker lacks, so no recorded agent loses its card or its waterfall bar.
const withNodes = (run: Snapshot['supervisors'][number], nodes: ReadonlyMap<string, Node>): Worker[] => [
  ...run.workers.map((worker) => { const node = nodes.get(worker.id); return { ...worker, startedAt: worker.startedAt ?? iso(node?.timing?.startedAt), endedAt: worker.endedAt ?? iso(node?.timing?.settledAt ?? node?.settledAt) } }),
  ...[...nodes.values()].filter((node) => node.id !== run.id && !run.workers.some((worker) => worker.id === node.id)).map((node) => ({ id: node.id, parent: node.parentId, label: node.label ?? node.id, runtime: node.runtime, status: node.status ?? 'unknown', startedAt: iso(node.timing?.startedAt), endedAt: iso(node.timing?.settledAt ?? node.settledAt) })),
]
// A missing or unknown spend is unknown, never zero, and never drops the agent.
const cost = (...spends: (Spend | undefined)[]) => spends.every((spend) => spend && spend.usdKnown !== false && Number.isFinite(spend.usd) && spend.usd >= 0) ? spends.reduce((sum, spend) => sum + (spend?.usd ?? 0), 0) : undefined
type Frame = RunEvidence & { sequence: number; observedAt: number; reset: boolean; snapshots: WorkflowSnapshot[] }
type LiveRunProps = {
  api: string; transport?: LiveRunTransport; workflowTitle?: string; linkSteps?: boolean
  /** False on a page that already says the workflow run's name, state and start. */
  heading?: boolean
}

// A hosted frame describes exactly one supervisor. Multi-run servers attach each run's evidence to
// that supervisor. Never broadcast the same check results to unrelated roots, even on a reset.
function frameSnapshots(frame: Frame) {
  const [snapshot] = frame.snapshots
  if (frame.snapshots.length !== 1 || snapshot.supervisors.length !== 1 || !(frame.checks || frame.routes)) return frame.snapshots
  const [run] = snapshot.supervisors
  return [{ ...snapshot, supervisors: [{ ...run, checks: frame.checks ?? run.checks, routes: frame.routes ?? run.routes }] }]
}

/** Keep one transport identity per authenticated account; changing it discards the previous view. */
export interface LiveRunTransport {
  fetch?: typeof globalThis.fetch
  openEventSource?: AgentStreamOpener
}

/** Both the Discovery host and agent-runtime-top mount this same stream consumer and shared run workspace. */
export function LiveRun(props: LiveRunProps) {
  const scope = useRef({ api: props.api, transport: props.transport, fetcher: props.transport?.fetch, opener: props.transport?.openEventSource, revision: 0 })
  if (scope.current.api !== props.api || scope.current.transport !== props.transport || scope.current.fetcher !== props.transport?.fetch || scope.current.opener !== props.transport?.openEventSource)
    scope.current = { api: props.api, transport: props.transport, fetcher: props.transport?.fetch, opener: props.transport?.openEventSource, revision: scope.current.revision + 1 }
  return <LiveRunView key={scope.current.revision} {...props} />
}

/** The trace draws only what has begun, so charts has no state for work that never ran. */
const traceStatus = (status: string): FlowSpan['status'] => {
  const state = runStatus(status)
  return state === 'not-started' || state === 'skipped' ? 'idle' : state
}

function LiveRunView({ api, transport, workflowTitle, linkSteps = false, heading }: LiveRunProps) {
  const [snapshots, setSnapshots] = useState<WorkflowSnapshot[]>([])
  const [error, setError] = useState<string | null>(null)
  const [connected, setConnected] = useState(false)
  const [ended, setEnded] = useState(false)
  const [selected, setSelected] = useState('')
  const { current, navigate } = useRunLocation(linkSteps)
  const [rendered, setRendered] = useState(0)
  const [agent, setAgent] = useState<string>()
  const [conversationOpen, setConversationOpen] = useState(true)
  useEventStream(`${api}/events`, {
    opener: transport?.openEventSource,
    onLiveChange: setConnected,
    events: {
      snapshot: message => {
        try {
          const frame = JSON.parse(message.data) as Frame
          if (!Array.isArray(frame.snapshots)) throw new Error('Invalid snapshot stream')
          const incoming = frameSnapshots(frame)
          setSnapshots(prior => {
            const byRoot = new Map((frame.reset ? [] : prior).map(snapshot => [snapshot.root, snapshot]))
            for (const snapshot of incoming) byRoot.set(snapshot.root, snapshot)
            return [...byRoot.values()]
          })
          setRendered(frame.sequence); setError(null); setConnected(true)
        } catch (cause) { setError(String(cause)) }
      },
      unavailable: () => setError('The run snapshot is unavailable'),
      end: () => setEnded(true),
    },
  })

  const runs = snapshots.flatMap((snapshot, root) => snapshot.supervisors.map((run) => ({ snapshot, root, run, key: JSON.stringify([snapshot.root, run.id]) })))
  const matches = current.run ? runs.filter(item => item.run.id === current.run) : []
  const active = (matches.length === 1 ? matches[0] : undefined) ?? runs.find(item => item.key === selected) ?? runs[0]
  // One map for node facts and one memoized projection per snapshot: every SSE frame rebuilds the view once, not
  // cards, edges and lookups per render (the first draft did an O(agents^2) find per worker on every heartbeat).
  const nodeIndex = useMemo(() => { const index = new Map<string, Node>(); for (const node of active?.snapshot.pursuit?.nodes ?? []) if (node.runId === active.run.id) index.set(node.id, node); return index }, [active?.snapshot, active?.run.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const run = useMemo(() => active ? { ...active.run, workers: withNodes(active.run, nodeIndex) } : undefined, [active?.run, nodeIndex]) // eslint-disable-line react-hooks/exhaustive-deps
  const receiptIndex = useMemo(() => new Map((run?.workers ?? []).map((worker) => [worker.id, worker])), [run])
  const activity = useMemo(() => new Map(run?.workers.map(worker => [worker.id, liveActivity(worker.liveTail)])), [run])
  const detail = useCallback((id: string) => { const receipt = receiptIndex.get(id)?.materialization; return [(receipt?.model?.status === 'known' ? receipt.model.id : undefined), receipt?.backend].filter(Boolean).join(' · ') || undefined }, [receiptIndex])
  const outcome = run?.outcome
  const outcomeText = outcome && statusMeta(outcome.kind).label + (outcome.kind === 'winner' ? '' : ': ' + outcome.reason)
  const startedAt = run ? Math.min(...[run.startedAt, ...run.workers.map((worker) => worker.startedAt)].flatMap((value) => value && Number.isFinite(Date.parse(value)) ? [Date.parse(value)] : [])) : undefined
  const trace = useMemo((): FlowTrace => {
    const at = active?.snapshot.generatedAt ?? Date.now()
    const first = startedAt !== undefined && Number.isFinite(startedAt) ? startedAt : at
    const spans: FlowSpan[] = (run?.workers ?? []).flatMap((worker) => {
      if (!worker.startedAt || !Number.isFinite(Date.parse(worker.startedAt))) return []
      const start = Math.max(0, Date.parse(worker.startedAt) - first)
      const end = time(worker.endedAt) ?? (isOpen(worker.status) ? at : Date.parse(worker.startedAt))
      const costUsd = cost(worker.spend, worker.metered)
      const events = activity.get(worker.id) ?? []
      const marks = events.flatMap(event => event.at !== undefined && event.at >= first + start && event.at <= end ? [{ at: event.at - first, label: event.label }] : [])
      return [{ id: worker.id, parentId: worker.parent && worker.parent !== worker.id ? worker.parent : run!.id, name: worker.label, kind: 'pipeline', marks, startMs: start, endMs: Math.max(start, end - first), status: traceStatus(worker.status), ...(costUsd !== undefined ? { costUsd } : {}), ...(worker.lastActivityAt !== undefined ? { activityAt: [worker.lastActivityAt - first], medianEventGapMs: worker.medianEventGapMs } : {}), ...(detail(worker.id) ? { detail: detail(worker.id) } : {}), ...(runStatus(worker.status) === 'failed' && worker.reason ? { facts: [{ label: 'Failure', value: worker.reason }] } : {}) }]
    })
    if (run?.startedAt && run.status !== 'unobserved' && !spans.some((span) => span.id === run.id)) spans.unshift({ id: run.id, name: 'root', kind: 'pipeline', detail: detail(run.id), startMs: Math.max(0, Date.parse(run.startedAt) - first), endMs: Math.max(0, Date.parse(run.completedAt ?? new Date(at).toISOString()) - first), status: traceStatus(run.status), facts: [...(runStatus(run.status) === 'failed' && run.reason ? [{ label: 'Failure', value: run.reason }] : []), ...(run.totals?.usdKnown === false && cost(run.driverSpend) === undefined ? [{ label: 'Cost', value: 'Unreported' }] : [])], ...(run.lastActivityAt !== undefined ? { activityAt: [run.lastActivityAt - first], medianEventGapMs: run.medianEventGapMs } : {}), ...(cost(run.driverSpend) !== undefined ? { costUsd: cost(run.driverSpend) } : {}) })
    const totals = run?.totals
    return { spans, ...(totals?.usdKnown === true && typeof totals.usd === 'number' && Number.isFinite(totals.usd) && totals.usd >= 0 ? { costUsd: totals.usd } : {}), totalMs: Math.max(0, ...spans.map((span) => span.endMs)), ...(totals?.tokensKnown !== false && typeof totals?.tokensInput === 'number' && Number.isFinite(totals.tokensInput) && totals.tokensInput >= 0 ? { promptTokens: totals.tokensInput } : {}), ...(totals?.tokensKnown !== false && typeof totals?.tokensOutput === 'number' && Number.isFinite(totals.tokensOutput) && totals.tokensOutput >= 0 ? { completionTokens: totals.tokensOutput } : {}), errors: spans.filter((span) => span.status === 'failed').length }
  }, [active?.snapshot, run, activity, detail, startedAt])
  // Every recorded worker gets a card, timed or not; the waterfall only places workers with a recorded start.
  const view = useMemo(() => {
  const workers = run?.workers.filter((worker) => worker.id !== run.id) ?? []
  const nodes: AgentGraphNode[] = run ? [
    { id: run.id, label: 'root', status: runStatus(run.status), model: detail(run.id), costUsd: cost(run.driverSpend), startedAt: time(run.startedAt), lastActivityAt: run.lastActivityAt, medianEventGapMs: run.medianEventGapMs, result: outcomeText ?? run.reason ?? (runStatus(run.status) === 'failed' ? 'Failure cause not recorded' : undefined) },
    ...workers.map((worker) => ({ id: worker.id, label: worker.label, harness: worker.runtime, model: detail(worker.id), status: runStatus(worker.status), costUsd: cost(worker.spend, worker.metered), startedAt: time(worker.startedAt), lastActivityAt: worker.lastActivityAt, medianEventGapMs: worker.medianEventGapMs, turn: activity.get(worker.id)?.at(-1)?.label, events: activity.get(worker.id), result: worker.reason ?? (runStatus(worker.status) === 'failed' ? 'Failure cause not recorded' : worker.verdict) })),
  ] : []
  const known = new Set(nodes.map((node) => node.id))
  const edges = workers.map((worker) => ({ from: worker.parent && worker.parent !== worker.id && known.has(worker.parent) ? worker.parent : run!.id, to: worker.id, kind: 'spawn' as const }))
  const agentCards = Object.fromEntries(nodes.map(({ id, label, harness, model, turn, events, result, status, costUsd, startedAt, lastActivityAt, medianEventGapMs }) => [id, { label, harness, model, turn, events, result, ...(startedAt === undefined ? { status, costUsd, lastActivityAt, medianEventGapMs } : {}) }]))
  return { workers, nodes, edges, agentCards }
  }, [run, activity, detail, outcomeText]) // eslint-disable-line react-hooks/exhaustive-deps
  const { workers, nodes, edges, agentCards } = view
  const workflow = workflowTitle !== undefined || !!run?.routes?.length || !!run?.checks?.length
  const inspection = useLiveInspection(!workflow && active && agent ? `${api}/agents/${active.root}/${encodeURIComponent(active.run.id)}/${encodeURIComponent(agent)}` : undefined, !!run && isOpen(run.status), transport?.fetch, run?.workers.find(worker => worker.id === agent)?.lastActivityAt)
  const picker = <label>Run<select aria-label="Run" value={active?.key ?? ''} onChange={(event) => { setSelected(event.target.value); setAgent(undefined); navigate({ run: runs.find(item => item.key === event.target.value)?.run.id }) }}>{runs.map((item) => <option key={item.key} value={item.key}>{item.run.id}</option>)}</select></label>
  const diagnostics = (active ? [active.snapshot] : snapshots).filter(snapshot => snapshot.completeness === 'partial')
    .map(snapshot => <p key={snapshot.root} role="alert">Partial capture: {snapshot.diagnostics.map(d => d.source + ': ' + d.reason).join(' · ')}</p>)
  if (workflow) return (
    <section className="wr-root" aria-label="Workflow run" data-api={api} data-top-sequence={rendered}>
      {active && run ? <WorkflowReview key={active.key} rootIndex={active.root} api={api} transport={transport} run={run}
        location={current.run === run.id && (matches.length === 1 || selected === active.key) ? current : {}}
        navigate={next => { setSelected(active.key); navigate({ ...next, run: run.id }) }}
        now={active.snapshot.generatedAt} title={workflowTitle} heading={heading} controls={runs.length > 1 ? picker : undefined}
        partialHistory={active.snapshot.completeness === 'partial' ? active.snapshot.diagnostics : undefined}
        notice={<>
          {error && <p role="alert">{error}</p>}
          {!error && !ended && !connected && isOpen(run.status) && <p role="status">Reconnecting…</p>}
        </>} /> : <>
          {diagnostics}
          <p role={error ? 'alert' : 'status'}>{error || (ended || connected ? 'No recorded steps.' : 'Loading run…')}</p>
        </>}
    </section>
  )
  return (
    <main className="ws-live" data-api={api} data-top-sequence={rendered}>
      <header>
        {picker}
        <span role="status">{ended ? 'Finished · viewer closed' : connected ? '● Connected' : snapshots.length ? '○ Reconnecting' : 'Connecting…'}</span>
      </header>
      {active?.run.task && active.run.task !== active.run.id && <p>{active.run.task}</p>}
      {outcomeText && <p role="status" data-run-outcome={outcome!.kind}>{outcomeText}</p>}
      {run?.lastRoute && <p data-recorded-route={run.lastRoute.kind}>{run.lastRoute.kind === 'stopped' ? `Stopped: ${run.lastRoute.reason}` : `Unrouted: ${run.lastRoute.detail}`}</p>}
      {error && <p role="alert">{error}</p>}
      {/* With no run to show, every root's diagnostics say why; an unreadable root is never "no agents". */}
      {diagnostics}
      {active ? (
        <TraceWorkspace key={active.key} docked trace={trace} label="Run" selectedAgentId={agent} conversationOpen={conversationOpen} openEventSource={transport?.openEventSource} onSelectAgent={(id) => { if (id) setAgent(id); setConversationOpen(id !== undefined) }} live={isOpen(active.run.status) || run!.workers.some((worker) => isOpen(worker.status))} startedAt={Number.isFinite(startedAt) ? startedAt : undefined} agentCards={agentCards} agentGraph={{ defaultLayout: 'tree', edges }} defaultView="graph" maxHeight={650} files={inspection.files} scoreboard={inspection.status} transcriptNote={() => inspection.transcriptNote} conversationContext={inspection.context} streamUrl={(id) => `${api}/agents/${active.root}/${encodeURIComponent(active.run.id)}/${encodeURIComponent(id)}/stream`} />
      ) : connected && !snapshots.some((snapshot) => snapshot.completeness === 'partial') && <p role="status">No recorded agents in these roots.</p>}
    </main>
  )
}
