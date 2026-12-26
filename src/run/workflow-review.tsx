import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { GraphErrorBoundary, retryImport } from '@tangle-network/charts/react/agent-graph/presentation'
import { Gantt } from '@tangle-network/charts/react'
import { useLocalTime } from '@tangle-network/ui/hooks'
import { isOpen, RunStatusIcon, runStatus, statusMeta } from '@tangle-network/ui/run'
import { Markdown } from '@tangle-network/ui/markdown'
import { formatFullTime, formatSpanDuration, formatUtcTime } from '@tangle-network/ui/utils'
import { ArrowDown, ArrowUpLeft, ChevronDown, ChevronLeft, ChevronRight, Clock3, FileText, ListTree, TriangleAlert, Workflow, X } from 'lucide-react'
import { shortModel } from '../workflows/naming'
import { sayEnding } from '../workflows/words'
import { Clamped } from './clamped-text'
import { Conversation } from './workflow-conversation'
import { useLiveInspection } from './live-inspection'
import type { LiveRunTransport } from './live'
import { duration, workflowSteps, type RunEvidence, type Step, type Supervisor, type WorkflowSnapshot } from './workflow-model'
import type { StepLocation } from './workflow-location'
import { ConnectedFiles, FileChoices, StepFiles } from './workflow-files'
import { RawResult, StepResult } from './workflow-result'

const RunMap = lazy(() => retryImport(() => import('./workflow-map')))

type Host = { api: string; transport?: LiveRunTransport; rootIndex: number; run: Supervisor & RunEvidence; partialHistory?: WorkflowSnapshot['diagnostics'] }
type Destination = { location: StepLocation; navigate: (next: StepLocation) => void }
type ReviewProps = Host & Destination & { title?: string; heading?: boolean; now: number; controls?: ReactNode; notice?: ReactNode }
const elapsed = (ms?: number) => ms === undefined ? null : formatSpanDuration(ms)
const DAY = { month: 'short', day: 'numeric', year: 'numeric' } as const
/** The day and time a run started or ended, on the reader's own clock once the page is live. */
function RunTime({ at }: { at: string }) {
  const local = useLocalTime(), known = Number.isFinite(Date.parse(at))
  return <time dateTime={at} title={known && local ? formatFullTime(at) : undefined}>
    {!known ? at : local ? local(at, DAY) : formatUtcTime(at, true)}
  </time>
}

const colorOf = (status: string) => `var(${statusMeta(status).token})`

const said = (reason?: string) => reason && (sayEnding(reason) ?? reason)

function Summary({ step }: { step: Step }) {
  if (step.unfinished || step.skipped) return <>{step.statusLabel}</>
  if (step.patch) return <>{step.patch.name}</>
  if (step.suites.length) {
    const same = step.suites.every(s => s.inventory === step.suites[0].inventory && s.count === step.suites[0].count)
    return <>{same ? step.suites[0].count.toLocaleString() + ' tests' : step.suites.length + ' suites'}</>
  }
  if (step.active || step.status === 'not-started') return <>{step.statusLabel}</>
  if (step.files.length) return <>{step.files.length} {step.files.length === 1 ? 'file' : 'files'}</>
  const model = step.worker.materialization?.model
  if (step.check || step.worker.runtime === 'graph-check') return <>Check</>
  return <>{model?.status === 'known' && model.id ? shortModel(model.id) : 'Agent'}</>
}

