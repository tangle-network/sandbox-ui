"use client"

import * as React from "react"
import { Trash2 } from "lucide-react"
import { Button, Switch } from "@tangle-network/ui/primitives"
import { DashboardPageHeader } from "../dashboard/page-layout"
import { cn } from "../lib/utils"
import { DeleteDialog, SavedList, SavedRow } from "./saved-list"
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

const reason = (error: unknown) => (error instanceof Error && error.message ? error.message : "Try again.")

const list = (items: string[]) => (items.length < 2 ? items.join() : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`)

/** Which new sandboxes run a script, and what a person should know before they do. */
function describe({ environments, minCpuCores, minRamGB, injectSecrets, runAsRoot, continueOnFailure }: StartupScript): string {
  const size = [minCpuCores !== null && `${minCpuCores} CPU cores`, minRamGB !== null && `${minRamGB} GB of memory`].filter((part) => part !== false)
  return [
    `Runs in every new ${environments.length ? `${list(environments)} ` : ""}sandbox${size.length ? ` with at least ${list(size)}` : ""}.`,
    injectSecrets.length > 0 && `Reads ${list(injectSecrets)}.`,
    runAsRoot && "Runs as root.",
    continueOnFailure && "The sandbox starts even if it fails.",
  ].filter(Boolean).join(" ")
}

export function StartupScriptsPage({ apiClient, className }: StartupScriptsPageProps) {
  const [scripts, setScripts] = React.useState<StartupScript[]>([])
  const [secrets, setSecrets] = React.useState<string[]>()
  const [environments, setEnvironments] = React.useState<{ id: string; name?: string }[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string>()
  const [switching, setSwitching] = React.useState<string>()
  const [switchError, setSwitchError] = React.useState<{ id: string; message: string }>()

  // `form` counts the openings, so each one starts from its own script.
  const [dialog, setDialog] = React.useState<{ open: boolean; form: number; script?: StartupScript }>({ open: false, form: 0 })
  const openForm = (script?: StartupScript) => setDialog(({ form }) => ({ open: true, form: form + 1, script }))
  const [removal, setRemoval] = React.useState<{ open: boolean; script?: StartupScript }>({ open: false })

  const apiRef = React.useRef(apiClient)
  apiRef.current = apiClient
  const loadGenRef = React.useRef(0)

  const load = React.useCallback(async () => {
    const gen = ++loadGenRef.current
    setLoading(true)
    setError(undefined)
    const [scriptResult, secretResult, environmentResult] = await Promise.allSettled([
      // A client may throw before it returns a promise.
      (async () => apiRef.current.listScripts())(),
      (async () => apiRef.current.listSecrets?.())(),
      (async () => apiRef.current.listEnvironments?.())(),
    ])
    if (gen !== loadGenRef.current) return
    // The order they run in. Scripts with the same number keep the API's order.
    if (scriptResult.status === "fulfilled") setScripts([...scriptResult.value].sort((a, b) => a.runOrder - b.runOrder))
    else setError("Your startup scripts could not be loaded.")
    setSecrets(secretResult.status === "fulfilled" ? secretResult.value?.map((secret) => secret.name) : undefined)
    if (environmentResult.status === "fulfilled") setEnvironments(environmentResult.value ?? [])
    setLoading(false)
  }, [])

  React.useEffect(() => { void load() }, [load])

  const save = async (data: StartupScriptFormData) => {
    if (dialog.script) await apiRef.current.updateScript(dialog.script.id, data)
    else await apiRef.current.createScript(data)
    void load()
  }

  const toggle = async ({ id }: StartupScript) => {
    setSwitching(id)
    setSwitchError(undefined)
    try {
      const { enabled } = await apiRef.current.toggleScript(id)
      setScripts((current) => current.map((script) => (script.id === id ? { ...script, enabled } : script)))
    } catch (failure) {
      setSwitchError({ id, message: `It could not be changed. ${reason(failure)}` })
    } finally {
      setSwitching(undefined)
    }
  }

  return (
    <div className={cn("w-full min-w-0 space-y-5", className)}>
      <DashboardPageHeader
        title="Startup scripts"
        description={scripts.length > 1 ? "Each script runs when you create a sandbox, before its agent starts. They run from top to bottom." : "Each script runs when you create a sandbox, before its agent starts."}
        actions={scripts.length > 0 && <Button onClick={() => openForm()}>New script</Button>}
      />

      <StartupScriptDialog
        key={dialog.form}
        open={dialog.open}
        onOpenChange={(open) => setDialog((current) => ({ ...current, open }))}
        script={dialog.script}
        secrets={secrets}
        environments={environments}
        save={save}
      />
      <DeleteDialog
        open={removal.open}
        onOpenChange={(open) => setRemoval((current) => ({ ...current, open }))}
        name={removal.script?.name ?? ""}
        kind="script"
        consequence="New sandboxes won't run it. Sandboxes that already ran it don't change."
        onDelete={async () => {
          if (!removal.script) return
          await apiRef.current.deleteScript(removal.script.id)
          await load()
        }}
      />

      <SavedList
        label="startup scripts"
        loading={loading}
        error={error}
        onRetry={() => void load()}
        items={scripts}
        empty={
          <>
            <p>Use one to clone a repository, install packages or set up a key, so every sandbox starts ready to work.</p>
            <Button onClick={() => openForm()}>New script</Button>
          </>
        }
      >
        {(script) => {
          const missing = secrets ? script.injectSecrets.filter((name) => !secrets.includes(name)) : []
          return (
            <SavedRow
              key={script.id}
              name={script.name}
              actions={
                <>
                  <Switch
                    checked={script.enabled}
                    disabled={switching === script.id}
                    onCheckedChange={() => void toggle(script)}
                    aria-label={`Run ${script.name} in new sandboxes`}
                    className="mr-2"
                  />
                  <Button variant="outline" aria-label={`Edit ${script.name}`} onClick={() => openForm(script)}>Edit</Button>
                  <Button variant="ghost" size="icon" aria-label={`Delete ${script.name}`} onClick={() => setRemoval({ open: true, script })}>
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </>
              }
            >
              {script.description && <p className="[overflow-wrap:anywhere]">{script.description}</p>}
              <p className="text-muted-foreground [overflow-wrap:anywhere]">{script.enabled ? describe(script) : "Off. New sandboxes don't run it."}</p>
              {script.enabled && missing.length > 0 && (
                <p className="text-[var(--surface-warning-text)] [overflow-wrap:anywhere]">
                  {list(missing)} {missing.length > 1 ? "aren't" : "isn't"} saved, so it runs without {missing.length > 1 ? "them" : "it"}.
                </p>
              )}
              {switchError?.id === script.id && <p role="alert" className="text-[var(--surface-danger-text)]">{switchError.message}</p>}
            </SavedRow>
          )
        }}
      </SavedList>
    </div>
  )
}
