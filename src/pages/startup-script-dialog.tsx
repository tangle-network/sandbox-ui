"use client"

import * as React from "react"
import { flushSync } from "react-dom"
import { ChevronDown } from "lucide-react"
import {
  Button,
  Checkbox,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  SegmentedControl,
  Switch,
  Textarea,
} from "@tangle-network/ui/primitives"
import type { ScriptType, StartupScript, StartupScriptFormData } from "./startup-scripts-page"

/** What each language runs with; `custom` always runs with sh, whatever the script's first line says. */
const LANGUAGES: { value: ScriptType; label: string }[] = [
  { value: "bash", label: "Bash" },
  { value: "python", label: "Python" },
  { value: "node", label: "Node.js" },
  { value: "ruby", label: "Ruby" },
  { value: "custom", label: "sh" },
]

interface Example {
  name: string
  scriptType: ScriptType
  content: string
  /** A secret the script reads. An optional one is chosen only when it is saved. */
  secret?: { name: string; optional?: boolean }
  /** Text the person has to change before the script can work. */
  replace?: { text: string; message: string }
}

const EXAMPLES: Example[] = [
  {
    name: "Clone a repository",
    scriptType: "bash",
    content: `set -e

REPO="owner/name"

cd ~
# A private repository is read with GITHUB_TOKEN.
git -c credential.helper='!f() { echo username=x-access-token; echo "password=$GITHUB_TOKEN"; }; f' \\
  clone --depth 1 "https://github.com/$REPO.git"
cd "$(basename "$REPO")"

if [ -f package.json ]; then npm install; fi
if [ -f requirements.txt ]; then pip install -r requirements.txt; fi
`,
    secret: { name: "GITHUB_TOKEN", optional: true },
    replace: { text: "owner/name", message: "Put your repository in place of owner/name. A private one also needs a secret named GITHUB_TOKEN." },
  },
  {
    name: "Set up an SSH key",
    scriptType: "bash",
    content: `set -e

mkdir -p ~/.ssh
chmod 700 ~/.ssh
printf '%s\\n' "$SSH_PRIVATE_KEY" > ~/.ssh/id_ed25519
chmod 600 ~/.ssh/id_ed25519
ssh-keyscan github.com >> ~/.ssh/known_hosts
`,
    secret: { name: "SSH_PRIVATE_KEY" },
  },
  {
    name: "Install Python packages",
    scriptType: "bash",
    content: `set -e

pip install requests pandas
`,
  },
]

const BLANK: StartupScriptFormData = {
  name: "",
  description: "",
  scriptType: "bash",
  content: "",
  environments: [],
  minCpuCores: null,
  minRamGB: null,
  runOrder: 100,
  timeoutSeconds: 300,
  continueOnFailure: false,
  runAsRoot: false,
  injectSecrets: [],
  enabled: true,
}

/** Whether a setting under More options differs from a new script's. */
const hasOptions = (data: StartupScriptFormData) =>
  data.environments.length > 0 || data.minCpuCores !== null || data.minRamGB !== null || data.continueOnFailure || data.runAsRoot
  || data.runOrder !== BLANK.runOrder || data.timeoutSeconds !== BLANK.timeoutSeconds

interface Choice {
  id: string
  label: string
  note?: string
}

function Choices({ legend, hint, choices, chosen, onChange }: {
  legend: string
  hint: string
  choices: Choice[]
  chosen: string[]
  onChange: (chosen: string[]) => void
}) {
  const id = React.useId()
  return (
    <fieldset aria-describedby={`${id}-hint`} className="min-w-0 space-y-2 text-sm">
      <legend className="font-medium">{legend}</legend>
      <p id={`${id}-hint`} className="text-muted-foreground">{hint}</p>
      {choices.map((choice) => (
        <label key={choice.id} className="flex min-h-9 items-center gap-3">
          <Checkbox
            checked={chosen.includes(choice.id)}
            onCheckedChange={(checked) => onChange(checked === true ? [...chosen, choice.id] : chosen.filter((item) => item !== choice.id))}
          />
          <span className="min-w-0 font-mono [overflow-wrap:anywhere]">{choice.label}</span>
          {choice.note && <span className="text-[var(--surface-warning-text)]">{choice.note}</span>}
        </label>
      ))}
    </fieldset>
  )
}

