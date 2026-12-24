import * as React from "react"
import type { Meta, StoryObj } from "@storybook/react"
import { NetworkWall, NetworkWallMini, type NetworkCheck, type NetworkPolicy, type NetworkRow } from "../../workbench"

const saved: NetworkPolicy = { mode: "strict", includeImplicitDomains: true, allowDomains: ["github.com"] }
const rows: NetworkRow[] = [
  { host: "git-scm.com", allowed: 0, rejected: 3 },
  { host: "mcp.exa.ai", allowed: 0, rejected: 1 },
  { host: "github.com", allowed: 370, rejected: 0 },
  { host: "api.github.com", allowed: 4, rejected: 0 },
  { host: "registry.npmjs.org", allowed: 4, rejected: 0 },
  { host: "api.provider.example", allowed: 2, rejected: 0, keyed: true },
]
const developer = new Set(["github.com", "api.github.com", "registry.npmjs.org"])
/** A story has no proxy to agree with, so exact names are enough. */
const covers: NetworkCheck = (policy, host) =>
  policy.mode === "open" ||
  (policy.mode === "strict" &&
    ((policy.includeImplicitDomains === true && developer.has(host)) || (policy.allowDomains ?? []).includes(host)))

const meta: Meta<typeof NetworkWall> = {
  title: "Workbench/NetworkWall",
  component: NetworkWall,
  parameters: { layout: "fullscreen" },
  args: { label: "git-history", covers, saved, rows, tangleRequests: 16, applies: "now" },
  render: function Render(args) {
    const [inForce, setInForce] = React.useState(args.saved)
    const [draft, setDraft] = React.useState(args.draft ?? args.saved)
    return (
      <div style={{ position: "relative", height: 560, background: "hsl(var(--card))", color: "hsl(var(--foreground))" }}>
        <NetworkWall
          {...args}
          saved={inForce}
          draft={draft}
          onDraftChange={setDraft}
          onDiscard={() => setDraft(inForce)}
          onApply={() => setInForce(draft)}
        />
      </div>
    )
  },
}

export default meta
type Story = StoryObj<typeof NetworkWall>

export const Strict: Story = {}

/** A drawn rule waits for Apply, and the sentence says what it will do. */
export const Drawn: Story = { args: { draft: { ...saved, allowDomains: ["github.com", "git-scm.com"] } } }

export const Failed: Story = {
  args: { ...Drawn.args, error: "The rules changed since this page was opened.", note: "Your team set this rule." },
}

export const Thumbnail: Story = {
  render: () => (
    <div style={{ width: 160, height: 100, margin: 24, background: "hsl(var(--card))" }}>
      <NetworkWallMini covers={covers} rows={rows} policy={saved} />
    </div>
  ),
}
