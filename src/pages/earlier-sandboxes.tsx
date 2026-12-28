"use client"

import * as React from "react"
import { Checkbox } from "@tangle-network/ui/primitives"

/** Sandboxes that used a name until its secret was deleted, and every address they send it to. */
export interface EarlierSandboxes {
  name: string
  sandboxes: number
  hosts: string[]
}

const listed = (parts: React.ReactNode[]) =>
  parts.map((part, index) => (
    <React.Fragment key={index}>
      {index === 0 ? null : index === parts.length - 1 ? " and " : ", "}
      {part}
    </React.Fragment>
  ))

/** The first two addresses in words; the others are one press away. */
function Addresses({ hosts }: { hosts: string[] }) {
  const [all, setAll] = React.useState(false)
  const every = React.useRef<HTMLSpanElement>(null)
  // The pressed button is gone: the reader goes on where it stood.
  React.useEffect(() => {
    if (all) every.current?.focus()
  }, [all])
  if (all || hosts.length < 3) return <span ref={every} tabIndex={-1} className="outline-none">{listed(hosts)}</span>
  return listed([
    ...hosts.slice(0, 2),
    <button
      type="button"
      className="font-medium text-foreground underline underline-offset-2"
      onClick={() => setAll(true)}
    >
      {hosts.length - 2} more
    </button>,
  ])
}

/**
 * Says which sandboxes used the names about to be saved, and lets their owner
 * keep the new values from them. The sentence always says what saving does.
 */
export function EarlierSandboxesChoice({
  earlier, onlyNew, onOnlyNewChange, disabled,
}: {
  earlier: EarlierSandboxes[]
  onlyNew: boolean
  onOnlyNewChange: (onlyNew: boolean) => void
  disabled?: boolean
}) {
  if (!earlier.length) return null
  const many = earlier.length > 1
  return (
    <div className="grid gap-3 text-sm">
      <div role="status" className="grid gap-1 text-muted-foreground [overflow-wrap:anywhere]">
        {earlier.map(({ name, sandboxes, hosts }) => {
          const one = sandboxes === 1
          return (
            <p key={name}>
              {one ? "1 sandbox" : `${sandboxes} sandboxes`} used {many ? <span className="font-mono">{name}</span> : "this name"} before, for <Addresses hosts={hosts} />.{" "}
              {one ? "It" : "They"} {onlyNew ? (one ? "doesn't get" : "don't get") : one ? "gets" : "get"} the new value.
            </p>
          )
        })}
      </div>
      <label className="flex min-h-9 items-center gap-3">
        <Checkbox checked={onlyNew} disabled={disabled} onCheckedChange={(checked) => onOnlyNewChange(checked === true)} />
        Only for new sandboxes
      </label>
    </div>
  )
}