function Option({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-6 text-sm">
      <span>
        <span className="font-medium">{label}</span>
        <span className="block text-muted-foreground">{hint}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  )
}

/** Writes a new startup script, or changes `script`. Mount it with a new `key` for each one. */
export function StartupScriptDialog({ open, onOpenChange, script, secrets, environments, save }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  script?: StartupScript
  /** Names of the saved secrets, or undefined when they could not be read. */
  secrets?: string[]
  environments: { id: string; name?: string }[]
  save: (data: StartupScriptFormData) => Promise<void>
}) {
  const id = React.useId()
  const [data, setData] = React.useState<StartupScriptFormData>(() => {
    if (!script) return BLANK
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...form } = script
    return { ...form, scriptType: form.scriptType ?? "bash" }
  })
  const [example, setExample] = React.useState<Example>()
  const [more, setMore] = React.useState(() => hasOptions(data))
  const [edited, setEdited] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState<string>()

  const set = (change: Partial<StartupScriptFormData>) => {
    setData((current) => ({ ...current, ...change }))
    setEdited(true)
  }

  const use = (next: Example) => {
    const { secret } = next
    setExample(next)
    setData({
      ...data,
      name: next.name,
      scriptType: next.scriptType,
      content: next.content,
      injectSecrets: secret && (!secret.optional || secrets?.includes(secret.name)) ? [secret.name] : [],
    })
  }

  const unfinished = example?.replace && data.content.includes(example.replace.text) ? example.replace.message : undefined
  // Picking an example must not replace something the person wrote.
  const untouched = !script && data.content === (example?.content ?? "")

  const change = (next: boolean) => {
    if (!saving) onOpenChange(next)
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving || unfinished || !data.name.trim() || !data.content.trim()) return
    const numbers = new FormData(event.currentTarget)
    const number = (name: string) => (numbers.get(name) ? Number(numbers.get(name)) : null)
    setSaving(true)
    setError(undefined)
    try {
      await save({
        ...data,
        name: data.name.trim(),
        minCpuCores: number("cpu"),
        minRamGB: number("memory"),
        runOrder: number("order") ?? BLANK.runOrder,
        timeoutSeconds: number("limit") ?? BLANK.timeoutSeconds,
      })
      onOpenChange(false)
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : "It could not be saved. Try again.")
    } finally {
      setSaving(false)
    }
  }

  // A click outside must not throw away a script someone is writing.
  const keep = (event: Event) => {
    if (edited) event.preventDefault()
  }

  const secretNames = [...new Set([...(secrets ?? []), ...data.injectSecrets])]
  const environmentIds = [...new Set([...environments.map((environment) => environment.id), ...data.environments])]

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto" onInteractOutside={keep} onEscapeKeyDown={keep}>
        <form
          onSubmit={submit}
          onChange={() => setEdited(true)}
          // The browser can only point at a wrong number that is on screen.
          onInvalidCapture={() => flushSync(() => setMore(true))}
          className="grid min-w-0 gap-5"
        >
          <DialogHeader>
            <DialogTitle className="leading-snug [overflow-wrap:anywhere]">{script ? `Edit ${script.name}` : "New startup script"}</DialogTitle>
            <DialogDescription>
              {script ? "Sandboxes you create from now on run the new version." : "It runs in every sandbox you create, before the agent starts."}
            </DialogDescription>
          </DialogHeader>
          {untouched && (
            <div role="group" aria-label="Examples" className="flex flex-wrap gap-2">
              {EXAMPLES.map((item) => (
                <Button key={item.name} type="button" variant="outline" size="sm" aria-pressed={item === example} className="aria-pressed:border-primary aria-pressed:bg-primary/10" onClick={() => use(item)}>
                  {item.name}
                </Button>
              ))}
            </div>
          )}
          <Field label="Name" htmlFor={`${id}-name`}>
            <Input value={data.name} onChange={(event) => set({ name: event.target.value })} maxLength={64} autoComplete="off" autoFocus={!script} />
          </Field>
          <Field label="Description" htmlFor={`${id}-description`}>
            <Input value={data.description} onChange={(event) => set({ description: event.target.value })} maxLength={256} placeholder="Optional" autoComplete="off" />
          </Field>
          <SegmentedControl
            aria-label="Language"
            fill
            value={data.scriptType}
            onValueChange={(scriptType) => set({ scriptType })}
            options={LANGUAGES.filter(({ value }) => value !== "custom" || script?.scriptType === "custom")}
          />
          <Field label="Script" htmlFor={`${id}-content`} hint={unfinished}>
            <Textarea
              value={data.content}
              onChange={(event) => set({ content: event.target.value })}
              rows={12}
              maxLength={65_536}
              spellCheck={false}
              autoCapitalize="off"
              className="resize-y font-mono"
            />
          </Field>
          {secretNames.length > 0 && (
            <Choices
              legend="Secrets it can read"
              hint="Each one is an environment variable in the script."
              choices={secretNames.map((name) => ({ id: name, label: name, note: secrets && !secrets.includes(name) ? "Not saved, so the script runs without it" : undefined }))}
              chosen={data.injectSecrets}
              onChange={(injectSecrets) => set({ injectSecrets })}
            />
          )}
          <Collapsible open={more} onOpenChange={setMore}>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="ghost" className="px-0 hover:bg-transparent data-[state=open]:[&>svg]:rotate-180">
                More options
                <ChevronDown className="size-4 transition-transform" aria-hidden />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent forceMount className="space-y-5 pt-3 data-[state=closed]:hidden">
              {(environmentIds.length > 1 || data.environments.length > 0) && (
                <Choices
                  legend="Environments"
                  hint="Choose none to run it in all of them."
                  choices={environmentIds.map((environment) => ({ id: environment, label: environments.find((item) => item.id === environment)?.name ?? environment }))}
                  chosen={data.environments}
                  onChange={(chosen) => set({ environments: chosen })}
                />
              )}
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Fewest CPU cores" htmlFor={`${id}-cpu`} hint="Smaller sandboxes skip the script.">
                  <Input name="cpu" type="number" defaultValue={data.minCpuCores ?? ""} placeholder="Any" min={0.5} step={0.5} />
                </Field>
                <Field label="Least memory (GB)" htmlFor={`${id}-memory`} hint="Smaller sandboxes skip the script.">
                  <Input name="memory" type="number" defaultValue={data.minRamGB ?? ""} placeholder="Any" min={1} step="any" />
                </Field>
                <Field label="Order" htmlFor={`${id}-order`} hint="Lower numbers run first.">
                  <Input name="order" type="number" defaultValue={data.runOrder} min={0} max={9999} required />
                </Field>
                <Field label="Time limit (seconds)" htmlFor={`${id}-limit`} hint="Up to 600.">
                  <Input name="limit" type="number" defaultValue={data.timeoutSeconds} min={5} max={600} required />
                </Field>
              </div>
              <Option
                label="Start the sandbox even if this fails"
                hint="Otherwise a failure stops the sandbox from starting."
                checked={data.continueOnFailure}
                onChange={(continueOnFailure) => set({ continueOnFailure })}
              />
              <Option
                label="Run as root"
                hint="Needed to install system packages."
                checked={data.runAsRoot}
                onChange={(runAsRoot) => set({ runAsRoot })}
              />
            </CollapsibleContent>
          </Collapsible>
          {error && <p role="alert" className="text-sm text-[var(--surface-danger-text)]">{error}</p>}
          <DialogFooter className="gap-2 sm:space-x-0">
            <Button type="button" variant="outline" disabled={saving} onClick={() => change(false)}>Cancel</Button>
            <Button type="submit" disabled={saving || Boolean(unfinished) || !data.name.trim() || !data.content.trim()}>
              {saving ? "Saving…" : script ? "Save changes" : "Create script"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