type Navigation = { steps: Step[]; selected: Step; choose: (id: string) => void; now: number }
function Navigation({ steps, selected, choose, now }: Navigation) {
  const index = steps.indexOf(selected)
  const path = useRef<HTMLElement>(null)
  useEffect(() => {
    const rail = path.current
    const button = rail?.querySelector<HTMLElement>('[aria-current="step"]')
    if (!rail || !button) return
    const { top, bottom } = rail.getBoundingClientRect()
    const box = button.getBoundingClientRect()
    if (box.top < top || box.bottom > bottom) rail.scrollTop += box.top - top - (rail.clientHeight - box.height) / 2
  }, [selected.id])
  const names = new Map(steps.map(step => [step.id, step.label]))
  return <>
    <nav ref={path} className="wr-path" aria-label="Execution path">
      <div className="wr-path-heading"><h2>Execution</h2><span>{steps.length} {steps.length === 1 ? 'step' : 'steps'}</span></div>
      <ol>{steps.map((step, i) => {
        const previous = steps[i - 1]
        const connected = previous && step.sources.includes(previous.id)
        const incoming = step.delegatedBy ? [step.delegatedBy] : step.sources
        const explain = incoming.length > 1 || (!connected && incoming.length === 1)
        const took = duration(step.worker.startedAt, step.worker.endedAt, step.active ? now : undefined)
        return <li key={step.id}>
          {connected && <span className="wr-link" aria-hidden="true"><ArrowDown /></span>}
          <button type="button" data-step={step.id} aria-current={selected === step ? 'step' : undefined} onClick={() => choose(step.id)}>
            <span className="wr-point" data-status={step.status} style={{ color: colorOf(step.status) }}><RunStatusIcon status={step.status} aria-label={step.statusLabel} /></span>
            <span className="wr-step-name">{step.label}</span>
            {step.status === 'failed' && <span className="sr-only">Failed</span>}
            <span className="wr-time">{elapsed(took)}</span>
            <span className={step.patch ? "wr-summary" : "wr-summary wr-summary-wide"}><Summary step={step} /></span>
            {step.patch && <span className="wr-stat"><b>+{step.patch.added}</b> <b>−{step.patch.removed}</b></span>}
            {explain && <span className="wr-inputs">{step.delegatedBy ? 'Delegated by ' : 'From '}{incoming.map(id => names.get(id)).join(', ')}</span>}
          </button>
        </li>
      })}</ol>
    </nav>
    <nav className="wr-compact" aria-label="Choose step">
      <button type="button" aria-label="Previous step" disabled={index <= 0} onClick={() => choose(steps[index - 1].id)}><ChevronLeft /></button>
      <label><RunStatusIcon status={selected.status} aria-label={selected.statusLabel} />
        <span>{index + 1} of {steps.length} · {selected.label}
          {(selected.unfinished || selected.skipped) && <small>{selected.statusLabel}</small>}
        </span><ChevronDown />
        <select aria-label="Step" value={selected.id} onChange={event => choose(event.target.value)}>
          {steps.map((step, i) => <option key={step.id} value={step.id}>{i + 1} · {step.label} · {step.statusLabel}</option>)}
        </select>
      </label>
      <button type="button" aria-label="Next step" disabled={index >= steps.length - 1} onClick={() => choose(steps[index + 1].id)}><ChevronRight /></button>
    </nav>
  </>
}

