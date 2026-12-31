"use client"

import * as React from "react"
import { Check, Eye, EyeOff } from "lucide-react"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Textarea,
} from "@tangle-network/ui/primitives"
import { type EarlierSandboxes, EarlierSandboxesChoice } from "./earlier-sandboxes"
import { parseEnvText } from "./env-importer"

/** A pathological file must not lock up the page. */
const MAX_IMPORT_FILE_BYTES = 256 * 1024

/** Which deleted secrets sandboxes still have. Without `names`, the page is still asking. */
export interface EarlierLook {
  names?: EarlierSandboxes[]
  /** Why it could not be found out. Then only new sandboxes get a value. */
  failed?: string
}

interface SecretDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Names already saved. */
  saved: ReadonlySet<string>
  /** Whether `save` may overwrite a saved name. */
  canReplace: boolean
  earlier: EarlierLook
  /** Creates the secret, or replaces its value when the name is saved. `toEarlier` gives it to those sandboxes too. */
  save: (name: string, value: string, toEarlier: boolean) => Promise<void>
  /** Reads the saved names again, also after a refusal: it can mean that they changed. */
  refresh: () => Promise<void>
}

const messageOf = (error: unknown) => (error instanceof Error && error.message ? error.message : "It could not be saved. Try again.")

/** Hides a value of several lines, which a password input cannot hold. */
const hidden = { WebkitTextSecurity: "disc" } as React.CSSProperties

/**
 * The consent to give values to earlier sandboxes. It holds only for exactly what was shown when it was given:
 * any change takes it back for good, also when the old state returns. A save under way keeps what it started with.
 */
function useConsent(shown: unknown, saving: boolean) {
  const now = JSON.stringify(shown)
  const [given, setGiven] = React.useState<string>()
  if (given !== undefined && given !== now && !saving) setGiven(undefined)
  return [saving ? given !== undefined : given === now, (yes: boolean) => setGiven(yes ? now : undefined)] as const
}

/** Says that the page is still asking about earlier sandboxes, or why it could not. */
function EarlierLookNote({ earlier }: { earlier: EarlierLook }) {
  if (earlier.names) return null
  return (
    <p role="status" className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
      {earlier.failed === undefined
        ? "Checking whether earlier sandboxes used this…"
        : `Only new sandboxes get this. Earlier ones couldn't be checked: ${earlier.failed}`}
    </p>
  )
}

