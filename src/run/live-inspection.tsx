import { useRef, useState, type ReactNode } from 'react'
import { NO_CONVERSATION } from './agent-conversation'
import { delegatedRequest } from './record/prompt-text.js'
import { Clamped } from './clamped-text'
import { RecordedText } from './record/recorded-result.js'
import { RetainedFiles, type RetainedEntry } from './retained-files'
import { Button, CopyButton } from '@tangle-network/ui/primitives'
import { useDocument } from '../hooks/use-document'

type Inspection = {
  context?: { at: string; event: { text?: string; provenance?: string } }[]
  coverage: { status: 'complete' | 'partial' | 'missing'; source: string; reason?: string }
  files?: { scope: 'workspace' | 'none'; complete: boolean; reason?: string; entries: RetainedEntry[] }
}

/** The graph, conversation and files share one selected agent and one product-owned API. The inspection refetches
 * when the agent's own activity moves (`activity`, its lastActivityAt from the snapshot) with a slow fallback poll —
 * not a fixed 3 s tick for an agent that may think for minutes (#525). */
export function useLiveInspection(url: string | undefined, live: boolean, fetcher?: typeof globalThis.fetch, activity?: number,
  fileView?: { open: boolean; key?: string; choose(key?: string): void; related?: ReactNode }) {
  const gate = url ? `${url}${url.includes('?') ? '&' : '?'}activity=${activity ?? 'quiet'}` : null
  const inventory = useDocument<Inspection>(gate, live ? 30_000 : undefined, false, fetcher)
  // Each move of the agent asks again. What was listed stays until the answer comes, so an open file is not closed by it.
  const last = useRef<{ url?: string; fetcher?: typeof fetcher; data?: Inspection }>({})
  if (inventory.error) last.current = {}
  else if (inventory.data) last.current = { url, fetcher, data: inventory.data }
  const metadata = last.current.url === url && last.current.fetcher === fetcher ? last.current.data : undefined
  const [selection, select] = useState<{ url?: string; key: string }>()
  const files = metadata?.files?.entries ?? []
  const key = (file: { sha256: string }, index: number) => index + '.' + file.sha256
  const selected = fileView ? fileView.key : selection?.url === url ? selection?.key : undefined
  // An initial visit opens the first file. The list has an address of its own.
  const listing = selected === 'list'
  const entry = selected ? files.find((file, i) => key(file, i) === selected) : files[0]
  function open(id: string) {
    if (fileView) fileView.choose(id)
    else select({ url, key: id })
  }
  const showFiles = () => open('list')
  function choose(path: string) {
    const index = files.findIndex(file => file.path === path)
    if (index >= 0) open(key(files[index], index))
  }
  const partial = metadata?.coverage?.status === 'partial'
  const context = metadata?.context?.filter(row => row.event.text?.trim()) ?? []
  const limited = metadata?.files?.scope === 'workspace' && !metadata.files.complete ? metadata.files : undefined
  const reason = limited?.reason?.trim() || 'The workspace file list is incomplete.'
  const fileNotice = limited && (
    <div role="status" className="min-w-0 px-3 py-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">
      <Clamped lines={2} text={reason} />
    </div>
  )
  const unavailable = !entry && metadata?.files && ((selected && !listing) || (fileView && limited && !files.length))
  return {
    status: inventory.error ? <p className="px-3 py-2 text-sm text-muted-foreground" role="alert">Conversation inspection unavailable: {inventory.error}</p>
      : !unavailable && (!fileView || fileView.open) ? fileNotice : undefined,
    transcriptNote: metadata?.coverage?.status === 'missing' ? NO_CONVERSATION : undefined,
    context: partial || context.length > 0 ? <div className="space-y-3 py-2 text-sm">
      {partial && <p className="m-0 text-muted-foreground">Only part of this conversation was recorded.</p>}
      {context.map(({ at, event: { provenance, text = '' } }, index) => {
        const handoff = provenance === 'delegated-input' && delegatedRequest(text)
        return <section key={`${at}:${index}`}>
          <div className="flex items-center justify-between gap-2">
            <h4 className="mb-1 text-xs font-medium text-muted-foreground">{provenance === 'system-instructions' ? 'System instructions' : provenance === 'delegated-input' ? 'Task instructions' : 'Recorded context'}</h4>
            {handoff && <CopyButton text={text} label="Copy handoff" aria-label="Copy original handoff" />}
          </div>
          {handoff ? <RecordedText title="Original handoff" raw={text} /> : <p className="m-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</p>}
        </section>
      })}
    </div> : undefined,
    files: unavailable ? (
      <section className="wr-result wr-preview" aria-label="Workspace preview">
        <div>
          <h3>{limited ? 'Limited workspace preview' : 'File unavailable'}</h3>
          <div className="wr-preview-reason" role={limited ? 'status' : 'alert'}>
            <Clamped lines={2} text={limited ? reason : 'The selected file is no longer in this version of the workspace.'} />
          </div>
        </div>
        {files.length ? <Button type="button" variant="outline" onClick={showFiles}>View current files</Button> : fileView?.related}
      </section>
    ) : url && files.length ? (
      <RetainedFiles key={url} {...{ url, fetcher, live }} entries={files} path={entry?.path} onOpen={choose}
        scope={metadata?.files?.scope} complete={metadata?.files?.complete} />
    ) : undefined,
  }
}
