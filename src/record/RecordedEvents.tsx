import { useEffect, useMemo, useRef, useState } from 'react'
import type { RunRecord } from '@drewstone/agent-record/record'
import { span, utc, type RecordSummary } from '@drewstone/agent-record/story'
import { revealInScroller } from '../lib/reveal-in-scroller.js'

type Entry = RunRecord['events'][number]
export type TimedEvent = { event: Entry; at: number; end: number }

export function eventTimes(record: RunRecord): TimedEvent[] {
  return record.events.map(event => ({
    event, at: Date.parse(event.at), end: Date.parse(event.end ?? event.at),
  })).sort((a, b) => a.at - b.at)
}

function eventTitle(event: Entry) {
  if (event.label && event.label !== event.kind) return event.label
  if (event.kind === 'session') return 'Session'
  if (event.kind === 'steer') return 'Steering message'
  if (event.kind === 'user.prompt') return 'Prompt received'
  if (event.kind === 'node.settled') return 'Agent finished'
  if (event.kind.startsWith('tool.')) return 'Tool · ' + event.kind.split('__').pop()!.replace(/^tool\./, '').replaceAll('_', ' ')
  return event.kind.replaceAll(/[._]/g, ' ')
}

// Some published records only retain event identities and times. Never infer the
// contents of a message, the tool output or a run verdict from a completed span.
export function RecordedEvents({ entries, summary, eventId, colorOf, select }: {
  entries: TimedEvent[]
  summary: RecordSummary
  eventId?: string
  colorOf: (node: string) => string
  select: (event?: Entry) => void
}) {
  const byId = useMemo(() => new Map(summary.agents.map(item => [item.id, item.label])), [summary])
  const [count, setCount] = useState(40)
  const selected = useRef<HTMLButtonElement>(null)
  const current = entries.findIndex(item => item.event.id === eventId)
  const limit = Math.max(count, current + 1)
  useEffect(() => {
    if (selected.current) revealInScroller(selected.current, 'center', true)
  }, [eventId, current])
  return <section className="rv-section rv-episodes rv-events" aria-labelledby="rv-events-title">
    <div className="rv-section-head">
      <h4 id="rv-events-title">Event log</h4>
      <span>{entries.length.toLocaleString()} {entries.length === 1 ? 'event' : 'events'} · UTC</span>
    </div>
    {!entries.length ? <p className="rv-line">No events match this selection.</p> :
      <ol>{entries.slice(0, limit).map(({ event, at, end }) => {
        const expanded = event.id === eventId
        const duration = end > at ? span(end - at) : undefined
        return <li key={event.id}>
          <button type="button" ref={expanded ? selected : undefined} aria-expanded={expanded}
            onClick={() => select(expanded ? undefined : event)}>
            <time dateTime={event.at}>{utc(at, 'second')}</time>
            <span className="rv-event-owner" style={{ ['--rv-agent' as string]: colorOf(event.node) }}>{byId.get(event.node) ?? event.node}</span>
            <strong>{eventTitle(event)}</strong>
            <span className="rv-event-duration">{duration}</span>
            <span aria-hidden="true">{expanded ? '−' : '+'}</span>
          </button>
          {expanded && <dl>
            <dt>Recorded at</dt><dd>{event.at}</dd>
            {duration && <><dt>Ended at</dt><dd>{event.end}</dd></>}
            <dt>Event type</dt><dd>{event.kind}</dd>
            <dt>Event ID</dt><dd>{event.id}</dd>
          </dl>}
        </li>
      })}</ol>}
    {entries.length > limit && <button className="rv-text-button" type="button" onClick={() => setCount(limit + 40)}>
      Show {Math.min(40, entries.length - limit)} more events
    </button>}
  </section>
}
