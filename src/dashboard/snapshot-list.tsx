"use client"

import * as React from "react"
import { Camera, Clock, HardDrive, Loader2, Plus, RotateCcw } from "lucide-react"
import { DataTableFrame, StatusPill, Tag } from "@tangle-network/ui/primitives"
import { cn } from "../lib/utils"
import { focusField } from "@tangle-network/ui/utils"

export interface SnapshotInfo {
  id: string
  createdAt: string
  sizeBytes?: number
  tags?: string[]
  /** Pass null for an unavailable upload state. Older lists may omit the field. */
  remoteSync?: "synced" | "pending" | "failed" | null
}

export interface SnapshotListProps {
  snapshots: SnapshotInfo[]
  /** What a snapshot is for, under the heading. */
  description?: React.ReactNode
  /** Return the request's promise: the list then says a snapshot is being made until it settles. */
  onCreate: (tags?: string[]) => void
  onRestore: (snapshotId: string) => void
  onSaveAsTemplate?: (snapshotId: string) => void
  /** Override the empty message, or pass null when a list error is already visible. */
  emptyState?: React.ReactNode
  loading?: boolean
  className?: string
}

function SnapshotUpload({ state }: { state: SnapshotInfo["remoteSync"] }) {
  if (state === "synced") return <StatusPill tone="success">Uploaded</StatusPill>
  if (state === "pending") return <StatusPill tone="running">Upload pending</StatusPill>
  if (state === "failed") return <StatusPill tone="danger">Upload failed</StatusPill>
  return <span className="text-xs font-normal text-muted-foreground">Upload status unavailable</span>
}

function formatBytes(bytes?: number): string {
  if (bytes == null || bytes < 0) return "-"
  if (bytes === 0) return "0 B"
  const k = 1024
  const sizes = ["B", "KB", "MB", "GB", "TB"]
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1)
  return `${Number.parseFloat((bytes / k ** i).toFixed(1))} ${sizes[i]}`
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
}

/** Shown while a snapshot is being made, which takes seconds for a small disk and longer for a large one. */
function CreatingSnapshot() {
  const [seconds, setSeconds] = React.useState(0)
  React.useEffect(() => {
    const startedAt = Date.now()
    const timer = setInterval(() => setSeconds(Math.round((Date.now() - startedAt) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-foreground"
    >
      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" data-motion="essential" />
      <span className="min-w-0 flex-1">
        Creating a snapshot. This often takes about 10 seconds; you can keep working.
      </span>
      <span aria-hidden="true" className="shrink-0 text-xs text-muted-foreground tabular-nums">{seconds} s</span>
    </div>
  )
}

export function SnapshotList({ snapshots, description, onCreate, onRestore, onSaveAsTemplate, emptyState, loading = false, className }: SnapshotListProps) {
  const [showCreate, setShowCreate] = React.useState(false)
  const [creating, setCreating] = React.useState(false)
  const [tags, setTags] = React.useState("")
  const showUploads = snapshots.some((snapshot) => snapshot.remoteSync !== undefined)

  const handleCreate = async () => {
    if (creating) return
    const tagList = tags.trim() ? tags.trim().split(",").map((t) => t.trim()).filter(Boolean) : undefined
    const request: unknown = onCreate(tagList)
    setTags("")
    setShowCreate(false)
    if (!(request instanceof Promise)) return
    setCreating(true)
    try {
      await request
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className={cn("space-y-4", className)}>
      <div className={cn("flex justify-between gap-3", description ? "items-start" : "items-center")}>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">Snapshots</h2>
          {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
        </div>
        <button
          type="button"
          disabled={creating}
          onClick={() => setShowCreate(!showCreate)}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-primary/20 border border-primary/30 px-3 py-1.5 text-xs font-medium text-[var(--accent-text)] hover:bg-primary hover:text-primary-foreground transition-colors disabled:pointer-events-none disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Create snapshot
        </button>
      </div>

      {showCreate && (
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 space-y-3">
          <p className="text-sm text-foreground font-medium">Create a new snapshot of the current sandbox state.</p>
          <input
            type="text"
            placeholder="Tags (comma-separated, optional)"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void handleCreate()}
            className={`w-full rounded-lg border bg-surface-container-low px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground ${focusField}`}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleCreate()}
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <Camera className="h-3 w-3 mr-1.5 inline" />
              Create
            </button>
          </div>
        </div>
      )}

      {creating && <CreatingSnapshot />}

      {loading ? (
        <div className="rounded-lg border border-[var(--md3-outline-variant)] bg-surface-container p-6 text-center">
          {/* Liveness of the in-flight load, not decoration — @see ProcessList. */}
          <Camera className="mx-auto h-6 w-6 text-muted-foreground animate-pulse mb-2" data-motion="essential" />
          <p className="text-sm text-muted-foreground">Loading snapshots…</p>
        </div>
      ) : snapshots.length > 0 ? (
        <DataTableFrame label="Snapshots" layout="stack">
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Created</th>
                <th scope="col">Size</th>
                <th scope="col">Tags</th>
                <th scope="col" className="w-24"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {snapshots.map((s) => (
                <tr key={s.id}>
                  <td data-primary="">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <code className="whitespace-nowrap font-mono text-xs" title={s.id}>{s.id.slice(0, 12)}</code>
                      {showUploads && <SnapshotUpload state={s.remoteSync} />}
                    </div>
                  </td>
                  <td data-label="Created" className="text-xs text-muted-foreground">
                    <span className="inline-flex min-w-20 items-center gap-1.5 text-balance">
                      <Clock className="h-3 w-3 shrink-0" />
                      {formatDate(s.createdAt)}
                    </span>
                  </td>
                  <td data-label="Size" className="text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <HardDrive className="h-3 w-3" />
                      {formatBytes(s.sizeBytes)}
                    </span>
                  </td>
                  <td data-label="Tags">
                    {s.tags?.length ? (
                      <div className="flex flex-wrap items-center gap-1 @max-[40rem]:justify-end">
                        {s.tags.map((tag) => (
                          <Tag key={tag}>{tag}</Tag>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">-</span>
                    )}
                  </td>
                  <td data-align="end">
                    <div className="flex items-center justify-end gap-2 @max-[48rem]:flex-col @max-[48rem]:items-stretch @max-[40rem]:[&>button]:min-h-11">
                      <button
                        type="button"
                        onClick={() => onRestore(s.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-md bg-surface-container-high px-2.5 py-1 text-xs font-medium text-foreground hover:bg-surface-container-highest transition-colors border border-[var(--md3-outline-variant)]"
                        title="Restore to new sandbox"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restore
                      </button>
                      {onSaveAsTemplate && (
                        <button
                          type="button"
                          onClick={() => onSaveAsTemplate(s.id)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-[var(--accent-text)] hover:bg-primary/20 transition-colors border border-primary/20"
                          title="Save as reusable template"
                        >
                          Save as template
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
        </DataTableFrame>
      ) : emptyState !== undefined ? emptyState : (
        <div className="rounded-lg border border-[var(--md3-outline-variant)] bg-surface-container p-6 text-center">
          <Camera className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
          <p className="text-sm text-muted-foreground">No snapshots yet</p>
          <p className="text-xs text-muted-foreground mt-1">Create a snapshot to save the current state of your sandbox.</p>
        </div>
      )}
    </div>
  )
}