function Inspector({ selected: step, choose, steps, api, run, rootIndex, transport, hidden, location, navigate }: Host & Destination & Omit<Navigation, 'now'> & { hidden: boolean }) {
  const { tab, file, call } = location.step === step.id ? location : {}
  const select = (tab: string, file?: string) => navigate({ step: step.id, tab, file, call })
  const { worker, check, files } = step
  const isAgent = worker.runtime !== 'graph-check' && !check
  const agentUrl = api + '/agents/' + rootIndex + '/' + encodeURIComponent(run.id) + '/' + encodeURIComponent(step.id)
  const inspection = useLiveInspection(isAgent ? agentUrl : undefined, step.active, transport?.fetch, worker.lastActivityAt, {
    open: tab === 'Files', key: file, choose: id => select('Files', id),
    related: <ConnectedFiles source={step} steps={steps}
      open={(step, file) => navigate({ step, tab: 'Files', file })} conversation={() => navigate({ step: step.id })} />,
  })
  const tabs = [
    ...(isAgent ? ['Conversation'] : ['Result']),
    ...(files.length || check?.outputs?.missing?.length || check?.outputs?.status === 'incomplete' || inspection.files ? ['Files'] : []),
    ...(inspection.context ? ['Context'] : []),
    ...(check?.tail ? ['Log'] : []), 'Data',
  ]
  const selected = tab && tabs.includes(tab) ? tab : tabs[0]
  const origin = step.delegatedBy ? [step.delegatedBy] : step.sources
  const parents = steps.filter(s => origin.includes(s.id))
  const patch = parents.find(s => s.patch && typeof step.value?.patchSha256 === 'string' && step.value.patchSha256 === s.value?.patchSha256)
  const model = worker.materialization?.model
  return <section className="wr-inspector" inert={hidden} aria-label={step.label + ' details'}>
    <header className="wr-step-header">
      <div className="wr-step-heading">
        <h2>{step.label}</h2>
        {(step.skipped || step.status !== runStatus(run.status)) && <span className="wr-status" data-status={step.status} style={{ color: colorOf(step.status) }}><RunStatusIcon status={step.status} aria-hidden />
          {step.status === 'done' && check?.pass === true ? 'Passed' : step.statusLabel}
        </span>}
      </div>
      {parents.length > 0 && <div className="wr-parents">
        {step.delegatedBy ? 'Delegated by' : patch && parents.length === 1 ? 'View patch' : 'From'}
        {parents.map(parent => <button key={parent.id} type="button" onClick={() => choose(parent.id)}><ArrowUpLeft />{parent === patch ? parent.patch?.name : parent.label}</button>)}
      </div>}
      {model?.status === 'known' && model.id && <small>{model.id}</small>}
      <nav aria-label="Step views">{tabs.map(name => <button key={name} type="button" aria-pressed={name === selected} onClick={() => select(name, file)}>
        {name}{name === 'Files' && !!files.length && <span>{files.length}</span>}
      </button>)}</nav>
    </header>
    {inspection.status}
    <div className="wr-view" key={selected} tabIndex={0} role="region" aria-label={selected}>
      {selected === 'Conversation' && !call && step.status === 'failed' &&
        <section className="wr-failure" aria-label="Step failure">
          <RunStatusIcon status="failed" />
          <Clamped text={said(worker.reason?.trim()) || 'No failure reason was recorded for this step.'} lines={2} />
        </section>}
      {selected === 'Result' && <StepResult step={step}>
        {!!files.length && <section aria-label="Saved files">
          <div className="wr-title">
            <h3>Saved files</h3>
            {files.length > 3 && <button type="button" onClick={() => select('Files')}>View all {files.length} files</button>}
          </div>
          <FileChoices step={step} limit={3} select={id => select('Files', id)} />
        </section>}
      </StepResult>}
      {selected === 'Files' && (inspection.files ?? <StepFiles step={step} selected={file} select={id => select('Files', id)} api={api} fetcher={transport?.fetch} />)}
      {selected === 'Conversation' && <Conversation url={agentUrl} transport={transport} silent={inspection.transcriptNote} settled={!step.active}
        call={call} onData={() => select('Data')} onCall={position => navigate({ step: step.id, tab: 'Conversation', file, call: position })} />}
      {selected === 'Context' && <div className="wr-result">{inspection.context}</div>}
      {selected === 'Log' && <section className="wr-result">{check?.truncated && <p>Showing the end of the log.</p>}<pre className="wr-plain">{check?.tail}</pre></section>}
      {selected === 'Data' && <RawResult step={step} />}
    </div>
  </section>
}

function timeline(run: Supervisor, steps: Step[], now: number) {
  return steps.flatMap(({ id, label, worker, status, statusLabel, active }) => {
    const start = duration(run.startedAt, worker.startedAt)
    const end = duration(run.startedAt, worker.endedAt, active ? now : undefined)
    if (start === undefined || end === undefined || end <= start) return []
    return [{ id, label, spans: [{ start, end, state: status }], detail: [statusLabel] }]
  })
}

function Timing({ lanes, choose }: { lanes: ReturnType<typeof timeline>; choose: Navigation['choose'] }) {
  if (!lanes.length) return null
  const colors = Object.fromEntries(lanes.flatMap(lane => lane.spans.map(({ state }) => [state, colorOf(state)])))
  return <section className="wr-timing" aria-label="Timeline">
    <div className="wr-title"><h3>Timeline</h3></div>
    {/* Between two rows at either width, so a longer chart shows part of the next one. */}
    <Gantt lanes={lanes} onSelect={choose} colors={colors} maxHeight={480} axis={ms => formatSpanDuration(ms)} span={(a, b) => formatSpanDuration(b - a)} />
  </section>
}

