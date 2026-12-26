import { isOpen, runStatus, statusMeta } from '@tangle-network/ui/run/status-meta'
import { parsePatch } from 'diff'
import type { Snapshot } from './wire'

export type Supervisor = Snapshot['supervisors'][number]
export type Worker = Supervisor['workers'][number]
export type CheckFile = {
  path: string
  artifactId?: string
  artifact?: { byteLength?: number; sha256?: string }
}
export type Check = {
  nodeId: string
  status: string
  pass?: boolean
  reason?: string
  exitCode?: number | null
  json?: unknown
  tail?: string
  truncated?: boolean
  outputs?: { status?: string; files?: CheckFile[]; missing?: unknown[] }
}
export type Route = { id: string; from: string; to: string; sources: string[] }
export type RunEvidence = { checks?: Check[]; routes?: Route[] }
export type WorkflowSnapshot = Omit<Snapshot, 'supervisors'> & { supervisors: (Supervisor & RunEvidence)[] }

type Fields = Record<string, unknown>
export function fields(value: unknown): Fields | undefined {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) return value as Fields
}

export function workflowLabel(label: string) {
  const words = label.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim()
  if (!words) return label
  if (/\s/.test(label)) return label
  return words.split(' ').map((word, index) => /^[A-Z]{2}/.test(word) ? word
    : index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word.toLowerCase()).join(' ')
}

export function changes(value?: Fields) {
  const before = fields(value?.before), after = fields(value?.after)
  if (!before || !after) return []
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  return [...keys].filter(key => [before[key], after[key]].every(item => item == null || ['boolean', 'number', 'string'].includes(typeof item)))
    .map(key => ({ key, before: Object.hasOwn(before, key) ? before[key] : undefined, after: Object.hasOwn(after, key) ? after[key] : undefined }))
}

export function suites(value?: Fields) {
  return Object.entries(value ?? {}).flatMap(([key, item]) => {
    const row = fields(item)
    if (!row || typeof row.pass !== 'boolean' || typeof row.count !== 'number' || !Number.isSafeInteger(row.count) || row.count < 0 || typeof row.inventory !== 'string' || !row.inventory) return []
    return [{ key, pass: row.pass, count: row.count, inventory: row.inventory }]
  })
}

export function patchSummary(value?: Fields) {
  if (typeof value?.patch !== 'string') return
  try {
    const patch = value.patch
    const files = parsePatch(patch)
    const names = files.map(f => (f.newFileName === '/dev/null' ? f.oldFileName : f.newFileName)?.replace(/^[ab]\//, ''))
    if (!files.length || !names.every(Boolean) || files.some(f => !f.hunks.length)) return
    let added = 0, removed = 0
    for (const file of files) for (const hunk of file.hunks) for (const line of hunk.lines) {
      if (line.startsWith('+')) added++
      if (line.startsWith('-')) removed++
    }
    return { patch, name: names.length === 1 ? names[0]! : names.length + ' files', count: names.length, added, removed }
  } catch { return }
}

export function duration(start?: string, end?: string, liveAt?: number) {
  const elapsed = (end ? Date.parse(end) : liveAt ?? NaN) - Date.parse(start ?? '')
  return Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : undefined
}

export function stepStatus(worker: Worker, check?: Check) {
  if (check?.pass === false || (typeof check?.exitCode === 'number' && check.exitCode !== 0)) return 'failed'
  // "Waiting" is for work held up by a time or an event; a step still to come holds nothing up.
  return worker.status === 'queued' || worker.status === 'pending' ? 'not-started' : runStatus(worker.status)
}

/** An edge is a recorded delivery between two attempts. Who started them is independent of that path. */
export function workflowSteps(run: Supervisor & RunEvidence) {
  const workers = new Map(run.workers.map(w => [w.id, w]))
  const checks = new Map(run.checks?.map(check => [check.nodeId, check]))
  const routes = new Map(run.routes?.map(route => [route.id, route]))
  const ids = [...new Set([...routes.keys(), ...workers.keys()])].filter(id => workers.has(id))
  const names = ids.map(id => workflowLabel(workers.get(id)?.label || routes.get(id)?.to || id))
  const totals = new Map<string, number>(), seen = new Map<string, number>()
  for (const name of names) totals.set(name, (totals.get(name) ?? 0) + 1)
  return ids.flatMap((id, index) => {
    const name = names[index], visit = (seen.get(name) ?? 0) + 1
    seen.set(name, visit)
    const label = totals.get(name)! > 1 ? name + ' · ' + visit : name
    const worker = workers.get(id)
    if (!worker) return []
    const check = checks.get(id), route = routes.get(id)
    const status = stepStatus(worker, check)
    // A workflow can expire before its last worker records a final event.
    const open = status !== 'not-started' && isOpen(worker.status)
    const unfinished = open && !!run.completedAt && !isOpen(run.status)
    const value = fields(check?.json)
    // A successful script can hand its work to another step without running the check.
    const skipped = status === 'done' && value?.ran === false
    const sources = (route?.sources ?? []).filter(source => workers.has(source) && source !== id)
    return [{
      id, worker, check, sources, label,
      status: skipped ? 'skipped' as const : unfinished && status !== 'failed' ? 'unknown' as const : status,
      statusLabel: unfinished && status !== 'failed' ? 'No final result' : statusMeta(skipped ? 'skipped' : status).label,
      active: open && !unfinished, unfinished, skipped,
      files: check?.outputs?.files ?? [], value, patch: patchSummary(value), suites: suites(value), changes: changes(value),
      delegatedBy: !route && worker.parent && workers.has(worker.parent) && worker.parent !== id ? worker.parent : undefined,
    }]
  })
}
export type Step = ReturnType<typeof workflowSteps>[number]
