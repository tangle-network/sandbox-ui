import { useState } from 'react'
import { CopyButton } from '@tangle-network/ui/primitives'
import { humanizeIdentifier } from '../../workflows/naming.js'
import type { AgentTranscriptEntry, RecordedJson } from '../agent-stream.js'

/** Suppress only a complete, identical final block from the adjacent assistant turn. */
export function precedingProse(previous: AgentTranscriptEntry, entry: AgentTranscriptEntry) {
  if (entry.kind !== 'message' || !entry.result || previous.kind !== 'message' || previous.role !== 'assistant' || previous.sealed ||
      previous.scope !== entry.scope || previous.attempt !== entry.attempt) return
  const body = previous.content.trimEnd()
  if (body === entry.result.raw || body === entry.content) return ''
  if (body.endsWith('\n' + entry.content)) return body.slice(0, -entry.content.length).trimEnd()
}

const countLabel = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'}`

export function previewValue(value: unknown) {
  if (Array.isArray(value)) return countLabel(value.length, 'item')
  if (value && typeof value === 'object') return countLabel(Object.keys(value).length, 'field')
  if (typeof value === 'number' && (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)) return 'See original'
  const text = String(value)
  if (/^(?:sha256:)?[\da-f]{32,}$/i.test(text)) return <code title={text} className="text-xs">{text.slice(0, 10)}…{text.slice(-6)}</code>
  return text.length > 92 ? text.slice(0, 91) + '…' : text || '""'
}

/** A reply can survive an interruption even when the workflow received no result. */
export function structuredReply(raw: string) {
  const text = raw.trim()
  if (!((text.startsWith('{') && text.endsWith('}')) || (text.startsWith('[') && text.endsWith(']')))) return
  if (text.length > 65536) return <RecordedText title="Original reply" raw={raw} />
  let value: unknown
  try { value = JSON.parse(text) } catch { return }
  if (!value || typeof value !== 'object') return
  const list = Array.isArray(value)
  const summary = 'summary' in value && typeof value.summary === 'string' ? value.summary.trim() : undefined
  const keys = Object.keys(value)
  const fields = keys.filter(k => k !== 'summary' || !summary).slice(0, 4).map(k => ({
    name: list ? `Item ${Number(k) + 1}` : humanizeIdentifier(k) || k,
    value: (value as Record<string, unknown>)[k],
  }))
  return <RecordedResult result={{ raw, summary, list, count: keys.length }} reply={fields} />
}

export function RecordedResult({ result, reply }: { result: RecordedJson; reply?: { name: string; value: unknown }[] }) {
  const [expanded, setExpanded] = useState(false)
  const { raw, summary, list, count } = result
  const unit = list ? 'item' : 'field'
  const long = summary && summary.length > 280
  const preview = long && !expanded
  return <section aria-label={reply ? 'Agent reply' : 'Recorded result'} className="min-w-0 text-sm [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border pt-2">
      <h4 className="m-0 font-medium text-foreground">{reply ? 'Agent reply' : 'Result'} <span className="ml-1 font-normal text-muted-foreground">{countLabel(count, unit)}</span></h4>
      <CopyButton text={raw} label="Copy JSON" aria-label={reply ? 'Copy reply JSON' : 'Copy result JSON'} />
    </div>
    {summary && <p className={`my-2 max-h-[36dvh] overscroll-contain whitespace-pre-wrap leading-relaxed text-foreground ${preview ? 'line-clamp-6' : 'overflow-auto'}`}>
      {preview ? summary.slice(0, 280).trimEnd() + '…' : summary}
    </p>}
    {long && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
      className="link-button mr-4 min-h-9 text-sm">{expanded ? 'Shorter' : 'Full summary'}</button>}
    {reply && reply.length > 0 && <dl className="m-0 mt-2 grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-3 gap-y-1.5 rounded-lg bg-muted px-3 py-2.5 text-sm">
      {reply.map(({ name, value }, index) => <div key={index} className="contents">
        <dt className="line-clamp-2 text-muted-foreground">{name}</dt>
        <dd className="m-0 line-clamp-2 tabular-nums text-foreground">{previewValue(value)}</dd>
      </div>)}
    </dl>}
    <RecordedText title={reply ? 'Original reply' : 'Result JSON'} raw={raw} />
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
