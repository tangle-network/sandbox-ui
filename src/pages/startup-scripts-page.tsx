"use client"

import * as React from "react"
import { Plus, Trash2, Pencil, AlertCircle, Power, PowerOff, Terminal, Clock, Lock } from "lucide-react"
import { cn } from "../lib/utils"
import { DashboardPageHeader } from "../dashboard/page-layout"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  StatusPill,
  Tag,
} from "@tangle-network/ui/primitives"
import { StartupScriptDialog } from "./startup-script-dialog"

export type ScriptType = "bash" | "python" | "node" | "ruby" | "custom"

export interface StartupScript {
  id: string
  name: string
  description: string
  scriptType: ScriptType
  content: string
  environments: string[]
  minCpuCores: number | null
  minRamGB: number | null
  runOrder: number
  timeoutSeconds: number
  continueOnFailure: boolean
  runAsRoot: boolean
  injectSecrets: string[]
  enabled: boolean
  createdAt: string
  updatedAt: string
}

export interface StartupScriptFormData {
  name: string
  description: string
  scriptType: ScriptType
  content: string
  environments: string[]
  minCpuCores: number | null
  minRamGB: number | null
  runOrder: number
  timeoutSeconds: number
  continueOnFailure: boolean
  runAsRoot: boolean
  injectSecrets: string[]
  enabled: boolean
}

export interface StartupScriptsApiClient {
  listScripts: () => Promise<StartupScript[]>
  createScript: (data: StartupScriptFormData) => Promise<StartupScript>
  updateScript: (id: string, data: Partial<StartupScriptFormData>) => Promise<StartupScript>
  deleteScript: (id: string) => Promise<void>
  toggleScript: (id: string) => Promise<StartupScript>
  listSecrets?: () => Promise<{ name: string }[]>
  listEnvironments?: () => Promise<{ id: string; name?: string }[]>
}

export interface StartupScriptsPageProps {
  apiClient: StartupScriptsApiClient
  className?: string
}

const LANGUAGE_NAMES: Record<ScriptType, string> = { bash: "Bash", python: "Python", node: "Node.js", ruby: "Ruby", custom: "sh" }

