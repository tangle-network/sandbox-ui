import { useEffect, useState, type ReactNode } from 'react'
import { NO_CONVERSATION } from './agent-conversation'
import { delegatedRequest } from './record/prompt-text.js'
import { Clamped } from './clamped-text'
import { RecordedText } from './record/recorded-result.js'
import { Button, CopyButton } from '@tangle-network/ui/primitives'
import { Download } from 'lucide-react'
import { WorkspaceFilesPane } from '../workspace/workspace-files-pane'
import { CodeView } from '../workbench/code-view'
import { DiffView } from '../workbench/diff-view'
import { useDocument } from '../hooks/use-document'

type Inspection = {
  context?: { at: string; event: { text?: string; provenance?: string } }[]
  coverage: { status: 'complete' | 'partial' | 'missing'; source: string; reason?: string }
  files?: { scope: 'workspace' | 'none'; complete: boolean; reason?: string; entries: { path: string; sha256: string; byteLength: number }[] }
  file?: { path: string; content: string; sha256: string; byteLength: number; before?: { content: string; sha256: string; byteLength: number; source: { kind: string; ref: string } } }
}

/** The graph, conversation and files share one selected agent and one product-owned API. The inspection refetches
 * when the agent's own activity moves (`activity`, its lastActivityAt from the snapshot) with a slow fallback poll —
 * not a fixed 3 s tick for an agent that may think for minutes (#525). */
export function useLiveInspection(url: string | undefined, live: boolean, fetcher?: typeof globalThis.fetch, activity?: number,
  fileView?: { open: boolean; key?: string; choose(key?: string): void; related?: ReactNode }) {
  const gate = url ? `${url}${url.includes('?') ? '&' : '?'}activity=${activity ?? 'quiet'}` : null
  const inventory = useDocument<Inspection>(gate, live ? 30_000 : undefined, false, fetcher)
  const [selection, select] = useState<{ url?: string; key: string }>()
  const [download, setDownload] = useState<{ key: string; href: string }>()
  const files = inventory.error ? [] : inventory.data?.files?.entries ?? []
  const key = (file: { sha256: string }, index: number) => index + '.' + file.sha256
  const selected = fileView ? fileView.key : selection?.url === url ? selection?.key : undefined
  // An initial visit opens the first file. Returning to the list must keep the preview closed.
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
  const fileUrl = entry && url && (fileView?.open ?? true) ? `${url}/file?path=${encodeURIComponent(entry.path)}` : null
  const content = useDocument<Inspection>(fileUrl ? `${fileUrl}&activity=${activity ?? 'quiet'}` : null, live ? 30_000 : undefined, false, fetcher)
  const file = content.data?.file
  const valid = !inventory.error && !content.error && file && entry && file.path === entry.path && file.sha256 === entry.sha256 && file.byteLength === entry.byteLength
  const fileKey = valid ? `${entry.path}:${entry.sha256}` : undefined
  useEffect(() => {
    if (!fileKey || !file) return
    const href = URL.createObjectURL(new Blob([file.content], { type: 'application/octet-stream' }))
    setDownload({ key: fileKey, href })
    return () => URL.revokeObjectURL(href)
  }, [fileKey, file?.content])
  const metadata = inventory.error ? undefined : inventory.data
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
    ) : files.length ? (
      <section aria-label="Retained files" className="flex min-h-0 flex-1 flex-col" data-file-scope={inventory.data?.files?.scope} data-file-complete={inventory.data?.files?.complete} data-file={entry?.path} data-file-hash={entry?.sha256}>
        <WorkspaceFilesPane
          className="min-h-0 flex-1"
          paths={files.map(item => item.path)}
          selectedPath={entry?.path}
          onSelect={choose}
          onBack={files.length > 1 ? showFiles : undefined}
          preview={valid ? {
            path: entry.path,
            content: <CodeView path={entry.path} filename={entry.path.split('/').at(-1) ?? entry.path} content={file.content} showTree={false} defaultWrap />,
            actions: download && download.key === fileKey && (
              <Button asChild variant="ghost" size="icon-sm">
                <a href={download.href} download={entry.path.split('/').at(-1)} aria-label="Download" title={`Download ${entry.path}`}>
                  <Download aria-hidden />
                </a>
              </Button>
            ),
            compare: file.before && {
              label: file.before.source.kind === 'git-diff' ? 'Git' : file.before.source.ref,
              content: <DiffView filename={entry.path} baseline={file.before.content} current={file.content} />,
            },
          } : entry ? {
            path: entry.path,
            content: <p className="ws-status" role={content.loading ? 'status' : 'alert'}>{content.loading ? `Reading ${entry.path}…` : `This retained file is unavailable: ${content.error ?? 'its content identity did not match the inventory'}`}</p>,
          } : undefined}
        />
        {valid && (
          <details className="ws-status">
            <summary>Provenance</summary>
            <code className="break-all">{entry.sha256}</code>
            {file.before && <p>Compared with {file.before.source.kind} <code className="break-all">{file.before.source.ref}</code>: <code className="break-all">{file.before.sha256}</code></p>}
          </details>
        )}
      </section>
    ) : undefined,
  }
}
