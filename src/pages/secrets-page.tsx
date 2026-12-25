"use client"

import * as React from "react"
import { Lock, Plus, Trash2, AlertCircle, Key, Upload } from "lucide-react"
import { cn } from "../lib/utils"
import { DashboardPageHeader } from "../dashboard/page-layout"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DataTableFrame,
} from "@tangle-network/ui/primitives"
import { ImportSecretsDialog, SecretDialog } from "./secret-dialogs"
import { ShellHeader } from "../workspace/shell-header"

export interface Secret {
  name: string
  createdAt: string
  updatedAt?: string
}

export interface SecretsApiClient {
  listSecrets: () => Promise<Secret[]>
  createSecret: (name: string, value: string) => Promise<void>
  deleteSecret: (name: string) => Promise<void>
  /**
   * Replace the value of an existing secret. When provided, each row offers
   * Replace value; omit it when the backend cannot overwrite a saved value.
   */
  updateSecret?: (name: string, value: string) => Promise<void>
}

const DEFAULT_DESCRIPTION = "Manage environment variables for your sandboxes."
const DEFAULT_CREATE_DESCRIPTION = "Secrets are automatically exposed as environment variables across all your new sandboxes."
const DEFAULT_EMPTY_DESCRIPTION = "Create a secret to inject into your sandboxes."
const DEFAULT_DELETE_CONSEQUENCE = "Sandboxes using this secret will lose access to it."

export interface SecretsPageProps {
  apiClient: SecretsApiClient
  className?: string
  /** Page title. Defaults to "Environment secrets". */
  title?: string
  /** Text below the title. Defaults to the Sandbox environment-variable description. */
  description?: React.ReactNode
  /** Explains where a new secret is used, in the create dialog. */
  createDescription?: string
  /** Text in the empty state. */
  emptyDescription?: string
  /** Sentence after "This will permanently delete NAME." in the delete dialog. */
  deleteConsequence?: string
  /**
   * `page` renders a padded page with a bordered list.
   * `pane` fills its container like a workspace pane: a header bar above an
   * edge-to-edge list that scrolls inside the available height.
   */
  variant?: "page" | "pane"
  /** Optional navigation to team-scoped credentials, shown beside the page actions. */
  teamSecretsHint?: {
    /** Navigate to team-scoped credentials. */
    onNavigate: () => void
    /** CTA label. Defaults to "Manage team secrets". */
    label?: string
  }
}

