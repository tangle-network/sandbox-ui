"use client"

import * as React from "react"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Skeleton,
} from "@tangle-network/ui/primitives"
import { cn } from "../lib/utils"

const messageOf = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback)

/** The body of a page that lists what an account saved: loading, a failure with a way to retry, nothing yet, or the rows. */
export function SavedList<Item>({ label, loading, error, onRetry, items, empty, inset, className, children }: {
  /** What the list holds, such as "secrets". */
  label: string
  loading: boolean
  error?: string | null
  onRetry: () => void
  items: Item[]
  /** Says what the list is for, with the ways to add the first item. */
  empty: React.ReactNode
  /** Side padding for a pane whose dividers run edge to edge. */
  inset?: string | false
  className?: string
  /** One `SavedRow` per item. */
  children: (item: Item) => React.ReactNode
}) {
  return (
    <section aria-label={label} className={cn("text-base", className)}>
      {loading && items.length === 0 ? (
        <div role="status" aria-label={`Loading ${label}`} className={cn("py-5", inset)}>
          <Skeleton className="h-12 w-full max-w-sm rounded-lg" />
        </div>
      ) : error ? (
        <div role="alert" className={cn("space-y-3 py-4", inset)}>
          <p className="text-[var(--surface-danger-text)]">{items.length ? `This list may be out of date. ${error}` : error}</p>
          <Button variant="outline" disabled={loading} onClick={onRetry}>Try again</Button>
        </div>
      ) : items.length === 0 ? (
        <div className={cn("space-y-4 py-4", inset)}>{empty}</div>
      ) : null}
      {items.length > 0 && <ul className="divide-y divide-border">{items.map(children)}</ul>}
    </section>
  )
}

/** One saved item: its name, what to know about it, and its actions. */
export function SavedRow({ name, mono, inset, actions, children }: {
  name: string
  mono?: boolean
  inset?: string | false
  actions: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <li className={cn("flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8", inset)}>
      <div className="min-w-0 space-y-1">
        <h2 className={cn("font-semibold [overflow-wrap:anywhere]", mono && "font-mono")}>{name}</h2>
        {children}
      </div>
      <div className="flex shrink-0 items-center gap-2">{actions}</div>
    </li>
  )
}

/** Asks before deleting, and stays open with the reason when it fails. */
export function DeleteDialog({ open, onOpenChange, name, kind, consequence, onDelete }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  name: string
  /** What it is, for the button: "Delete secret". */
  kind: string
  consequence: string
  onDelete: () => Promise<void>
}) {
  const [deleting, setDeleting] = React.useState(false)
  const [error, setError] = React.useState<string>()

  React.useEffect(() => { if (open) setError(undefined) }, [open])

  const confirm = async () => {
    setDeleting(true)
    setError(undefined)
    try {
      await onDelete()
      onOpenChange(false)
    } catch (failure) {
      setError(messageOf(failure, "It could not be deleted. Try again."))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!deleting) onOpenChange(next) }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="leading-snug [overflow-wrap:anywhere]">Delete {name}?</DialogTitle>
          <DialogDescription>{consequence}</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-[var(--surface-danger-text)]">{error}</p>}
        <DialogFooter className="gap-2 sm:space-x-0">
          <Button variant="outline" disabled={deleting} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="destructive" disabled={deleting} onClick={() => void confirm()}>
            {deleting ? "Deleting…" : `Delete ${kind}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
