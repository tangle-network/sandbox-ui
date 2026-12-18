"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { ArrowDown, ArrowUp, Search, WrapText, X } from "lucide-react"
import { Button, CopyButton, Input } from "@tangle-network/ui/primitives"
import { focusRing } from "@tangle-network/ui/utils"
import { RichFileTree, type RichFileTreeGitEntry } from "../files"
import { cn } from "../lib/utils"
import { CodeSurface } from "./syntax"
import { FileBreadcrumb } from "./file-breadcrumb"

/** The selection and wrapping of one document, shared across presentations. */
export interface CodeViewState {
  line?: number
  wrap: boolean
}

export interface CodeViewProps {
  path: string
  filename: string
  content: string
  language?: string
  /** Flat list of paths for the rail; defaults to `[path]`. */
  paths?: ReadonlyArray<string>
  gitStatus?: ReadonlyArray<RichFileTreeGitEntry>
  onFileSelect?: (path: string) => void
  /** Show the file-tree rail. Off for single-file embeds where the host owns navigation. */
  showTree?: boolean
  /** Supply file context in place of the breadcrumb when the host already shows the name. */
  toolbarStart?: React.ReactNode
  /** Mount the editor controls in an existing file header. null waits for the header ref. */
  toolsHost?: HTMLElement | null
  /** Describe what is copied when the host displays an excerpt or an extracted block. */
  copyLabel?: string
  /** Keep the same line and wrap mode when a file moves between panes. Reset the state when changing files. */
  view?: { state: CodeViewState; onChange: (state: CodeViewState) => void }
  /** Start with long lines wrapped when this view manages its own state. */
  defaultWrap?: boolean
  /** Defaults to the host's Brand theme. */
  themeType?: "light" | "dark"
  className?: string
}

/**
 * Code surface: a fixed-width `RichFileTree` rail (with git-status
 * decorations) beside a breadcrumb-topped, syntax-highlighted read-only file
 * view. The rail owns navigation; selecting a path fans out to `onFileSelect`
 * so the host can swap the active artifact.
 */
