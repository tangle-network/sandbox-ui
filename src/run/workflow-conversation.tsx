import { useLayoutEffect, useMemo, useRef } from 'react'
import { ExpandedToolDetail } from '@tangle-network/ui/run'
import { formatSpanDuration, formatUtcTime } from '@tangle-network/ui/utils'
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { AgentConversationView, NewOutputPill, NOT_LOADED, RecordingStatus, useAgentConversation } from './agent-conversation'
import { replyLabel, type AgentTranscriptEntry } from './agent-stream'
import type { LiveRunTransport } from './live'
import { RecordedText } from './record/recorded-result'
import { ReplyActions, ReplyDetail, timelineItems, toolTitle } from './record/timeline-items'
import { useFollowTail } from './use-follow-tail'

type Call = Extract<AgentTranscriptEntry, { kind: 'tool' }>
type Props = {
  url: string
  transport?: LiveRunTransport
  silent?: string
  /** The agent has stopped, so a stream that does not answer is not coming back. */
  settled?: boolean
  call?: string
  onCall?: (position?: string) => void
  onData?: () => void
}

// Sequence and time identify a call in this worker without putting arguments or provider IDs into a link.
function position(entry: Call) {
  return Number.isSafeInteger(entry.seq) && Number.isFinite(new Date(entry.at).getTime()) ? `${entry.seq}.${entry.at}` : undefined
}

export function Conversation({ url, transport, silent, settled, call, onCall, onData }: Props) {
  const conversation = useAgentConversation(url + '/stream', transport?.openEventSource, { silent, settled })
  const calls = useMemo(() => conversation.shown.filter((entry): entry is Call => entry.kind === 'tool' && !!position(entry)), [conversation.shown])
  const indices = useMemo(() => new Map(calls.map((entry, index) => [entry.id, index])), [calls])
  const selected = call ? calls.findIndex(entry => position(entry) === call) : -1
  const entry = calls[selected]
  const item = entry && timelineItems([entry], conversation.live)[0]
  const scroller = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const opened = useRef(false)
  const returnTo = useRef<HTMLButtonElement | null>(null)
  const { following, unseen, jump } = useFollowTail(scroller, { identity: url, content: conversation.items, target: call })
  useLayoutEffect(() => {
    if (call && !opened.current) {
      // Inspecting a call pauses scrolling without announcing new conversation content.
      following.current = false
      back.current?.focus({ preventScroll: true })
    }
    if (!call && opened.current) {
      const source = returnTo.current
      if (source?.isConnected) source.focus({ preventScroll: true })
      else scroller.current?.focus({ preventScroll: true })
      returnTo.current = null
    }
    opened.current = !!call
  }, [call, following])

  const only = conversation.shown.length === 1 ? conversation.shown[0] : undefined
  const missing = conversation.ended && only?.kind === 'notice' && !only.isError && only.provenance === 'capture-unavailable'
  const inspect = onCall && ((id: string, name: string) => {
    const index = indices.get(id)
    if (index === undefined) return null
    const target = calls[index]!
    const failure = target.call.status !== 'error' ? undefined :
      target.command?.exitCode ? 'Exit ' + target.command.exitCode : 'Failed'
    return <button type="button" className="wr-open-call" title="Inspect tool call"
      aria-label={'Inspect call ' + (index + 1) + ' · ' + name + (failure ? ' · ' + failure : '')}
      onClick={e => { e.stopPropagation(); returnTo.current = e.currentTarget; onCall(position(target)) }}>
      {failure && <span>{failure}</span>}<ArrowUpRight aria-hidden="true" />
    </button>
  })
  return <div className="wr-chat">
    <div role="log" aria-label="Conversation" ref={scroller} tabIndex={-1} hidden={!!call}>
      {missing ? <p className="wr-chat-empty">No messages are available in this conversation.
        {onData && <button type="button" onClick={onData}>View step data</button>}
      </p> : <ReplyActions.Provider value={inspect}>
        <AgentConversationView conversation={conversation} renderToolActions={inspect && (part => inspect(part.id, toolTitle(part)))} />
      </ReplyActions.Provider>}
    </div>
    {!call && !missing && <RecordingStatus conversation={conversation} />}
    {!call && <NewOutputPill unseen={unseen} onJump={() => jump()} />}
    {call && onCall && <div className="wr-call" role="region" aria-label="Tool call"
      onKeyDown={event => { if (event.key === 'Escape' && !event.defaultPrevented) { event.stopPropagation(); onCall() } }}>
      <div className="wr-call-bar">
        <button type="button" ref={back} onClick={() => onCall()}><ArrowLeft />Conversation</button>
        {entry && <>
          <button type="button" aria-label="Previous tool call" disabled={!selected} onClick={() => onCall(position(calls[selected - 1]!))}><ChevronLeft /></button>
          <span aria-live="polite">{selected + 1} of {calls.length}</span>
          <button type="button" aria-label="Next tool call" disabled={selected + 1 === calls.length} onClick={() => onCall(position(calls[selected + 1]!))}><ChevronRight /></button>
        </>}
      </div>
      {entry?.responseStatus ? <div className="wr-call-body" key={call}>
        <header>
          <h3>{replyLabel(entry.responseStatus)}</h3>
          <time dateTime={new Date(entry.at).toISOString()}>{formatUtcTime(new Date(entry.at))}</time>
        </header>
        <ReplyDetail entry={entry} />
      </div> : entry && item?.kind === 'tool' && item.part ? <div className="wr-call-body" key={call}>
        <header>
          <h3 title={entry.name}>{item.call.label}</h3>
          <time dateTime={new Date(entry.at).toISOString()}>{formatUtcTime(new Date(entry.at))}</time>
          {entry.call.duration !== undefined && <span>{formatSpanDuration(entry.call.duration)}</span>}
        </header>
        {entry.call.status === 'running' && <p role="status">{conversation.ended ? 'Result not captured' : 'Waiting for the result…'}</p>}
        {entry.command?.recorded
          ? <p>Exit {entry.command.exitCode} from the saved session. No tool reply was recorded.</p>
          : entry.call.status === 'success' && entry.call.output === undefined && <p>Completed. No output was recorded.</p>}
        <ExpandedToolDetail part={item.part} />
        {entry.name && item.call.label !== entry.name &&
          <RecordedText title="Original tool name" raw={entry.name} />}
        {entry.call.output &&
          <RecordedText title="Original result" raw={entry.call.output} />}
      </div> : conversation.ended
        ? <p role="alert">This call is missing from the recorded conversation.</p>
        : <p role="status">{!conversation.stream.error ? 'Loading the recorded call…' : settled ? NOT_LOADED : 'Reconnecting…'}</p>}
    </div>}
  </div>
}
