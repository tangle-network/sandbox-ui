import * as React from "react"
import type { Meta, StoryObj } from "@storybook/react"
import {
  NetworkWall,
  NetworkWallMini,
  type NetworkCheck,
  type NetworkPolicy,
  type NetworkRequest,
  type NetworkRow,
} from "../../workbench"

const saved: NetworkPolicy = { mode: "strict", includeImplicitDomains: true, allowDomains: ["raw.githubusercontent.com"] }
const developer = new Set(["github.com", "api.github.com", "pypi.org", "files.pythonhosted.org"])
/** A story has no proxy to agree with, so exact names are enough. */
const covers: NetworkCheck = (policy, host) =>
  policy.mode === "open" ||
  (policy.mode === "strict" &&
    ((policy.includeImplicitDomains === true && developer.has(host)) || (policy.allowDomains ?? []).includes(host)))

/** What one sandbox asked for in a minute, recorded from a real one: seconds from the start, host, answer. */
const recording: [number, string, number | "refused"][] = [
  [0, "tangle", 200],
  [2, "tangle", 200],
  [3.9, "github.com", 200],
  [4.2, "github.com", 200],
  [8.1, "api.open-meteo.com", "refused"],
  [12.7, "pypi.org", 200],
  [12.8, "files.pythonhosted.org", 200],
  [13, "files.pythonhosted.org", 200],
  [13.2, "pypi.org", 200],
  [13.4, "files.pythonhosted.org", 200],
  [13.6, "files.pythonhosted.org", 200],
  [17, "www.wikipedia.org", "refused"],
  [18.1, "api.open-meteo.com", "refused"],
  [19.3, "raw.githubusercontent.com", 200],
  [20.8, "api.github.com", 200],
  [21.4, "api.github.com", 404],
]
const LENGTH = 25
const read = (from: number, to: number, start: number): NetworkRequest[] =>
  recording
    .filter(([at]) => at >= from && at < to)
    .map(([at, host, answer]) => ({
      host,
      at: new Date(start + at * 1000).toISOString(),
      ...(host === "tangle" ? { tangle: true } : {}),
      ...(answer === "refused" ? { action: "reject" as const } : { action: "allow" as const, status: answer }),
    }))
    .reverse()
const requests = read(0, LENGTH, Date.parse("2026-09-23T11:59:30Z"))
const rows: NetworkRow[] = [
  { host: "api.open-meteo.com", allowed: 0, rejected: 2 },
  { host: "www.wikipedia.org", allowed: 0, rejected: 1 },
  { host: "files.pythonhosted.org", allowed: 14, rejected: 0 },
  { host: "pypi.org", allowed: 7, rejected: 0 },
  { host: "github.com", allowed: 2, rejected: 0 },
  { host: "api.github.com", allowed: 2, rejected: 0 },
  { host: "raw.githubusercontent.com", allowed: 1, rejected: 0 },
]

/** Plays the recording as an app reads it: every five seconds, what is new. */
function usePlayed(): NetworkRequest[] {
  const [played, setPlayed] = React.useState<NetworkRequest[]>([])
  React.useEffect(() => {
    let from = 0
    const timer = setInterval(() => {
      const to = from + 5
      const next = read(from, to, Date.now() - to * 1000)
      from = to % LENGTH
      setPlayed((before) => [...next, ...before].slice(0, 60))
    }, 5000)
    return () => clearInterval(timer)
  }, [])
  return played
}

function Wall(args: React.ComponentProps<typeof NetworkWall>) {
  const [inForce, setInForce] = React.useState(args.saved)
  const [draft, setDraft] = React.useState(args.draft ?? args.saved)
  return (
    <div style={{ position: "relative", height: 800, background: "hsl(var(--card))", color: "hsl(var(--foreground))" }}>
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
}

const meta: Meta<typeof NetworkWall> = {
  title: "Workbench/NetworkWall",
  component: NetworkWall,
  parameters: { layout: "fullscreen" },
  args: { label: "weather-notes", covers, saved, rows, requests, tangleRequests: 16, applies: "now" },
  render: (args) => <Wall {...args} />,
}

export default meta
type Story = StoryObj<typeof NetworkWall>

export const Strict: Story = {}

export const Open: Story = { args: { saved: { mode: "open" } } }

export const Blocked: Story = { args: { saved: { mode: "blocked", allowControlPlane: true } } }

/** Requests travel as they are read. A person who asks for less motion sees them join the list. */
export const Live: Story = {
  render: function Render(args) {
    const played = usePlayed()
    return <Wall {...args} requests={played} />
  },
}

/** A sandbox that has asked for nothing yet, or a host that keeps no single requests. */
export const Quiet: Story = { args: { rows: [], requests: [], tangleRequests: 0 } }

/** A drawn rule waits for Apply, and the sentence says what it will do. */
export const Drawn: Story = {
  args: { draft: { ...saved, allowDomains: ["raw.githubusercontent.com", "api.open-meteo.com"] } },
}

export const Failed: Story = {
  args: { ...Drawn.args, error: "The rules changed since this page was opened.", note: "Your team set this rule." },
}

export const ReadOnly: Story = { args: { readOnly: "Only an owner or admin of its team can change that." } }

const many: NetworkRow[] = [
  ...rows,
  ...["registry.npmjs.org", "crates.io", "static.crates.io", "deb.debian.org", "huggingface.co", "arxiv.org"].map((host, n) => ({ host, allowed: 9 - n, rejected: 0 })),
]
const open: NetworkPolicy = { mode: "open" }
const tiles: { name: string; policy: NetworkPolicy; rows: NetworkRow[] }[] = [
  { name: "No site", policy: open, rows: [] },
  { name: "One site", policy: open, rows: rows.slice(4, 5) },
  { name: "Three sites", policy: open, rows: rows.slice(2, 5) },
  { name: "One of three blocked", policy: saved, rows: rows.slice(1, 4) },
  { name: "Many sites, two blocked", policy: { ...saved, allowDomains: many.slice(2).map(({ host }) => host) }, rows: many },
  { name: "All blocked", policy: { mode: "blocked", allowControlPlane: true }, rows },
]

/** The tile an app shows for the network, from no site to many. */
export const Thumbnail: Story = {
  render: function Render() {
    const played = usePlayed()
    return (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24, padding: 24, color: "hsl(var(--foreground))" }}>
        {tiles.map(({ name, policy, rows }) => (
          <figure key={name} style={{ margin: 0, width: 144 }}>
            <div style={{ height: 90, borderRadius: 12, border: "1px solid hsl(var(--border))", background: "hsl(var(--card))" }}>
              <NetworkWallMini covers={covers} rows={rows} requests={played} policy={policy} />
            </div>
            <figcaption>{name}</figcaption>
          </figure>
        ))}
      </div>
    )
  },
}
