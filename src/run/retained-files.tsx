import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, Maximize2, MoreHorizontal } from 'lucide-react'
import { FileBrowser, FileError, fileReaders, likeliest, type FileEntry, type FileEvent, type FileReader, type FileSource, type FileTrouble, type FolderFile } from '@tangle-network/ui/files'
import { Button, CopyButton, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@tangle-network/ui/primitives'
import { copyText } from '@tangle-network/ui/utils'
import { FULL_SCREEN, useFullScreen } from '../lib/full-screen'
import { refusal } from '../lib/refusal'
import { cn } from '../lib/utils'
import { DiffView } from '../workbench/diff-view'

export interface RetainedEntry { path: string; sha256: string; byteLength: number }
interface RetainedFile extends RetainedEntry {
  content: string
  before?: { content: string; sha256: string; byteLength: number; source: { kind: string; ref: string } }
}

const TROUBLE: Record<number, FileTrouble> = { 401: 'denied', 403: 'denied', 404: 'gone', 409: 'conflict', 410: 'gone', 429: 'busy', 503: 'busy' }
// A run is read as it was recorded: the source first, and a page or a tree when someone asks for it.
const plain = fileReaders.filter(reader => reader.label === 'Source')
const NO_FOLDERS: readonly FolderFile[] = []
const encoder = new TextEncoder()
const listed = (entries: readonly RetainedEntry[]): FileEntry[] => entries.map(({ path, sha256, byteLength }) => ({ path, size: byteLength, version: sha256 }))

/**
 * The files one agent left behind, in the shared browser. The inventory says what each file must be, and a file that is
 * anything else, or that the host stops serving, leaves the screen with its copy and its download.
 */
export function RetainedFiles({ url, fetcher = globalThis.fetch, live, entries, path, onOpen, scope, complete }: {
  url: string
  fetcher?: typeof globalThis.fetch
  live: boolean
  entries: readonly RetainedEntry[]
  /** The file the page's address names. Without one the browser starts at its list. */
  path?: string
  onOpen(path: string): void
  scope?: string
  complete?: boolean
}) {
  const [read, setRead] = useState<ReadonlyMap<string, RetainedFile>>(new Map())
  const [failure, setFailure] = useState<{ path: string; reason: string }>()
  const [open, setOpen] = useState(() => path ?? likeliest(entries))
  useEffect(() => { if (path) setOpen(path) }, [path])
  // Counts the times the browser starts over, which is how it forgets what it had read.
  const [start, restart] = useState(0)
  const now = useRef({ entries, read, open, failure })
  now.current = { entries, read, open, failure }
  const tell = useRef<(event: FileEvent) => void>(undefined)
  const fullScreen = useFullScreen()

  const files = useMemo<FileSource>(() => {
    const tags = new Map<string, string>()
    return {
      id: url,
      list: async () => listed(now.current.entries),
      watch(next) { tell.current = next; return () => { tell.current = undefined } },
      async read(path, { signal }) {
        const fail = (trouble: FileTrouble, reason: string) => {
          setFailure({ path, reason })
          if (now.current.read.has(path)) {
            setRead(all => { const rest = new Map(all); rest.delete(path); return rest })
            // The browser keeps the last words when a file cannot be read again. Here they go with the access to them.
            if (now.current.open === path) restart(count => count + 1)
          }
          return new FileError(trouble, reason)
        }
        const expected = now.current.entries.find(item => item.path === path)
        if (!expected) throw new FileError('gone')
        const known = now.current.read.get(path), tag = known && tags.get(path)
        const response = await fetcher(`${url}/file?path=${encodeURIComponent(path)}`, {
          credentials: 'same-origin', cache: 'no-store', signal, headers: tag ? { 'If-None-Match': tag } : {},
        }).catch((error: unknown) => { throw signal?.aborted ? error : new FileError('offline') })
        if (!response.ok && response.status !== 304) throw fail(TROUBLE[response.status] ?? 'unreadable', await refusal(response))
        const file = response.status === 304 ? known : (await response.json() as { file?: RetainedFile }).file
        signal?.throwIfAborted()
        if (!file || file.path !== path || file.sha256 !== expected.sha256 || file.byteLength !== expected.byteLength) {
          throw fail('unreadable', 'its content identity did not match the inventory')
        }
        const etag = response.headers.get('ETag')
        if (etag) tags.set(path, etag)
        if (file !== known) setRead(all => new Map(all).set(path, file))
        setFailure(current => current?.path === path ? undefined : current)
        const bytes = encoder.encode(file.content)
        return { bytes, size: bytes.length }
      },
    }
  }, [url, fetcher])

  // The host can stop serving the open file, so it is asked for again: with each new inventory, which every move of the
  // agent brings, and each half minute while the run is watched. The browser itself reads a changed file again.
  const check = useCallback(async () => {
    const { open, failure } = now.current
    if (!open) return
    // The browser waits for someone to press "Try again". Here a file that can be read again comes back by itself.
    await files.read(open, { from: 0, to: 0 }).then(() => { if (failure?.path === open) restart(count => count + 1) }, () => undefined)
  }, [files])
  const told = useRef(entries)
  useEffect(() => {
    const before = told.current
    if (before === entries) return
    told.current = entries
    const paths = new Set(entries.map(item => item.path))
    tell.current?.({ type: 'changed', entries: listed(entries), removed: before.filter(item => !paths.has(item.path)).map(item => item.path) })
    const { open, failure } = now.current
    const hash = (all: readonly RetainedEntry[]) => all.find(item => item.path === open)?.sha256
    if (failure?.path === open || hash(before) === hash(entries)) void check()
  }, [entries, check])
  useEffect(() => {
    if (!live || !open) return
    const timer = setInterval(check, 30_000)
    return () => clearInterval(timer)
  }, [check, live, open])

  const file = open === undefined ? undefined : read.get(open), name = file?.path.split('/').at(-1)
  const [href, setHref] = useState<string>()
  useEffect(() => {
    if (!file) return
    const next = URL.createObjectURL(new Blob([file.content], { type: 'application/octet-stream' }))
    setHref(next)
    return () => { URL.revokeObjectURL(next); setHref(undefined) }
  }, [file])
  const readers = useMemo<readonly FileReader[]>(() => {
    const before = file?.before
    if (!before) return plain
    return [...plain, {
      id: 'compare',
      label: `Diff vs ${before.source.kind === 'git-diff' ? 'Git' : before.source.ref}`,
      reads: item => item.path === file.path,
      Reader: () => <DiffView filename={file.path} baseline={before.content} current={file.content} />,
    }]
  }, [file])
  const entry = entries.find(item => item.path === open)

  return (
    <section aria-label="Retained files" data-file-scope={scope} data-file-complete={complete} data-file={entry?.path} data-file-hash={entry?.sha256}
      className={cn('flex min-h-0 flex-1 flex-col', fullScreen.expanded && [FULL_SCREEN, 'bg-card'])}>
      {failure && failure.path === open && (
        <p className="ws-status" role="alert">This retained file is unavailable: {failure.reason}</p>
      )}
      <FileBrowser
        key={start}
        className="h-auto flex-1"
        source={files}
        folders={NO_FOLDERS}
        readers={readers}
        path={path}
        remember={false}
        onOpen={next => { setOpen(next); if (next && next !== path) onOpen(next) }}
        actions={<>
          <span className="contents @max-[640px]/files:hidden">
            {file && <CopyButton text={file.content} aria-label="Copy file" title="Copy file" />}
            {file && href && (
              <Button asChild variant="ghost" size="icon-sm">
                <a href={href} download={name} aria-label="Download" title={`Download ${file.path}`}><Download aria-hidden /></a>
              </Button>
            )}
            {fullScreen.button}
          </span>
          {/* On a phone the bar is for the file's name. */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="More" className="hidden @max-[640px]/files:inline-flex"><MoreHorizontal aria-hidden /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {file && <DropdownMenuItem onSelect={() => void copyText(file.content)}><Copy aria-hidden />Copy file</DropdownMenuItem>}
              {file && href && <DropdownMenuItem asChild><a href={href} download={name}><Download aria-hidden />Download</a></DropdownMenuItem>}
              <DropdownMenuItem onSelect={fullScreen.toggle}><Maximize2 aria-hidden />{fullScreen.label}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>}
      />
      {file && (
        <details className="ws-status">
          <summary>Provenance</summary>
          <code className="break-all">{file.sha256}</code>
          {file.before && <p>Compared with {file.before.source.kind} <code className="break-all">{file.before.source.ref}</code>: <code className="break-all">{file.before.sha256}</code></p>}
        </details>
      )}
    </section>
  )
}
