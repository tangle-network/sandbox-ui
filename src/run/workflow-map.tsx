import { useMemo } from 'react'
import { formatSpanDuration } from '@tangle-network/ui/utils'
import { WorkflowCanvas } from '../workflows/WorkflowGraph'
import { actionNodeId, type RecordedWorkflow, type WfNodeState, type WfNodeStatus } from '../workflows/model'
import { duration, workflowLabel, type Step } from './workflow-model'

function statusOf(step: Step): WfNodeStatus | undefined {
  switch (step.status) {
    case 'done': return 'succeeded'
    case 'failed': return 'failed'
    case 'running': return 'running'
    case 'waiting':
    case 'needs-you': return 'waiting'
    default: return step.worker.status === 'queued' ? 'queued' : undefined
  }
}

function outcome(step: Step) {
  if (step.worker.reason || step.check?.reason) return step.worker.reason || step.check?.reason
  if (step.patch) return step.patch.name + '  +' + step.patch.added + ' −' + step.patch.removed
  if (step.suites.length) {
    const tests = step.suites[0]
    return step.suites.every(row => row.inventory === tests.inventory && row.count === tests.count)
      ? tests.count.toLocaleString() + ' tests in each run'
      : step.suites.length + ' test suites'
  }
  if (step.files.length) return step.files.length === 1 ? step.files[0].path : step.files.length + ' retained files'
  if (step.check?.pass !== undefined) return step.check.pass ? 'Check passed' : 'Check failed'
}

export default function RunMap({ steps, selected, choose, now }: {
  steps: Step[]; selected: Step; choose: (id: string) => void; now: number
}) {
  const { source, ids, visits, states } = useMemo(() => {
    const ids = new Map(steps.map((step, index) => [step.id, actionNodeId(index)]))
    const visits = new Map([...ids].map(([worker, node]) => [node, worker]))
    const source: RecordedWorkflow = {
      steps: steps.map(step => ({
        title: step.label, kind: step.check || step.worker.runtime === 'graph-check' ? 'script.run' : 'agent.run',
        subtitle: workflowLabel(step.worker.status), description: outcome(step),
      })),
      edges: steps.flatMap(step => (step.delegatedBy ? [step.delegatedBy] : step.sources).map(id => ({
        from: ids.get(id)!, to: ids.get(step.id)!, whenLabel: step.delegatedBy ? 'Delegated' : undefined,
      }))),
    }
    const states: Record<string, WfNodeState> = {}
    for (const step of steps) {
      const status = statusOf(step)
      if (!status) continue
      const { worker } = step, model = worker.materialization?.model
      const durationMs = duration(worker.startedAt, worker.endedAt, step.active ? now : undefined)
      states[ids.get(step.id)!] = {
        status, durationMs, model: model?.status === 'known' ? model.id : undefined,
        error: step.check?.reason ?? worker.reason,
        outputPreview: outcome(step) || (durationMs !== undefined ? formatSpanDuration(durationMs) : undefined),
      }
    }
    // A stopped or unknown attempt must never acquire a fabricated queued state.
    return { source, ids, visits, states: Object.keys(states).length === steps.length ? states : undefined }
  }, [steps, now])
  return <WorkflowCanvas className="h-full w-full" source={source} wrap
    nodeState={states} selectedNodeId={ids.get(selected.id)}
    onNodeClick={id => { const visit = visits.get(id); if (visit) choose(visit) }} />
}