// A task can come from a webhook. Reading it must never fetch an embedded image or change the run's hash.
function instructionLink(url: string, key: string) {
  return key === 'href' && /^https?:\/\//i.test(url) ? url : undefined
}

type Overview = Pick<Host, 'run' | 'partialHistory'> & Pick<Navigation, 'steps' | 'choose'>
function RunNotes({ run: { outcome, lastRoute, reason }, partialHistory, steps, choose }: Overview) {
  const cause = outcome && outcome.kind !== 'winner' ? outcome.reason : undefined
  const route = lastRoute?.kind === 'stopped' ? lastRoute.reason : lastRoute?.detail
  // What was said in words below, as the runtime recorded it.
  const codes = [...new Set([cause, route, reason])].filter(text => said(text) !== text)
  const last = steps.at(-1)
  if (!cause && !lastRoute && !reason && !partialHistory) return null
  return <section className="wr-notes" aria-label="Run notes">
    <div className="wr-title">
      <h3>Run notes</h3>
      {cause && last?.status === 'failed' && <button type="button" onClick={() => choose(last.id)}>Review failed step</button>}
    </div>
    {cause && <p>{outcome?.kind === 'failed' ? 'The run failed.' : 'The run ended without selecting a result.'}</p>}
    {partialHistory && <p>Some events may be missing from this view.</p>}
    <dl className="wr-facts">
      {cause && cause !== route && <div><dt>Outcome reason</dt><dd>{said(cause)}</dd></div>}
      {lastRoute && <div data-recorded-route={lastRoute.kind}>
        <dt>{lastRoute.kind === 'stopped' ? 'Stopped' : 'Unrouted'}</dt><dd>{said(route)}</dd>
      </div>}
      {lastRoute?.kind === 'stopped' && lastRoute.code && lastRoute.code !== route &&
        <div><dt>Stop code</dt><dd>{lastRoute.code}</dd></div>}
      {reason && reason !== cause && reason !== route && <div><dt>Run reason</dt><dd>{said(reason)}</dd></div>}
      {codes.length > 0 && <div><dt>Recorded as</dt><dd>{codes.join('\n')}</dd></div>}
      {partialHistory?.length ? <div><dt>Partial history</dt>
        <dd>{partialHistory.map(d => d.source + ': ' + d.reason).join('\n')}</dd>
      </div> : null}
    </dl>
  </section>
}

