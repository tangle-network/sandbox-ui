"use client"

import * as React from "react"
import { CopyButton, StatusPill, type StatusTone } from "@tangle-network/ui/primitives"
import { cn } from "../lib/utils"
import type { RichFileTreeGitStatus } from "../files"
import type { DiffStats } from "./diff-utils"

const GIT_STATUS_META: Record<RichFileTreeGitStatus, { label: string; tone: StatusTone }> = {
  added: { label: "Added", tone: "success" },
  modified: { label: "Modified", tone: "warning" },
  deleted: { label: "Deleted", tone: "danger" },
  renamed: { label: "Renamed", tone: "info" },
  untracked: { label: "Untracked", tone: "neutral" },
  ignored: { label: "Ignored", tone: "neutral" },
}

export function GitStatusBadge({ status }: { status: RichFileTreeGitStatus }) {
  const meta = GIT_STATUS_META[status]
  return (
    <StatusPill tone={meta.tone} title={meta.label}>
      {meta.label}
    </StatusPill>
  )
}

/** `+added −removed` line counts in mono; the same pair the Changes list prints per file. */
export function DiffStatsBadge({ stats, className }: { stats: DiffStats; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 font-mono text-xs", className)}>
      <span className="text-[var(--code-success)]">+{stats.added}</span>
      <span className="text-[var(--code-error)]">-{stats.removed}</span>
    </span>
  )
}

/** A file's name; too long for its place, it loses its middle and keeps its ending: "agent-ru….ts". */
export function FileName({ name }: { name: string }) {
  const dot = name.lastIndexOf(".")
  const end = dot > 0 ? dot : name.length
  return (
    <span className="flex min-w-0 max-w-full shrink-0">
      <span className="truncate">{name.slice(0, end)}</span>
      <span className="shrink-0">{name.slice(end)}</span>
    </span>
  )
}

export interface PanelHeaderProps {
  filename: string
  /** Canonical path when the visible name is a short label. */
  path?: string
  gitStatus?: RichFileTreeGitStatus
  /** Added/removed line counts; rendered only when provided (Diff view). */
  stats?: DiffStats
  /** Enables the copy-to-clipboard action when set. */
  copyText?: string
  /** Extra content rendered at the right edge, before the copy button. */
  children?: React.ReactNode
  className?: string
}

/**
 * Thin bordered chrome bar above the artifact body — filename, git-status
 * badge, optional diff counts, and a copy action. Ported in spirit from
 * blueprint-agent's `PanelHeader` (min-h, hairline bottom border, dense
 * horizontal rhythm), retoned to the sandbox-ui surface ladder.
 */
export function PanelHeader({ filename, path, gitStatus, stats, copyText, children, className }: PanelHeaderProps) {
  const whole = path?.endsWith(`/${filename}`) ? path : filename
  const base = whole.lastIndexOf("/") + 1
  return (
    <div
      className={cn(
        "@container/artifact-tools flex min-h-10 items-center gap-2 border-b border-[var(--md3-outline-variant)] bg-surface-container-low px-3 py-0.5 pointer-coarse:min-h-12 pointer-coarse:py-0",
        className,
      )}
    >
      <span title={path ?? filename} className="flex min-w-0 font-mono text-xs text-foreground">
        {base > 0 && <span className="truncate text-muted-foreground @max-[32rem]/artifact-tools:sr-only">{whole.slice(0, base)}</span>}
        <FileName name={whole.slice(base)} />
      </span>
      {/* In a narrow panel the name needs this room; a screen reader still hears the state. */}
      {gitStatus && <span className="inline-flex shrink-0 @max-[28rem]/artifact-tools:sr-only"><GitStatusBadge status={gitStatus} /></span>}
      <div className="relative ml-auto flex shrink-0 items-center gap-3 @max-[28rem]/artifact-tools:gap-2">
        {stats && <DiffStatsBadge stats={stats} />}
        {children}
        {copyText != null && (
          <CopyButton text={copyText} label="Copy" aria-label="Copy to clipboard" className="whitespace-nowrap" />
        )}
      </div>
    </div>
  )
}
