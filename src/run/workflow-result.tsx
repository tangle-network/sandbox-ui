import { useState, type ReactNode } from 'react'
import { Check, CircleCheck, CircleX, FileCode2, Minus } from 'lucide-react'
import { useHostThemeType } from '../workbench/syntax'
import { UnifiedPatchView } from '../workbench/diff-view'
import { workflowLabel, type Step } from './workflow-model'
import { previewValue } from './record/recorded-result'

export function PlainText({ text, label }: { text: string; label: string }) {
  return <pre tabIndex={0} aria-label={label} className="wr-plain">{text}</pre>
}

function Cell({ value }: { value: unknown }) {
  if (value === undefined) return <span aria-label="Absent">—</span>
  if (typeof value !== 'boolean') return <>{String(value)}</>
  return <span className="wr-bool">{value ? <Check /> : <Minus />}{value ? 'True' : 'False'}</span>
}

function Comparison({ step }: { step: Step }) {
  const { changes, suites } = step
  const changed = changes.filter(row => row.before !== row.after)
  const aligned = suites.length > 1 && suites.every(s => s.inventory === suites[0].inventory && s.count === suites[0].count)
  return <>
    {!!changes.length && <section>
      <div className="wr-title"><h3>Behavior</h3><span>{changed.length ? changed.length + ' changed' : 'Unchanged'}</span></div>
      <table aria-label="Before and after" className="wr-comparison">
        <thead><tr><th scope="col">Check</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
        <tbody>{changes.map(row => <tr key={row.key} data-changed={row.before !== row.after || undefined}>
          <th scope="row">{workflowLabel(row.key)}</th>
          <td><Cell value={row.before} /></td><td><Cell value={row.after} /></td>
        </tr>)}</tbody>
      </table>
    </section>}
    {!!suites.length && <section>
      <div className="wr-title"><h3>Test suites</h3>{aligned && <span>Same {suites[0].count.toLocaleString()} tests in each run</span>}</div>
      <table aria-label="Test suites" className="wr-suites">
        <tbody>{suites.map(suite => <tr key={suite.key}>
          <th scope="row">{workflowLabel(suite.key)}</th>
          <td>{suite.count.toLocaleString()} {suite.count === 1 ? 'test' : 'tests'}</td>
          <td><span className="wr-verdict" data-ok={suite.pass}>{suite.pass ? <CircleCheck /> : <CircleX />}{suite.pass ? 'Passed' : 'Failed'}</span></td>
        </tr>)}</tbody>
      </table>
    </section>}
  </>
}

function OutputValue({ label, value }: { label: string; value: unknown }) {
  const [open, setOpen] = useState(false)
  if (typeof value === 'boolean') return <Cell value={value} />
  if (value === null || (typeof value !== 'object' && !(typeof value === 'string' && value.length > 92)))
    return <>{previewValue(value)}</>
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{previewValue(value)}</summary>
    {open && <PlainText label={label} text={typeof value === 'string' ? value : JSON.stringify(value, null, 2)} />}
  </details>
}

function Fields({ step }: { step: Step }) {
  const { value, patch, changes, suites } = step
  const shown = new Set(suites.map(row => row.key))
  if (changes.length) { shown.add('before'); shown.add('after') }
  if (patch) {
    shown.add('patch')
    if (value?.changed === true) shown.add('changed')
  }
  if (typeof value?.pass === 'boolean' && value.pass === step.check?.pass) shown.add('pass')
  if (step.skipped) {
    shown.add('ran')
    if (typeof value?.note === 'string') shown.add('note')
  }
  const entries = Object.entries(value ?? {}).filter(([key]) => !shown.has(key))
  if (!entries.length) return step.skipped || changes.length || suites.length || patch || step.files.length ? null : <p>{step.check?.pass ? 'Check passed.' : 'No additional fields to display.'}</p>
  const facts = <dl className="wr-facts">
    {entries.map(([key, item]) => <div key={key}>
      <dt>{workflowLabel(key)}</dt>
      <dd><OutputValue label={key} value={item} /></dd>
    </div>)}
  </dl>
  return step.skipped || patch || changes.length || suites.length
    ? <details className="wr-attributes"><summary>Additional details</summary>{facts}</details>
    : <section>
        <div className="wr-title">
          <h3>Check output</h3>
          {typeof step.check?.pass === 'boolean' && (step.status === 'done' || !step.check.pass) &&
            <span className="wr-verdict" data-ok={step.check.pass}>
              {step.check.pass ? <><CircleCheck />Passed</> : <><CircleX />Failed</>}
            </span>}
        </div>
        {facts}
      </section>
}

export function StepResult({ step, children }: { step: Step; children?: ReactNode }) {
  const theme = useHostThemeType()
  const { patch, changes, suites, worker, check, value } = step
  const reason = check?.reason || worker.reason
  const rich = !!(patch || changes.length || suites.length)
  const output = check?.json
  return <div className="wr-result">
    {reason && <p className="wr-reason">{reason}</p>}
    {step.skipped && typeof value?.note === 'string' && value.note !== reason &&
      <p className="wr-reason">{value.note}</p>}
    {typeof check?.exitCode === 'number' && check.exitCode !== 0 && <p className="wr-problem">Process exited with code {check.exitCode}</p>}
    {patch && <section>
      <div className="wr-title">
        <h3><FileCode2 />{patch.name}</h3>
        <span className="wr-stat"><b>+{patch.added}</b> <b>−{patch.removed}</b></span>
      </div>
      {patch.count === 1
        ? <UnifiedPatchView patch={patch.patch} filename={patch.name} themeType={theme} showFileHeader={false} className="wr-patch" />
        : <PlainText text={patch.patch} label="Recorded patch" />}
    </section>}
    <Comparison step={step} />
    {value && <Fields step={step} />}
    {children}
    {!value && output !== undefined && <PlainText text={typeof output === 'string' ? output : JSON.stringify(output, null, 2)} label="Output" />}
    {!rich && !reason && !step.skipped && output === undefined && (check?.tail
      ? <PlainText text={check.tail} label="Output" />
      : <p>{step.status === 'not-started' ? 'This step has not started.' : step.active ? 'Waiting for the step to report its result.' : worker.verdict || (check?.pass === true ? 'Check passed.' : 'No result was recorded.')}</p>)}
    {step.status === 'failed' && output !== undefined && check?.tail && <PlainText text={check.tail} label="Failure output" />}
  </div>
}

export function RawResult({ step }: { step: Step }) {
  const [copied, setCopied] = useState<'Copy JSON' | 'Copied' | 'Select to copy'>('Copy JSON')
  const { id, label, parent, status, runtime, verdict, reason, startedAt, endedAt, materialization } = step.worker
  const text = JSON.stringify(step.check ?? { id, label, parent, status, runtime, verdict, reason, startedAt, endedAt, materialization }, null, 2)
  return <section className="wr-result wr-document">
    <div className="wr-title wr-document-actions"><h3>Recorded data</h3><button type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setCopied('Copied') } catch { setCopied('Select to copy') }
    }}>{copied}</button></div>
    <PlainText text={text} label="Recorded JSON" />
  </section>
}