function RunDetails({ run, partialHistory, rootIndex, api, transport, steps, choose, lanes, close }:
  Host & Pick<Navigation, 'steps' | 'choose'> & { lanes: ReturnType<typeof timeline>; close?: () => void }) {
  const [supervisor, setSupervisor] = useState(false)
  const [source, setSource] = useState(false)
  const root = encodeURIComponent(run.id)
  const url = api + '/agents/' + rootIndex + '/' + root + '/' + root
  const inspection = useLiveInspection(supervisor ? url : undefined, isOpen(run.status), transport?.fetch, run.lastActivityAt)
  return <section className="wr-inspector wr-details" aria-label="Run details">
    <header className="wr-details-header"><div className="wr-step-heading"><h2>Run details</h2>
      {close && <button type="button" onClick={close} aria-label="Close run details"><X /></button>}
    </div>
      <nav aria-label="Run views">
        <button type="button" aria-pressed={!supervisor} onClick={() => setSupervisor(false)}>Overview</button>
        <button type="button" aria-pressed={supervisor} onClick={() => setSupervisor(true)}>Supervisor</button>
      </nav>
    </header>
    {supervisor && inspection.status}
    <div className="wr-view" key={String(supervisor)} tabIndex={0}>
      {supervisor ? <Conversation url={url} transport={transport} silent={inspection.transcriptNote} settled={!isOpen(run.status)} /> : <div className="wr-result">
        <Timing {...{ lanes, choose }} />
        <RunNotes {...{ run, partialHistory, steps, choose }} />
        {run.task && run.task !== run.id && <section>
          <div className="wr-title">
            <h3>Instructions</h3>
            <button type="button" onClick={() => setSource(!source)}>{source ? 'Show formatted' : 'Show source'}</button>
          </div>
          {source ? <pre className="wr-task-source">{run.task}</pre> :
            <Markdown className="wr-task prose-sm" urlTransform={instructionLink}>{run.task}</Markdown>}
        </section>}
        <dl className="wr-facts">
          <div><dt>Run ID</dt><dd><code>{run.id}</code></dd></div>
          {run.startedAt && <div><dt>Started</dt><dd><RunTime at={run.startedAt} /></dd></div>}
          {run.completedAt && <div><dt>Finished</dt><dd><RunTime at={run.completedAt} /></dd></div>}
          {run.totals && <div><dt>Cost</dt><dd>{run.totals.usdKnown && run.totals.usd !== undefined ? '$' + run.totals.usd : 'Unreported'}</dd></div>}
          {run.totals?.tokensKnown && <><div><dt>Input tokens</dt><dd>{run.totals.tokensInput?.toLocaleString()}</dd></div>
            <div><dt>Output tokens</dt><dd>{run.totals.tokensOutput?.toLocaleString()}</dd></div></>}
        </dl>
      </div>}
    </div>
  </section>
}