export function SecretsPage({
  apiClient,
  className,
  teamSecretsHint,
  title = "Environment secrets",
  description = DEFAULT_DESCRIPTION,
  createDescription = DEFAULT_CREATE_DESCRIPTION,
  emptyDescription = DEFAULT_EMPTY_DESCRIPTION,
  deleteConsequence = DEFAULT_DELETE_CONSEQUENCE,
  variant = "page",
}: SecretsPageProps) {
  const pane = variant === "pane"
  const canReplace = typeof apiClient.updateSecret === "function"
  const [secrets, setSecrets] = React.useState<Secret[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const [isCreateOpen, setIsCreateOpen] = React.useState(false)
  const [replaceTarget, setReplaceTarget] = React.useState<string>()
  const [deleteTarget, setDeleteTarget] = React.useState<string | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)

  const [isImportOpen, setIsImportOpen] = React.useState(false)
  const apiRef = React.useRef(apiClient)
  apiRef.current = apiClient
  const loadGenRef = React.useRef(0)

  const loadSecrets = React.useCallback(async (showSpinner = true) => {
    const gen = ++loadGenRef.current
    try {
      if (showSpinner) setLoading(true)
      setError(null)
      const data = await apiRef.current.listSecrets()
      if (gen !== loadGenRef.current) return
      setSecrets(data)
    } catch (err) {
      if (gen !== loadGenRef.current) return
      setError(err instanceof Error ? err.message : "Failed to load secrets")
    } finally {
      if (gen === loadGenRef.current) setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    loadSecrets()
  }, [loadSecrets])

  const saved = React.useMemo(() => new Set(secrets.map((secret) => secret.name)), [secrets])

  const openSecret = (replacing?: string) => {
    setReplaceTarget(replacing)
    setIsCreateOpen(true)
  }

  const save = async (name: string, value: string) => {
    const { createSecret, updateSecret } = apiRef.current
    if (saved.has(name) && updateSecret) await updateSecret(name, value)
    else await createSecret(name, value)
  }

  const handleDelete = async (name: string) => {
    setIsDeleting(true)
    try {
      await apiRef.current.deleteSecret(name)
      setDeleteTarget(null)
      await loadSecrets(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete secret")
    } finally {
      setIsDeleting(false)
    }
  }

  const formatDate = (dateStr: string) => {
    try {
      const ts = /^\d+$/.test(dateStr) ? Number(dateStr) : dateStr
      const date = new Date(ts)
      if (Number.isNaN(date.getTime())) return dateStr
      return date.toLocaleDateString("en-US")
    } catch {
      return dateStr
    }
  }

  const actions = (
    <>
      {teamSecretsHint && <button type="button" onClick={teamSecretsHint.onNavigate}
        className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-surface-container-high px-3 text-sm font-medium text-foreground shadow-sm hover:bg-surface-container-highest">
        {teamSecretsHint.label ?? "Team secrets"}
      </button>}
      <button
        type="button"
        onClick={() => setIsImportOpen(true)}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--md3-outline-variant)] bg-surface-container-high px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-surface-container-high active:scale-[0.97] sm:gap-2"
      >
        <Upload className="h-4 w-4" aria-hidden="true" />
        Import .env
      </button>
      <button
        type="button"
        onClick={() => openSecret()}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-accent,transparent)] bg-[var(--btn-primary-bg)] px-3 py-2 text-sm font-semibold text-[var(--btn-primary-text)] transition-colors hover:bg-[var(--btn-primary-hover)] active:scale-[0.97] sm:gap-2 sm:px-4"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        New secret
      </button>
    </>
  )

  return (
    <div
      className={cn(
        pane ? "flex h-full min-h-0 w-full flex-col" : "w-full min-w-0 space-y-5",
        className,
      )}
    >
      {pane ? (
        <>
          {/* A ShellHeader row, so the pane's divider continues the rail's; the
              description reads under it instead of growing the row. */}
          <ShellHeader as="header" className="justify-between gap-4 bg-transparent px-4 sm:px-6">
            <h1 className="min-w-0 truncate text-base font-semibold tracking-tight text-foreground">{title}</h1>
            <div className="flex shrink-0 items-center gap-2">{actions}</div>
          </ShellHeader>
          {description && <p className="shrink-0 px-4 pt-4 text-sm text-muted-foreground sm:px-6">{description}</p>}
        </>
      ) : (
        <DashboardPageHeader title={title} description={description} actions={actions} />
      )}

      {/* Error banner. A failed first load renders its own retry state in the list. */}
      {error && (secrets.length > 0 || loading) && (
        <div role="alert" className={cn(
          "flex items-center gap-3 border-destructive/30 bg-destructive/10 p-4",
          pane ? "shrink-0 border-b sm:px-6" : "rounded-lg border",
        )}>
          <AlertCircle className="h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
          <p className="text-sm font-medium text-destructive">{error}</p>
        </div>
      )}

      <SecretDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        replacing={replaceTarget}
        description={createDescription}
        saved={saved}
        canReplace={canReplace}
        save={save}
        refresh={() => loadSecrets(false)}
      />
      <ImportSecretsDialog
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        saved={saved}
        canReplace={canReplace}
        save={save}
        refresh={() => loadSecrets(false)}
      />

      {/* Delete confirmation */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) setDeleteTarget(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete secret?</DialogTitle>
            <DialogDescription>
              This will permanently delete <span className="font-mono font-semibold text-foreground">{deleteTarget}</span>. {deleteConsequence}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-md border border-[var(--md3-outline-variant)] bg-surface-container px-4 py-2 text-sm font-medium text-foreground hover:bg-surface-container-high transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => deleteTarget && handleDelete(deleteTarget)}
              disabled={isDeleting}
              className="rounded-md bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 transition-colors disabled:opacity-50 active:scale-[0.97]"
            >
              {isDeleting ? "Deleting…" : "Delete secret"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Secrets list */}
      <section
        aria-label={title}
        className={cn(
          pane
            ? "min-h-0 flex-1 overflow-y-auto"
            : "overflow-hidden rounded-lg border border-[var(--md3-outline-variant)] bg-surface-container shadow-[var(--shadow-card)]",
        )}
      >
        {loading ? (
          <div role="status" aria-busy="true" className="divide-y divide-border">
            <span className="sr-only">Loading secrets…</span>
            {[44, 36, 52].map((width) => (
              <div key={width} className="flex items-center gap-3 px-4 py-4 sm:px-6" aria-hidden="true">
                <div className="h-4 w-4 animate-pulse rounded bg-muted" />
                <div className="h-4 animate-pulse rounded bg-muted" style={{ width: `${width * 4}px` }} />
              </div>
            ))}
          </div>
        ) : error && secrets.length === 0 ? (
          <div role="alert" className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <AlertCircle className="mb-4 h-10 w-10 text-destructive" aria-hidden="true" />
            <h3 className="text-base font-semibold text-foreground">Secrets could not load</h3>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">{error}</p>
            <button
              type="button"
              onClick={() => void loadSecrets()}
              className="mt-6 rounded-md border border-[var(--md3-outline-variant)] bg-surface-container px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-surface-container-high"
            >
              Retry
            </button>
          </div>
        ) : secrets.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Lock className="mb-4 h-10 w-10 text-muted-foreground" aria-hidden="true" />
            <h3 className="text-lg font-semibold text-foreground">No secrets yet</h3>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">{emptyDescription}</p>
            <button
              type="button"
              onClick={() => openSecret()}
              // aria-label distinguishes this empty-state CTA from the
              // header "New secret" button for assistive tech (and tests)
              // while keeping the visible verb consistent across the page.
              aria-label="Create your first secret"
              className="mt-6 inline-flex items-center gap-2 rounded-md bg-[var(--btn-primary-bg)] px-4 py-2 text-sm font-semibold text-[var(--btn-primary-text)] transition-colors hover:bg-[var(--btn-primary-hover)] active:scale-[0.97]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New secret
            </button>
          </div>
        ) : (
          // The section is the card (or the pane), so the table draws no second surface.
          <DataTableFrame label={`${secrets.length} secret${secrets.length !== 1 ? "s" : ""}`} surface="none" className={cn(pane && "[&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-background")}>
            <thead>
              <tr>
                <th scope="col" className="sm:px-6">
                  Name <span className="ml-1 font-mono tabular-nums">{secrets.length}</span>
                </th>
                <th scope="col" className="hidden md:table-cell">Value</th>
                <th scope="col" data-align="end" className="hidden sm:table-cell">Updated</th>
                <th scope="col" className="w-px sm:pr-6"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {secrets.map((secret) => {
                const changedAt = formatDate(secret.updatedAt ?? secret.createdAt)
                return (
                  <tr key={secret.name}>
                    <td className="sm:px-6">
                      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                        <Key className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <div className="min-w-0">
                          <span className="font-mono text-[13px] font-semibold text-foreground [overflow-wrap:anywhere] sm:text-sm">{secret.name}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground sm:hidden">Updated {changedAt}</span>
                        </div>
                      </div>
                    </td>
                    <td className="hidden md:table-cell">
                      <span className="font-mono text-xs tracking-widest text-muted-foreground" aria-label="Value hidden">••••••••••••</span>
                    </td>
                    <td data-align="end" className="hidden whitespace-nowrap text-xs text-muted-foreground sm:table-cell">{changedAt}</td>
                    <td className="whitespace-nowrap sm:pr-6">
                      <div className="flex items-center justify-end gap-1">
                        {canReplace && (
                          <button
                            type="button"
                            onClick={() => openSecret(secret.name)}
                            className="rounded-md px-2 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-surface-container-high"
                            aria-label={`Replace value of ${secret.name}`}
                          >
                            Replace
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(secret.name)}
                          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                          aria-label={`Delete ${secret.name}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </DataTableFrame>
        )}
      </section>
    </div>
  )
}
