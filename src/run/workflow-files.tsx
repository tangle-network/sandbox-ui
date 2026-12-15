import { useEffect, useState } from 'react'
import { ArrowLeft, ChevronRight, Download, FileCode2, FileText, MessageSquare } from 'lucide-react'
import { Button } from '@tangle-network/ui/primitives'
import { formatBytes } from '@tangle-network/ui/utils'
import { PlainText } from './workflow-result'
import type { CheckFile, Step } from './workflow-model'

interface Reader {
  api: string
  fetcher?: typeof globalThis.fetch
}

const title = (file: CheckFile) => file.path.split('/').at(-1) || file.path
const size = (file: CheckFile) => typeof file.artifact?.byteLength === 'number' ? formatBytes(file.artifact.byteLength) : undefined

/** Use the host's account-scoped reader, and keep only the selected file's object URL alive. */
function Preview({ file, api, fetcher = globalThis.fetch, back }: Reader & { file: CheckFile; back: () => void }) {
  const [result, setResult] = useState<{ href: string; text?: string }>()
  const [error, setError] = useState(false)
  useEffect(() => {
    const request = new AbortController()
    let href: string | undefined
    async function open() {
      const response = await fetcher(api + '/artifacts/' + encodeURIComponent(file.artifactId!), { signal: request.signal })
      if (!response.ok) throw new Error()
      const bytes = await response.arrayBuffer()
      const meta = file.artifact
      if (meta?.byteLength !== undefined && meta.byteLength !== bytes.byteLength) throw new Error()
      if (meta?.sha256) {
        if (!globalThis.crypto?.subtle) throw new Error()
        const hash = await crypto.subtle.digest('SHA-256', bytes)
        const digest = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
        if (digest !== meta.sha256.replace(/^sha256:/, '')) throw new Error()
      }
      if (request.signal.aborted) return
      let text: string | undefined
      if (bytes.byteLength <= 1024 * 1024 && !new Uint8Array(bytes).includes(0)) {
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { /* binary */ }
        if (text && file.path.endsWith('.json')) {
          try { text = JSON.stringify(JSON.parse(text), null, 2) } catch { /* keep the recorded text */ }
        }
      }
      href = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
      setResult({ href, text })
    }
    void open().catch(() => { if (!request.signal.aborted) setError(true) })
    return () => { request.abort(); if (href) URL.revokeObjectURL(href) }
  }, [api, fetcher, file.artifactId, file.artifact?.byteLength, file.artifact?.sha256, file.path])
  return <section className="wr-result wr-document">
    <div className="wr-title wr-document-actions">
      <button type="button" onClick={back}><ArrowLeft />All files</button>
      {result && <a download={title(file)} href={result.href}><Download />Download {size(file)}</a>}
    </div>
    <h3 className="wr-filename">{file.path}</h3>
    {error ? <p role="alert">Couldn’t read and verify this file. Return to the file list to try again.</p>
      : !result ? <p role="status">Opening file…</p>
        : result.text === undefined ? <p>Download this file to view its contents.</p>
          : <PlainText text={result.text} label={file.path} />}
  </section>
}

type FileList = Reader & { step: Step; selected?: string; select: (id?: string) => void }

// Distinguish two names for identical retained bytes without putting either path in a link.
const fileKey = (file: CheckFile, index: number) => index + '.' + file.artifactId
export function StepFiles({ step, selected, select, ...reader }: FileList) {
  const file = step.files.find((f, index) => f.artifactId && fileKey(f, index) === selected)
  const missing = step.check?.outputs?.missing
  if (file) return <Preview {...reader} key={file.artifactId + ':' + file.artifact?.sha256} file={file} back={() => select(undefined)} />
  return <section className="wr-result">
    {selected && <p role="alert">This file is no longer in this step. Choose a file below.</p>}
    {step.check?.outputs?.status === 'incomplete' && !missing?.length && <p role="alert">Some declared files could not be retained.</p>}
    {!!missing?.length && <p role="alert">{missing.length} required {missing.length === 1 ? 'file was' : 'files were'} not retained.</p>}
    <FileChoices step={step} select={select} />
  </section>
}

export function ConnectedFiles({ source, steps, open, conversation }: {
  source: Step; steps: Step[]; open(step: string, file: string): void; conversation(): void
}) {
  const outputs = steps.filter(step => step.sources.includes(source.id) && step.files.some(file => file.artifactId))
  return <>
    <Button type="button" variant="outline" onClick={conversation}><MessageSquare aria-hidden />Open conversation</Button>
    {outputs.map(step => <section key={step.id} aria-label={'Files saved by ' + step.label}>
      <div className="wr-title"><h3>Files saved by {step.label}</h3></div>
      <FileChoices step={step} select={key => open(step.id, key)} />
    </section>)}
  </>
}

export function FileChoices({ step, select, limit }: { step: Step; select(file: string): void; limit?: number }) {
  return <ul className="wr-files">{step.files.slice(0, limit).map((item, index) => {
    const name = title(item)
    const directory = item.path.slice(0, -name.length).replace(/\/$/, '')
    const Icon = /\.(json|patch|diff|js|ts|py)$/.test(name) ? FileCode2 : FileText
    return <li key={item.path}>
      <button type="button" disabled={!item.artifactId} onClick={() => select(fileKey(item, index))}>
        <Icon /><span>{name}{directory && <small>{directory}</small>}</span>
        <small>{size(item)}</small>{item.artifactId ? <ChevronRight /> : <small>Metadata only</small>}
      </button>
    </li>
  })}</ul>
}