export function WorkflowReview({ title, heading = true, now, controls, notice, location, navigate, ...host }: ReviewProps) {
  const { run, partialHistory } = host
  const steps = useMemo(() => workflowSteps(run), [run])
  const { step: picked, mode = 'step' } = location
  const [mapLoaded, loadMap] = useState(mode === 'map')
  const details = mode === 'details', graph = mode === 'map'
  const selected = steps.find(s => s.id === picked) ?? steps.find(s => s.active)
    ?? (runStatus(run.status) === 'failed' ? steps.find(s => s.status === 'failed') : undefined) ?? steps.at(-1)
  const frame = useRef<HTMLDivElement>(null)
  // The inspector sits beside the map when the host gives it room. A node
  // opens the inspector in place of the map only in the single-pane layout.
  const inspect = (next: StepLocation) => {
    const beside = graph && frame.current?.querySelector<HTMLElement>('.wr-inspector')?.clientWidth
    navigate({ ...next, mode: beside ? 'map' : 'step' })
  }
  const choose = (step: string) => inspect(step === picked ? location : { step })
  const show = (mode: StepLocation['mode']) => navigate({ ...location, step: selected?.id, mode })
  const total = duration(run.startedAt, run.completedAt, isOpen(run.status) ? now : undefined)
  const status = runStatus(run.status)
  const outcome = run.outcome?.kind
  const stopped = outcome === 'no-winner' || outcome === 'failed'
  const lanes = timeline(run, steps, now)
  const notes = partialHistory ? 'Partial history'
    : stopped ? selected?.status === 'failed' ? undefined : 'Why it stopped'
    : run.lastRoute || run.reason ? 'Run notes' : undefined
  const priorMode = useRef(mode)
  const returnMode = useRef<'map' | 'step'>('step')
  const closeDetails = () => show(returnMode.current)
  useLayoutEffect(() => {
    const was = priorMode.current
    if (mode === 'details' && was !== 'details') returnMode.current = was
    priorMode.current = mode
    const root = frame.current
    if (!root) return
    const focused = root.ownerDocument.activeElement
    if (mode !== 'step') {
      if (focused !== root.ownerDocument.body) return
      // A reopened link has no button click to give the viewer keyboard focus.
      const view = root.querySelector<HTMLElement>(mode === 'map' ? '.wr-map' : '.wr-details .wr-view')
      if (!view) return
      if (was === mode) {
        // The page opened here, so the reader did not move the focus and it
        // draws no ring until they do. Leaving the window blurs the pane too,
        // but keeps it the active element.
        const moved = () => {
          if (root.ownerDocument.activeElement === view) return
          view.removeAttribute('data-opened')
          view.removeEventListener('blur', moved)
        }
        view.setAttribute('data-opened', '')
        view.addEventListener('blur', moved)
      }
      view.focus({ preventScroll: true })
      return
    }
    if (was === 'step') return
    // A closed canvas becomes inert, and closing details removes its button.
    // Leave focus alone if it is still on an available control.
    if (focused && root.contains(focused) && !focused.closest('[inert]')) return
    root.querySelector<HTMLElement>('.wr-inspector:not([inert]) > .wr-view')?.focus({ preventScroll: true })
  }, [mode])
  return <div className="wr-frame" data-plain={heading ? undefined : ''} ref={frame} onKeyDown={event => {
    if (event.key !== 'Escape' || event.defaultPrevented || mode === 'step' || event.currentTarget.querySelector('.wr-map [data-fullscreen]')) return
    if (details) closeDetails()
    else show('step')
  }}>
    <header className="wr-heading" data-notes={notes || lanes.length ? true : undefined}>
      <div>
        {heading && <h1>{title || 'Workflow run'}</h1>}
        <div className="wr-meta">
          {heading && <span role="status" className="wr-status" data-status={status} data-run-outcome={stopped ? outcome : undefined} style={{ color: colorOf(status) }}>
            <RunStatusIcon status={status} aria-hidden />{statusMeta(status).label}
          </span>}
          {heading && outcome === 'winner' && <span data-run-outcome="winner">Result selected</span>}
          {heading && (outcome === 'no-winner' || run.status === 'no-winner') && <span>No result selected</span>}
          {notes && <span role="status" className="wr-notes-link" data-partial={!!partialHistory}>
            {partialHistory && <TriangleAlert aria-hidden="true" />}
            {selected ? <button type="button" aria-expanded={details} onClick={details ? closeDetails : () => show('details')}>
              {notes}{details ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
            </button> : notes}
          </span>}
          {!details && selected && lanes.length ? <button type="button" className="wr-timeline-link"
            onClick={() => show('details')}><Clock3 />Timeline{total !== undefined && <> · {elapsed(total)}</>}</button>
            : total !== undefined && <span><Clock3 />{elapsed(total)}</span>}
          {heading && run.startedAt && <RunTime at={run.startedAt} />}
        </div>
      </div>
      <div className="wr-actions">{controls}{selected && <>
        <button type="button" title="Graph" aria-label="Graph" aria-pressed={graph} onClick={() => { loadMap(true); show(graph ? 'step' : 'map') }}>
          <Workflow /><span>Graph</span>
        </button>
        <button type="button" title="Run details" aria-label="Run details" aria-pressed={details} onClick={details ? closeDetails : () => show('details')}>
          <FileText /><span>Run details</span>
        </button>
      </>}</div>
    </header>
    {notice}
    {picked && picked !== selected?.id && !isOpen(run.status) && <p role="alert">The linked step isn’t in this run.</p>}
    <div className="wr-workspace" data-view={selected ? mode : 'details'} data-single={steps.length === 1 || undefined}>
      {!selected && <div className="wr-empty"><ListTree />No steps recorded yet.</div>}
      {selected && steps.length > 1 && <Navigation {...{ steps, selected, choose, now }} />}
      {(mapLoaded || graph) && selected && <section className="wr-map" inert={!graph} tabIndex={-1} aria-label="Execution graph">
        <GraphErrorBoundary fallback={<p role="alert">Couldn’t draw the graph. <button type="button" onClick={() => show('step')}>Back to steps</button></p>}>
          <Suspense fallback={<p role="status">Loading graph…</p>}>
            <RunMap {...{ steps, selected, choose, now }} />
          </Suspense>
        </GraphErrorBoundary>
      </section>}
      {selected && <Inspector {...host} location={location} navigate={inspect} hidden={details} key={selected.id} {...{ steps, selected, choose }} />}
      {(details || !selected) && <RunDetails {...host} {...{ steps, choose, lanes }} close={selected ? closeDetails : undefined} />}
    </div>
  </div>
}
