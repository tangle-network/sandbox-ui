import { Button } from "@tangle-network/ui/primitives"
import type { Meta, StoryObj } from "@storybook/react"
import { ScreenWall, TerminalScreen, type ScreenGroup, type ScreenTile } from "../../workbench"

const svg = (body: string, ground = "#fff") =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="320" height="200"><rect width="320" height="200" fill="${ground}"/>${body}</svg>`)}`

const picture = (src: string) => <img src={src} alt="" decoding="async" />

const arrivals = picture(
  svg(
    `<rect x="92" y="34" width="118" height="140" fill="#fdefcf"/><path d="M12 84 40 90 70 80 92 86 104 130 126 146 160 156 196 138 210 88 250 78 308 86" fill="none" stroke="#d1502a" stroke-width="3"/><path d="M12 82 60 88 110 76 160 80 210 74 260 72 308 84" fill="none" stroke="#2166d6" stroke-width="3"/>`,
  ),
)
const rows = picture(
  svg(
    Array.from({ length: 8 }, (_, n) => `<rect x="54" y="${18 + n * 21}" width="${n < 6 ? 220 : 60}" height="9" rx="2" fill="${n < 6 ? "#2166d6" : "#dcdde6"}"/>`).join(""),
  ),
)
const map = picture(
  svg(
    `<path d="M0 140C70 60 130 190 200 92S300 60 320 30" fill="none" stroke="#36c08a" stroke-width="5"/><path d="M40 0C90 80 170 90 210 200" fill="none" stroke="#ff7a50" stroke-width="5"/><g fill="#fff"><circle cx="92" cy="118" r="6"/><circle cx="196" cy="98" r="6"/><circle cx="150" cy="116" r="6"/></g>`,
    "#12161f",
  ),
)
const page = (
  <iframe
    title="A page"
    srcDoc="<body style='margin:0;font:600 34px system-ui;padding:28px;background:#eef3ff'>2 min<p style='font:400 16px system-ui'>Airport, line A</p></body>"
  />
)
const terminal = (
  <TerminalScreen
    lines={[
      "$ cargo build --release",
      "    Updating crates.io index",
      " Downloading crates ...",
      "error: failed to download from static.crates.io",
    ]}
  />
)

const needs: ScreenTile[] = [
  {
    id: "arrivals",
    name: "Load last year's arrivals",
    detail: "Which feed should win? They differ for 11 days.",
    tone: "needs",
    href: "#arrivals",
    screen: arrivals,
    facts: ["2 h", "$0.84"],
    actions: (
      <>
        <Button variant="outline">Vehicle GPS</Button>
        <Button variant="outline">Station sensors</Button>
      </>
    ),
  },
  {
    id: "loader",
    name: "Port the loader to Rust",
    detail: "The build can't download its packages.",
    tone: "needs",
    href: "#loader",
    screen: terminal,
    facts: ["40 min", "$0.12"],
    actions: <Button>Allow it</Button>,
  },
]
const working: ScreenTile[] = [
  { id: "map", name: "Draw the live route map", detail: "Working for 22 min", tone: "active", href: "#map", screen: map, facts: ["22 min", "$0.92"] },
  { id: "schedules", name: "Import old schedules", detail: "Working for 3 h", tone: "active", href: "#schedules", screen: rows, facts: ["3 h", "$1.40"] },
  { id: "tests", name: "Fix the flaky map tests that only fail on the last Sunday of March", detail: "Running the suite 50 times", tone: "active", href: "#tests", screen: terminal, facts: ["8 min", "$0.05"] },
]
const finished: ScreenTile[] = [
  { id: "station", name: "Rebuild the station page", detail: "Finished 12 min ago", tone: "idle", href: "#station", screen: page, facts: ["1 h", "$0.33"] },
]
const groups: ScreenGroup[] = [
  { id: "needs", title: "2 need you", tiles: needs, large: true },
  { id: "working", title: "Working", count: working.length, tiles: working },
  { id: "finished", title: "Finished", count: finished.length, tiles: finished },
  {
    id: "stopped",
    title: "Stopped",
    count: 1,
    lines: true,
    tiles: [{ id: "old", name: "Try the old parser", detail: "Stopped 3 days ago", tone: "idle", href: "#old", facts: ["", "$0.02"] }],
  },
]

const meta = {
  title: "Workbench/ScreenWall",
  component: ScreenWall,
  parameters: { layout: "padded" },
  args: { groups, look: "screens" },
} satisfies Meta<typeof ScreenWall>
export default meta
type Story = StoryObj<typeof meta>

export const Screens: Story = {}
export const List: Story = { args: { look: "list" } }

/** Forty screens at once, the count the wall has to stay smooth with. */
export const Forty: Story = {
  args: {
    groups: [
      {
        id: "working",
        title: "Working",
        count: 40,
        tiles: Array.from({ length: 40 }, (_, n) => ({
          ...working[n % working.length],
          id: `tile-${n}`,
          href: `#tile-${n}`,
          screen: [map, rows, arrivals, terminal][n % 4],
        })),
      },
    ],
  },
}