/** Saves one secret. A name that is already saved gets its value replaced. */
export function SecretDialog({
  open, onOpenChange, saved, canReplace, earlier, save, refresh, replacing, description,
}: SecretDialogProps & {
  /** The saved name whose value to replace; its name cannot change. */
  replacing?: string
  description: string
}) {
  const id = React.useId()
  const [typed, setTyped] = React.useState("")
  const [value, setValue] = React.useState("")
  const [shown, setShown] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState<string>()
  const name = replacing ?? typed
  const exists = saved.has(name)
  const usedBefore = exists ? [] : (earlier.names ?? []).filter((each) => each.name === name)
  const [include, setInclude] = useConsent([open, name, value, usedBefore], saving)
  const replaces = exists && canReplace
  const isNew = Boolean(name) && !exists
  // A name may not be saved before its owner could see who used it.
  const ready = Boolean(name && value.trim()) && !saving && (!exists || canReplace) && !(isNew && !earlier.names && earlier.failed === undefined)

  const reset = () => {
    setTyped("")
    setValue("")
    setShown(false)
    setError(undefined)
    setInclude(false)
  }

  const change = (next: boolean) => {
    if (saving) return
    if (!next) reset()
    onOpenChange(next)
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!ready) return
    setSaving(true)
    setError(undefined)
    try {
      await save(name, value, usedBefore.length > 0 && include)
      reset()
      onOpenChange(false)
    } catch (failure) {
      setError(messageOf(failure))
    } finally {
      await refresh()
      setSaving(false)
    }
  }

  const field = {
    id: `${id}-value`,
    name: "secret-value",
    value,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValue(event.target.value),
    autoComplete: "new-password",
    spellCheck: false,
  }
  const overwrites = "The old value can't be recovered."

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent>
        <form onSubmit={submit} className="grid min-w-0 gap-5">
          <DialogHeader>
            <DialogTitle className="leading-snug [overflow-wrap:anywhere]">{replacing ? `Replace ${replacing}` : "New secret"}</DialogTitle>
            <DialogDescription>{replacing ? overwrites : description}</DialogDescription>
          </DialogHeader>
          {replacing ? null : (
            <Field
              label="Name"
              htmlFor={`${id}-name`}
              hint={replaces ? `${name} is already saved. Saving replaces its value. ${overwrites}` : undefined}
              error={exists && !canReplace ? `${name} is already saved. Delete it first to change its value.` : undefined}
            >
              <Input
                name="secret-name"
                value={typed}
                onChange={(event) => setTyped(event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_"))}
                placeholder="STRIPE_API_KEY"
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
              />
            </Field>
          )}
          <Field label="Value" htmlFor={field.id} hint="You can't see it here again after you save it." error={error}>
            <div className="relative">
              {value.includes("\n") ? (
                <Textarea {...field} autoFocus className="pr-12 font-mono" style={shown ? undefined : hidden} />
              ) : (
                <Input
                  {...field}
                  type={shown ? "text" : "password"}
                  autoFocus={replacing !== undefined}
                  onPaste={(event) => {
                    // An input drops the line breaks a private key needs.
                    const pasted = event.clipboardData.getData("text").trim()
                    if (!pasted.includes("\n")) return
                    event.preventDefault()
                    setValue(pasted)
                  }}
                  className="pr-12 font-mono"
                />
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="absolute right-1 top-1"
                aria-label={shown ? "Hide the value" : "Show the value"}
                onClick={() => setShown(!shown)}
              >
                {shown ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              </Button>
            </div>
          </Field>
          {isNew && <EarlierLookNote earlier={earlier} />}
          <EarlierSandboxesChoice earlier={usedBefore} include={include} onIncludeChange={setInclude} disabled={saving} />
          <DialogFooter className="gap-2 sm:space-x-0">
            <Button type="button" variant="outline" onClick={() => change(false)} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={!ready}>
              {saving ? "Saving…" : replacing || replaces ? "Replace value" : "Create secret"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Saves the secrets in a pasted `.env` file and names each line it leaves out. */
export function ImportSecretsDialog({ open, onOpenChange, saved, canReplace, earlier, save, refresh }: SecretDialogProps) {
  const id = React.useId()
  const file = React.useRef<HTMLInputElement>(null)
  const [text, setText] = React.useState("")
  const [fileError, setFileError] = React.useState<string>()
  const [saving, setSaving] = React.useState(false)
  // What this dialog has saved, by name: an edited value is saved again.
  const [done, setDone] = React.useState<Record<string, string>>({})
  const [failed, setFailed] = React.useState<Record<string, string>>({})

  const { rows, problems } = React.useMemo(() => parseEnvText(text), [text])
  const isDone = (row: { key: string; value: string }) => done[row.key] === row.value
  const pending = rows.filter((row) => !isDone(row) && (canReplace || !saved.has(row.key)))
  const usedBefore = (earlier.names ?? []).filter(({ name }) => !saved.has(name) && pending.some((row) => row.key === name))
  const [include, setInclude] = useConsent([open, pending.map(({ key, value }) => [key, value]), usedBefore], saving)
  const hasNew = pending.some((row) => !saved.has(row.key))
  const ready = pending.length > 0 && !saving && !(hasNew && !earlier.names && earlier.failed === undefined)
  const lines = [...rows, ...problems].sort((a, b) => a.lineNumber - b.lineNumber)

  const edit = (next: string) => {
    setText(next)
    setFailed({})
    setFileError(undefined)
  }

  const close = () => {
    if (saving) return
    edit("")
    setDone({})
    setInclude(false)
    onOpenChange(false)
  }

  const readFile = async (chosen: File | undefined) => {
    if (!chosen) return
    if (chosen.size > MAX_IMPORT_FILE_BYTES) {
      setFileError(`${chosen.name} is larger than ${MAX_IMPORT_FILE_BYTES / 1024} KB.`)
      return
    }
    try {
      edit(await chosen.text())
    } catch {
      setFileError(`${chosen.name} could not be read.`)
    }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!ready) return
    setSaving(true)
    setFailed({})
    // Rows this page may not save, because the name is taken.
    let left = rows.length - pending.length - rows.filter(isDone).length
    // One at a time, so a refusal names the secret it belongs to.
    for (const row of pending) {
      try {
        await save(row.key, row.value, include && usedBefore.some(({ name }) => name === row.key))
        setDone((current) => ({ ...current, [row.key]: row.value }))
      } catch (failure) {
        left++
        setFailed((current) => ({ ...current, [row.key]: messageOf(failure) }))
      }
    }
    await refresh()
    setSaving(false)
    // Stay open while a line still needs its owner.
    if (left || problems.length) return
    setText("")
    setDone({})
    setInclude(false)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <form onSubmit={submit} className="grid min-w-0 gap-5">
          <DialogHeader>
            <DialogTitle>Import a .env file</DialogTitle>
            <DialogDescription>Each NAME=value line becomes a secret.</DialogDescription>
          </DialogHeader>
          <Field
            label="File contents"
            htmlFor={`${id}-text`}
            error={fileError}
            aside={
              <>
                <input
                  ref={file}
                  type="file"
                  className="hidden"
                  aria-label="Choose a .env file"
                  onChange={(event) => {
                    void readFile(event.target.files?.[0])
                    event.target.value = ""
                  }}
                />
                <Button type="button" variant="outline" disabled={saving} onClick={() => file.current?.click()}>Choose a file</Button>
              </>
            }
          >
            <Textarea
              value={text}
              onChange={(event) => edit(event.target.value)}
              placeholder={"STRIPE_API_KEY=sk_test_…\nDATABASE_URL=postgres://…"}
              disabled={saving}
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
            />
          </Field>
          {lines.length > 0 && (
            <ul aria-label="What will be imported" className="divide-y divide-border text-sm">
              {lines.map((line) => {
                if (!("key" in line))
                  return <li key={line.lineNumber} className="py-2 text-[var(--surface-danger-text)] [overflow-wrap:anywhere]">Line {line.lineNumber} {line.message}.</li>
                const exists = saved.has(line.key)
                return (
                  <li key={line.lineNumber} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
                    <span className="min-w-0 font-mono [overflow-wrap:anywhere]">{line.key}</span>
                    {isDone(line) ? (
                      <span className="inline-flex items-center gap-1.5 text-[var(--surface-success-text)]"><Check className="size-4" aria-hidden />Saved</span>
                    ) : failed[line.key] ? (
                      <span className="text-[var(--surface-danger-text)] [overflow-wrap:anywhere]">{failed[line.key]}</span>
                    ) : exists ? (
                      <span className="text-[var(--surface-warning-text)]">{canReplace ? "Replaces the saved value" : "Already saved. Delete it first to change it"}</span>
                    ) : line.note ? (
                      <span className="text-muted-foreground">{line.note}</span>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          )}
          {hasNew && <EarlierLookNote earlier={earlier} />}
          <EarlierSandboxesChoice earlier={usedBefore} include={include} onIncludeChange={setInclude} disabled={saving} />
          <DialogFooter className="gap-2 sm:space-x-0">
            <Button type="button" variant="outline" onClick={close} disabled={saving}>{Object.keys(done).length ? "Done" : "Cancel"}</Button>
            <Button type="submit" disabled={!ready}>
              {saving ? "Importing…" : pending.length ? `Import ${pending.length} secret${pending.length === 1 ? "" : "s"}` : "Import"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
