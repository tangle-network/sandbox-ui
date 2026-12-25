"use client"

import * as React from "react"
import { Trash2 } from "lucide-react"
import { describeAge } from "../lib/format-relative-age"
import { cn } from "../lib/utils"
import { DashboardPageHeader } from "../dashboard/page-layout"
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
  /** What deleting a secret does, in the delete dialog. */
  deleteConsequence?: string
  /**
   * `page` renders the title above the list.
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
  const [deleteTarget, setDeleteTarget] = React.useState("")
  const [isDeleteOpen, setIsDeleteOpen] = React.useState(false)
  const [isDeleting, setIsDeleting] = React.useState(false)
  const [deleteError, setDeleteError] = React.useState<string>()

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

  const askToDelete = (name: string) => {
    setDeleteTarget(name)
    setDeleteError(undefined)
    setIsDeleteOpen(true)
  }

  const handleDelete = async () => {
    setIsDeleting(true)
    setDeleteError(undefined)
    try {
      await apiRef.current.deleteSecret(deleteTarget)
      setIsDeleteOpen(false)
      await loadSecrets(false)
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "It could not be deleted. Try again.")
    } finally {
      setIsDeleting(false)
    }
  }

  const add = (
    <>
      <Button variant="outline" onClick={() => setIsImportOpen(true)}>Import .env</Button>
      <Button onClick={() => openSecret()}>New secret</Button>
    </>
  )
  // With nothing saved, the page itself holds the ways to add a secret.
  const actions = (
    <>
      {teamSecretsHint && <Button variant="outline" onClick={teamSecretsHint.onNavigate}>{teamSecretsHint.label ?? "Team secrets"}</Button>}
      {secrets.length > 0 && add}
    </>
  )
  const inset = pane && "px-4 sm:px-6"
  const failure = error && (
    <div role="alert" className={cn("space-y-3 py-4 text-base", inset)}>
      <p className="text-[var(--surface-danger-text)]">{secrets.length ? `This list may be out of date. ${error}` : error}</p>
      <Button variant="outline" onClick={() => void loadSecrets(!secrets.length)}>Try again</Button>
    </div>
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
          {description && <p className="shrink-0 px-4 pt-4 text-base text-muted-foreground sm:px-6">{description}</p>}
        </>
      ) : (
        <DashboardPageHeader title={title} description={description} actions={actions} />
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

      <Dialog open={isDeleteOpen} onOpenChange={(open) => { if (!isDeleting) setIsDeleteOpen(open) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="leading-snug [overflow-wrap:anywhere]">Delete {deleteTarget}?</DialogTitle>
            <DialogDescription>{deleteConsequence}</DialogDescription>
          </DialogHeader>
          {deleteError && <p role="alert" className="text-sm text-[var(--surface-danger-text)]">{deleteError}</p>}
          <DialogFooter className="gap-2 sm:space-x-0">
            <Button variant="outline" disabled={isDeleting} onClick={() => setIsDeleteOpen(false)}>Cancel</Button>
            <Button variant="destructive" disabled={isDeleting} onClick={() => void handleDelete()}>
              {isDeleting ? "Deleting…" : "Delete secret"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <section aria-label={title} className={cn("text-base", pane && "min-h-0 flex-1 overflow-y-auto")}>
        {loading ? (
          <div role="status" aria-label="Loading secrets" className={cn("py-5", inset)}>
            <Skeleton className="h-12 w-full max-w-sm rounded-lg" />
          </div>
        ) : failure}
        {!loading && !error && secrets.length === 0 && (
          <div className={cn("space-y-4 py-4", inset)}>
            <p>{emptyDescription}</p>
            <div className="flex flex-wrap gap-2">{add}</div>
          </div>
        )}
        {secrets.length > 0 && (
          <ul className="divide-y divide-border">
            {secrets.map(({ name, createdAt, updatedAt }) => {
              const changed = updatedAt && updatedAt !== createdAt
              return (
                <li key={name} className={cn("flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8", inset)}>
                  <div className="min-w-0 space-y-1">
                    <h2 className="font-mono font-semibold [overflow-wrap:anywhere]">{name}</h2>
                    <p className="text-muted-foreground">{changed ? "Changed" : "Saved"} {describeAge(changed ? updatedAt : createdAt)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {canReplace && <Button variant="outline" aria-label={`Replace the value of ${name}`} onClick={() => openSecret(name)}>Replace value</Button>}
                    <Button variant="ghost" size="icon" aria-label={`Delete ${name}`} onClick={() => askToDelete(name)}>
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
