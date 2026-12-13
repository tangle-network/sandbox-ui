import { useState } from 'react'
import { CopyButton } from '@tangle-network/ui/primitives'
import type { AgentTranscriptEntry, RecordedJson } from '../agent-stream.js'

/** Suppress only a complete, identical final block from the adjacent assistant turn. */
export function precedingProse(previous: AgentTranscriptEntry, entry: AgentTranscriptEntry) {
  if (entry.kind !== 'message' || !entry.result || previous.kind !== 'message' || previous.role !== 'assistant' || previous.sealed ||
      previous.scope !== entry.scope || previous.attempt !== entry.attempt) return
  const body = previous.content.trimEnd()
  if (body === entry.result.raw || body === entry.content) return ''
  if (body.endsWith('\n' + entry.content)) return body.slice(0, -entry.content.length).trimEnd()
}

export function RecordedResult({ result }: { result: RecordedJson }) {
  const [expanded, setExpanded] = useState(false)
  const { raw, summary, list, count } = result
  const unit = list ? 'item' : 'field'
  const long = summary && summary.length > 280
  const preview = long && !expanded
  return <section aria-label="Recorded result" className="min-w-0 text-sm [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border pt-2">
      <h4 className="m-0 font-medium text-foreground">Result <span className="ml-1 font-normal text-muted-foreground">{count} {unit}{count === 1 ? '' : 's'}</span></h4>
      <CopyButton text={raw} label="Copy JSON" aria-label="Copy result JSON" />
    </div>
    {summary && <p className={`my-2 max-h-[36dvh] overscroll-contain whitespace-pre-wrap leading-relaxed text-foreground ${preview ? 'line-clamp-6' : 'overflow-auto'}`}>
      {preview ? summary.slice(0, 280).trimEnd() + '…' : summary}
    </p>}
    {long && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
      className="link-button mr-4 min-h-9 text-sm">{expanded ? 'Shorter' : 'Full summary'}</button>}
    <RecordedText title="Result JSON" raw={raw} />
  </section>
}

export function RecordedText({ title, raw }: { title: string; raw: string }) {
  return <details className="mt-1 min-w-0">
    <summary className="cursor-pointer py-2 text-muted-foreground hover:text-foreground">{title}</summary>
    <pre tabIndex={0} aria-label={title}
      className="m-0 max-h-[min(22rem,40dvh)] overflow-auto overscroll-contain whitespace-pre-wrap rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed text-foreground [overflow-wrap:anywhere]">
      {raw}
    </pre>
  </details>
}