export function CodeView({
  path,
  filename,
  content,
  language,
  paths,
  gitStatus,
  onFileSelect,
  showTree = true,
  toolbarStart,
  toolsHost,
  copyLabel = "Copy file",
  view,
  defaultWrap = false,
  themeType,
  className,
}: CodeViewProps) {
  const [narrowPane, setNarrowPane] = React.useState<"code" | "files">("code")
  const [localState, setLocalState] = React.useState<CodeViewState>({ wrap: defaultWrap })
  const { line, wrap } = view?.state ?? localState
  const update = view?.onChange ?? setLocalState
  const [query, setQuery] = React.useState<string>()
  const [index, setIndex] = React.useState(0)
  const editor = React.useRef<HTMLDivElement>(null)
  const lineInput = React.useRef<HTMLInputElement>(null)
  const findInput = React.useRef<HTMLInputElement>(null)
  const opener = React.useRef<HTMLButtonElement>(null)
  const lines = React.useMemo(() => content.split("\n"), [content])
  const matches = React.useMemo(() => {
    const found: number[] = []
    if (!query) return found
    const needle = query.toLowerCase()
    lines.forEach((text, i) => { if (text.toLowerCase().includes(needle)) found.push(i + 1) })
    return found
  }, [lines, query])
  const position = index < matches.length ? index : 0
  const finding = query !== undefined
  React.useLayoutEffect(() => {
    setLocalState(previous => previous.line === undefined ? previous : { wrap: previous.wrap })
    setIndex(0)
    setQuery(undefined)
  }, [path])
  React.useLayoutEffect(() => {
    const input = lineInput.current
    if (input && (line !== undefined || input.ownerDocument.activeElement !== input)) {
      input.value = line === undefined ? "" : String(line)
    }
  }, [line, path, toolsHost])
  React.useLayoutEffect(() => {
    if (finding) findInput.current?.focus({ preventScroll: true })
  }, [finding])
  const closeFind = React.useCallback(() => {
    setQuery(undefined)
    update({ wrap, line: matches[position] ?? line })
    opener.current?.focus({ preventScroll: true })
  }, [matches, position, line, wrap, update])
  // Modal hosts can handle Escape at document capture, before React sees it.
  // Only intercept the first press originating inside this editor's own pane.
  React.useEffect(() => {
    const owner = editor.current?.ownerDocument.defaultView
    if (!finding || !owner) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return
      const origin = event.composedPath()
      const tools = opener.current?.form
      if (!editor.current || (!origin.includes(editor.current) && !(tools && origin.includes(tools)))) return
      event.preventDefault()
      event.stopPropagation()
      closeFind()
    }
    owner.addEventListener("keydown", dismiss, true)
    return () => owner.removeEventListener("keydown", dismiss, true)
  }, [finding, closeFind])
  const move = (delta: number) => {
    if (matches.length) setIndex((position + delta + matches.length) % matches.length)
  }
  const goToLine = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = lineInput.current?.valueAsNumber
    if (value && Number.isInteger(value) && value > 0 && value <= lines.length) {
      setQuery(undefined)
      update({ wrap, line: value })
    }
  }
  const treePaths = React.useMemo(() => {
    const list = paths && paths.length > 0 ? paths : [path]
    return list.includes(path) ? list : [...list, path]
  }, [paths, path])

  const tools = (
    <form onSubmit={goToLine} data-mobile-hidden={showTree && narrowPane === "files"}
      className={cn("sandbox-code-view-tools ml-auto flex shrink-0 items-center gap-0.5 @max-[25rem]:pointer-coarse:gap-0", toolsHost === undefined && "py-1 pr-1")}>
      <Input key={path} ref={lineInput} type="number" size="sm" min={1} max={lines.length} inputMode="numeric" placeholder="Line" aria-label="Go to line"
        aria-keyshortcuts="Control+g Meta+g" title="Go to line" onChange={() => { if (line !== undefined) update({ wrap }) }}
        className="h-8 w-16 bg-transparent px-1.5 font-mono text-xs @max-[25rem]:pointer-coarse:w-12 @max-[25rem]:pointer-coarse:px-0.5 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
      <Button type="button" variant="ghost" size="icon-sm" ref={opener} aria-pressed={finding}
        aria-keyshortcuts="Control+f Meta+f" aria-label="Find in file" title="Find in file"
        onClick={() => { if (finding) closeFind(); else setQuery("") }}>
        <Search aria-hidden />
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-pressed={wrap} aria-label="Wrap lines" title="Wrap lines" onClick={() => update({ wrap: !wrap, line })}
        className={wrap ? "bg-surface-container-high text-foreground" : undefined}>
        <WrapText aria-hidden />
      </Button>
      <CopyButton key={path} text={content} label={copyLabel} className="h-8 w-8 justify-center gap-0 p-0 [&>span]:sr-only" />
    </form>
  )

  return (
    <div className={cn("sandbox-code-view h-full min-h-0 w-full", className)}>
      <div className="sandbox-code-view-layout flex h-full min-h-0 w-full">
        {showTree && (
          <div className="sandbox-code-view-mobile-toolbar" role="group" aria-label="Code view pane">
            <button type="button" aria-pressed={narrowPane === "files"} onClick={() => setNarrowPane("files")} className={focusRing}>Files</button>
            <button type="button" aria-pressed={narrowPane === "code"} onClick={() => setNarrowPane("code")} className={focusRing}>Code</button>
          </div>
        )}
        {showTree && (
          <div className="sandbox-code-view-tree sandbox-tree-surface flex w-60 shrink-0 flex-col border-r border-[var(--md3-outline-variant)] bg-surface-container-lowest" data-mobile-open={narrowPane === "files"}>
            <RichFileTree
              paths={treePaths}
              selectedPath={path}
              onSelect={(next) => {
                onFileSelect?.(next)
                setNarrowPane("code")
              }}
              gitStatus={gitStatus}
              search={treePaths.length > 12}
              height="100%"
            />
          </div>
        )}
        <div ref={editor} className="sandbox-code-view-editor flex min-h-0 min-w-0 flex-1 flex-col bg-surface-container" data-mobile-hidden={showTree && narrowPane === "files"}
          onKeyDown={(event) => {
            if (!(event.metaKey || event.ctrlKey) || event.altKey) return
            if (event.key.toLowerCase() === "g") {
              event.preventDefault()
              setQuery(undefined)
              lineInput.current?.focus()
              lineInput.current?.select()
            } else if (event.key.toLowerCase() === "f") {
              event.preventDefault()
              if (!finding) setQuery("")
              else { findInput.current?.focus(); findInput.current?.select() }
            }
          }}>
          {toolsHost === undefined ? (
            <div className="flex shrink-0 flex-wrap items-center border-b border-[var(--md3-outline-variant)] bg-surface-container-lowest">
              {toolbarStart === undefined
                ? <FileBreadcrumb path={path} className="sandbox-code-path min-w-0 flex-1 border-b-0 @max-[22rem]:pointer-coarse:pr-1" />
                : <div className="min-w-0 grow">{toolbarStart}</div>}
              {tools}
            </div>
          ) : toolsHost && createPortal(tools, toolsHost)}
          {finding && (
            <div role="search" aria-label="Find in file" className="flex shrink-0 items-center gap-1 border-b border-border p-1">
              <Input ref={findInput} value={query} aria-label="Find matching lines" placeholder="Find" size="sm"
                autoComplete="off" spellCheck={false} className="min-w-0 flex-1"
                onChange={event => { setIndex(0); setQuery(event.target.value) }}
                onKeyDown={event => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    move(event.shiftKey ? -1 : 1)
                  }
                }}/>
              <span role="status" className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {query && (matches.length ? <>{position + 1}/{matches.length}<span className="sr-only"> matching lines</span></> : "No match")}
              </span>
              <Button type="button" variant="ghost" size="icon-sm" disabled={matches.length < 2} aria-label="Previous matching line" title="Previous matching line" onClick={() => move(-1)}><ArrowUp aria-hidden /></Button>
              <Button type="button" variant="ghost" size="icon-sm" disabled={matches.length < 2} aria-label="Next matching line" title="Next matching line" onClick={() => move(1)}><ArrowDown aria-hidden /></Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Close find" title="Close find" onClick={closeFind}><X aria-hidden /></Button>
            </div>
          )}
          <div className="min-h-0 flex-1">
            <CodeSurface code={content} filename={filename} language={language} wrap={wrap} line={finding && query ? matches[position] : line} themeType={themeType} />
          </div>
        </div>
      </div>
    </div>
  )
}
