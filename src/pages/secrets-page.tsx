"use client"

import * as React from "react"
import { describeAge } from "../lib/format-relative-age"
import { cn } from "../lib/utils"
import { DashboardPageHeader } from "../dashboard/page-layout"
import { Button } from "@tangle-network/ui/primitives"
import { DeleteDialog, SavedList, SavedRow } from "./saved-list"
import type { EarlierSandboxes } from "./earlier-sandboxes"
import { type EarlierLook, ImportSecretsDialog, SecretDialog } from "./secret-dialogs"
import { ShellHeader } from "../workspace/shell-header"

export interface Secret {
  name: string
  createdAt: string
  updatedAt?: string
}

export interface SecretsApiClient {
  listSecrets: () => Promise<Secret[]>
  /** With `earlierSandboxes: "update"`, sandboxes that used the name until its secret was deleted get the value too. */
  createSecret: (name: string, value: string, options?: { earlierSandboxes?: "update" }) => Promise<void>
  deleteSecret: (name: string) => Promise<void>
  /**
   * Replace the value of an existing secret. When provided, each row offers
   * Replace value; omit it when the backend cannot overwrite a saved value.
   */
  updateSecret?: (name: string, value: string) => Promise<void>
  /**
   * Names of deleted secrets that sandboxes still have. When provided, saving
   * such a name again says so before the press and offers to give those sandboxes
   * the new value too. Unless that is chosen, only new sandboxes get it.
   * A new name can't be saved until this settles. If it is refused, the page says
   * why and only new sandboxes get the value.
   */
  earlierSandboxes?: () => Promise<EarlierSandboxes[]>
}

const NOBODY_EARLIER: EarlierLook = { names: [] }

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

  const [look, setLook] = React.useState<EarlierLook>({})
  const asks = apiClient.earlierSandboxes !== undefined
  const earlier = asks ? look : NOBODY_EARLIER
  const adding = isCreateOpen || isImportOpen
  React.useEffect(() => {
    if (!adding) return
    let open = true
    const show = (found: EarlierLook) => {
      if (open) setLook(found)
    }
    apiRef.current.earlierSandboxes?.().then(
      (names) => show({ names }),
      (err) => show({ failed: err instanceof Error && err.message ? err.message : "The check failed." }),
    )
    return () => {
      open = false
      setLook({})
    }
  }, [adding, asks])

  const saved = React.useMemo(() => new Set(secrets.map((secret) => secret.name)), [secrets])

  const openSecret = (replacing?: string) => {
    setReplaceTarget(replacing)
    setIsCreateOpen(true)
  }

  const save = async (name: string, value: string, toEarlier: boolean) => {
    const { createSecret, updateSecret } = apiRef.current
    if (saved.has(name) && updateSecret) await updateSecret(name, value)
    else await createSecret(name, value, toEarlier ? { earlierSandboxes: "update" } : undefined)
  }

  const askToDelete = (name: string) => {
    setDeleteTarget(name)
    setIsDeleteOpen(true)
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
        earlier={earlier}
        save={save}
        refresh={() => loadSecrets(false)}
      />
      <ImportSecretsDialog
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        saved={saved}
        canReplace={canReplace}
        earlier={earlier}
        save={save}
        refresh={() => loadSecrets(false)}
      />

      <DeleteDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        name={deleteTarget}
        kind="secret"
        consequence={deleteConsequence}
        onDelete={async () => {
          await apiRef.current.deleteSecret(deleteTarget)
          await loadSecrets(false)
        }}
      />

      <SavedList
        label="secrets"
        loading={loading}
        error={error}
        onRetry={() => void loadSecrets()}
        items={secrets}
        inset={inset}
        className={pane ? "min-h-0 flex-1 overflow-y-auto" : undefined}
        empty={
          <>
            <p>{emptyDescription}</p>
            <div className="flex flex-wrap gap-2">{add}</div>
          </>
        }
      >
        {({ name, createdAt, updatedAt }) => {
          const changed = updatedAt && updatedAt !== createdAt
          return (
            <SavedRow
              key={name}
              name={name}
              mono
              inset={inset}
              actions={canReplace && <Button variant="outline" aria-label={`Replace the value of ${name}`} onClick={() => openSecret(name)}>Replace value</Button>}
              onDelete={() => askToDelete(name)}
            >
              <p className="text-muted-foreground">{changed ? "Changed" : "Saved"} {describeAge(changed ? updatedAt : createdAt)}</p>
            </SavedRow>
          )
        }}
      </SavedList>
    </div>
  )
}
