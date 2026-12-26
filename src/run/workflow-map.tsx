import { useMemo } from 'react'
import { WorkflowCanvas } from '../workflows/WorkflowGraph'
import { actionNodeId, type RecordedWorkflow, type WfNodeState, type WfNodeStatus } from '../workflows/model'
import { duration, workflowLabel, type Step } from './workflow-model'

function statusOf(step: Step): WfNodeStatus | undefined {
  if (step.unfinished && step.status !== 'failed') return
  switch (step.status) {
    case 'done': return 'succeeded'
    case 'failed': return 'failed'
    case 'running': return 'running'
    case 'not-started': return 'queued'
    case 'skipped': return 'skipped'
    // On the graph, "waiting" is a step that waits for a person. Any other wait is named under the title.
    case 'needs-you': return 'waiting'
    default: return undefined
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
  if (step.check?.pass !== undefined && !step.skipped) return step.check.pass ? 'Check passed' : 'Check failed'
}

export default function RunMap({ steps, selected, choose, now }: {
  steps: Step[]; selected: Step; choose: (id: string) => void; now: number
}) {
  const { ids, visits, topology, states } = useMemo(() => {
    const ids = new Map(steps.map((step, index) => [step.id, actionNodeId(index)]))
    const visits = new Map([...ids].map(([worker, node]) => [node, worker]))
    const graph: RecordedWorkflow = {
      steps: steps.map(step => {
        const check = step.check || step.worker.runtime === 'graph-check'
        const type = step.patch ? 'Code change' : step.suites.length || step.changes.length ? 'Verification' : check ? 'Check' : 'Agent'
        return {
          title: step.label, kind: check ? 'script.run' : 'agent.run',
          subtitle: statusOf(step) ? type : step.statusLabel,
        }
      }),
      edges: steps.flatMap(step => (step.delegatedBy ? [step.delegatedBy] : step.sources).map(id => ({
        from: ids.get(id)!, to: ids.get(step.id)!, whenLabel: step.delegatedBy ? 'Delegated' : undefined,
      }))),
    }
    const states: Record<string, WfNodeState> = {}
    for (const step of steps) {
      const status = statusOf(step)
      if (!status) continue
      const { worker } = step, model = worker.materialization?.model
      states[ids.get(step.id)!] = {
        status, durationMs: duration(worker.startedAt, worker.endedAt, step.active ? now : undefined),
        model: model?.status === 'known' ? model.id : undefined,
        error: step.check?.reason ?? worker.reason,
        outputPreview: outcome(step),
      }
    }
    return { topology: JSON.stringify(graph), ids, visits, states }
  }, [steps, now])
  // A clock tick can redraw durations without resetting the reader's pan or zoom.
  const source = useMemo(() => JSON.parse(topology) as RecordedWorkflow, [topology])
  return <WorkflowCanvas className="h-full w-full" source={source} wrap
    nodeState={states} selectedNodeId={ids.get(selected.id)}
    onNodeClick={id => { const visit = visits.get(id); if (visit) choose(visit) }} />
}