export function StartupScriptsPage({ apiClient, className }: StartupScriptsPageProps) {
  const [scripts, setScripts] = React.useState<StartupScript[]>([])
  const [secrets, setSecrets] = React.useState<string[]>()
  const [environments, setEnvironments] = React.useState<{ id: string; name?: string }[]>([])
  const [loading, setLoading] = React.useState(true)
  const [hasLoaded, setHasLoaded] = React.useState(false)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  // `form` counts the openings, so each one starts from its own script.
  const [dialog, setDialog] = React.useState<{ open: boolean; form: number; script?: StartupScript }>({ open: false, form: 0 })
  const openForm = (script?: StartupScript) => setDialog(({ form }) => ({ open: true, form: form + 1, script }))

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = React.useState<StartupScript | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)

  const apiRef = React.useRef(apiClient)
  apiRef.current = apiClient
  const loadGenRef = React.useRef(0)

  const loadData = React.useCallback(async () => {
    const gen = ++loadGenRef.current
    setLoading(true)
    setLoadError(null)
    setError(null)
    try {
      const [scriptResult, secretResult, envResult] = await Promise.allSettled([
        apiRef.current.listScripts(),
        apiRef.current.listSecrets?.() ?? Promise.resolve([]),
        apiRef.current.listEnvironments?.() ?? Promise.resolve([]),
      ])
      if (gen !== loadGenRef.current) return
      if (scriptResult.status === "fulfilled") {
        setScripts(scriptResult.value)
        setHasLoaded(true)
      }
      if (secretResult.status === "fulfilled") setSecrets(secretResult.value.map((secret) => secret.name))
      if (envResult.status === "fulfilled") setEnvironments(envResult.value)
      if (scriptResult.status === "rejected") {
        setLoadError("Couldn't load startup scripts.")
      } else if (secretResult.status === "rejected" || envResult.status === "rejected") {
        setLoadError("Some script options couldn't load.")
      }
    } catch {
      if (gen === loadGenRef.current) setLoadError("Couldn't load startup scripts.")
    } finally {
      if (gen === loadGenRef.current) setLoading(false)
    }
  }, [])

  React.useEffect(() => { loadData() }, [loadData])

  const save = async (data: StartupScriptFormData) => {
    if (dialog.script) await apiRef.current.updateScript(dialog.script.id, data)
    else await apiRef.current.createScript(data)
    void loadData()
  }

  const handleToggle = async (script: StartupScript) => {
    try {
      await apiRef.current.toggleScript(script.id)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to toggle script")
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setIsDeleting(true)
    try {
      await apiRef.current.deleteScript(deleteTarget.id)
      setDeleteTarget(null)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete script")
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className={cn("w-full min-w-0 space-y-5", className)}>
      <DashboardPageHeader
        title="Startup scripts"
        description="Run scripts when your sandboxes start."
        actions={
          <button
            type="button"
            onClick={() => openForm()}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--btn-primary-bg)] px-4 py-2.5 text-sm font-medium text-[var(--btn-primary-text)] shadow-sm transition-colors hover:bg-[var(--btn-primary-hover)]"
          >
            <Plus className="h-4 w-4" />
            New script
          </button>
        }
      />

      {/* Error */}
      {(loadError || error) && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4">
          <AlertCircle className="h-5 w-5 shrink-0 text-destructive" />
          <p className="flex-1 text-sm font-medium text-destructive">{error ?? loadError}</p>
          {loadError && !error && <button type="button" onClick={() => void loadData()} disabled={loading}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-surface-container-high px-4 text-sm font-semibold text-foreground shadow-sm hover:bg-surface-container-highest disabled:opacity-50">
            Retry
          </button>}
        </div>
      )}

      <StartupScriptDialog
        key={dialog.form}
        open={dialog.open}
        onOpenChange={(open) => setDialog((current) => ({ ...current, open }))}
        script={dialog.script}
        secrets={secrets}
        environments={environments}
        save={save}
      />

      {/* Delete Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete startup script</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete &ldquo;{deleteTarget?.name}&rdquo;? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-lg border border-[var(--md3-outline-variant)] px-4 py-2 text-sm font-medium text-foreground hover:bg-surface-container-high transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={isDeleting}
              className="rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground shadow-sm transition-colors hover:bg-destructive/90 disabled:opacity-50"
            >
              {isDeleting ? "Deleting…" : "Delete"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Scripts List */}
      {(loading || hasLoaded) && <div className="overflow-hidden rounded-lg border border-[var(--md3-outline-variant)] bg-surface-container shadow-[var(--shadow-card)]">
        <div className="border-b border-[var(--md3-outline-variant)] px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button className="text-xs font-medium text-foreground">
              All scripts
            </button>
          </div>
          {hasLoaded && <span className="text-xs text-muted-foreground font-mono">{scripts.length} script{scripts.length !== 1 ? "s" : ""}</span>}
        </div>

        {loading && !hasLoaded ? (
          <div role="status" aria-label="Loading startup scripts" className="flex items-center justify-center py-16">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" data-motion="essential" />
          </div>
        ) : scripts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Terminal className="h-10 w-10 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold text-foreground">No startup scripts yet</h3>
            <p className="mt-1 text-sm text-muted-foreground max-w-sm">
              Create a script to run automatically when your sandboxes start.
            </p>
            <button
              type="button"
              onClick={() => openForm()}
              // See secrets-page: distinct aria-label from the header CTA
              // so assistive tech (and existing tests) can address them
              // independently while the visible verb stays consistent.
              aria-label="Create your first startup script"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[var(--btn-primary-bg)] px-4 py-2.5 text-sm font-medium text-[var(--btn-primary-text)] shadow-sm transition-colors hover:bg-[var(--btn-primary-hover)]"
            >
              <Plus className="h-4 w-4" />
              New script
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--md3-outline-variant)]">
            {scripts.map((script) => (
              <div
                key={script.id}
                className={cn(
                  "group flex items-center gap-4 px-6 py-4 transition-colors hover:bg-surface-container-high",
                  !script.enabled && "opacity-60",
                )}
              >
                {/* Status indicator */}
                <button
                  type="button"
                  onClick={() => handleToggle(script)}
                  title={script.enabled ? "Disable" : "Enable"}
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors",
                    script.enabled
                      ? "bg-[var(--surface-success-bg,hsl(142 76% 90%))] text-[var(--surface-success-text,hsl(142 76% 36%))]"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {script.enabled ? <Power className="h-4 w-4" /> : <PowerOff className="h-4 w-4" />}
                </button>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-foreground truncate">{script.name}</h4>
                    <Tag className="font-mono">{LANGUAGE_NAMES[script.scriptType ?? "bash"]}</Tag>
                    {script.runOrder !== 100 && (
                      <Tag className="font-mono tabular-nums">#{script.runOrder}</Tag>
                    )}
                  </div>
                  {script.description && (
                    <p className="mt-0.5 text-xs text-muted-foreground truncate">{script.description}</p>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {script.environments.map((env) => (
                      <Tag key={env}>{env}</Tag>
                    ))}
                    {script.injectSecrets.map((s) => (
                      <Tag key={s} icon={<Lock />}>{s}</Tag>
                    ))}
                    {script.continueOnFailure && (
                      <StatusPill tone="warning">Soft fail</StatusPill>
                    )}
                    {script.runAsRoot && (
                      <StatusPill tone="danger">Root</StatusPill>
                    )}
                  </div>
                </div>

                {/* Timeout */}
                <div className="hidden md:flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  {script.timeoutSeconds}s
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => openForm(script)}
                    className="rounded-md p-2 text-muted-foreground hover:text-foreground hover:bg-surface-container-high transition-colors"
                    aria-label={`Edit ${script.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(script)}
                    className="rounded-md p-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                    aria-label={`Delete ${script.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>}

    </div>
  )
}
