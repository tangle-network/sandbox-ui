import type { FlowSpan, FlowTrace } from "@tangle-network/charts"
import type { AgentMessage } from "../../../run"

/** A made-up team that writes a walking guide to an invented town, with the messages its agents send each other. */
export const teamStart = Date.parse("2026-11-04T10:00:00Z")
const MIN = 60_000

const people: [id: string, name: string, start: number, end: number, status: FlowSpan["status"], steps: string[]][] = [
  ["lead", "Lead", 0, 48, "done", ["Read brief.md", "Write outline.md", "Read routes.json", "Write guide.md"]],
  ["routes", "Plan the routes", 3, 30, "done", ["Read streets.geojson", "Bash python plan_routes.py", "Write routes.json", "Bash python plan_routes.py"]],
  ["maps", "Draw the maps", 5, 41, "done", ["Read routes.json", "Bash node draw-maps.mjs", "Write maps/harbour.svg", "Bash node draw-maps.mjs"]],
  ["history", "Write the stops", 5, 33, "done", ["Read archive/harbour.md", "Write stops.md", "Read archive/mill.md", "Edit stops.md"]],
  ["access", "Check step-free access", 8, 26, "done", ["Read routes.json", "Bash python check_slopes.py", "Write access.json"]],
  ["photos", "Choose the pictures", 9, 21, "failed", ["Read photos/index.json", "Bash node resize.mjs"]],
  ["facts", "Check every date", 22, 44, "done", ["Read stops.md", "Read archive/mill.md", "Write corrections.md"]],
]

export const teamTrace: FlowTrace = {
  totalMs: 48 * MIN, promptTokens: 0, completionTokens: 0,
  spans: people.flatMap(([id, name, start, end, status, steps]): FlowSpan[] => [
    { kind: "pipeline", id, name, parentId: id === "lead" ? undefined : "lead", startMs: start * MIN, endMs: end * MIN, status, detail: "glm-5.3",
      facts: status === "failed" ? [{ label: "Failure", value: "The picture index lists files that are not in the folder." }] : undefined },
    ...steps.map((step, index): FlowSpan => {
      const at = (start + 1 + (end - start - 2) * index / steps.length) * MIN
      return { kind: "tool", id: `${id}-${index}`, parentId: id, name: step, startMs: at, endMs: at + 2 * MIN, status: status === "failed" && index === steps.length - 1 ? "failed" : "done" }
    }),
  ]),
}

const said: [minute: number, from: string, to: string[], kind: string, text: string][] = [
  [3, "lead", ["routes"], "task", "Plan three walks through the old town. Each one starts at the harbour and takes under an hour."],
  [5, "lead", ["maps"], "task", "Draw one map per walk. Start as soon as the first route is saved."],
  [5, "lead", ["history"], "task", "Write two sentences for every stop, from the archive only."],
  [8, "lead", ["access"], "task", "Check every walk for steps and steep streets."],
  [9, "lead", ["photos"], "task", "Choose one picture per stop."],
  [12, "routes", ["maps", "history", "access"], "handoff", "The first two walks are saved in `routes.json`. The mill walk may still change."],
  [15, "access", ["routes"], "feedback", "The mill walk has **24 steps** at Weaver's Lane. Can it go round by the canal?"],
  [16.5, "routes", ["access"], "result", "Yes. The canal path adds four minutes and has no steps. I have changed it."],
  [17, "routes", ["maps"], "steer", "Redraw the mill walk: it now follows the canal."],
  [21, "photos", ["lead"], "failure", "I cannot finish. The picture index lists files that are not in the folder."],
  [22, "lead", ["facts"], "task", "Check every date in the stops against the archive."],
  [24, "maps", ["history"], "steer", "Stop 7 is now on the canal. Its old text describes the lane."],
  [26, "access", ["lead"], "result", "All three walks are step-free.\n\nThe steepest part is Harbour Street, at 1 in 18. The mill walk needs a note about the narrow bridge."],
  [28, "facts", ["history"], "feedback", "The mill opened in 1862, not 1826. The archive has a photograph of the opening."],
  [30, "history", ["facts"], "result", "Corrected. Thank you."],
  [33, "history", ["lead"], "result", "All nineteen stops are written and saved in `stops.md`."],
  [41, "maps", ["lead"], "result", "The three maps are finished."],
  [44, "facts", ["lead"], "result", "Every date now matches the archive."],
]

export const teamMessages: AgentMessage[] = said.map(([minute, from, to, kind, text], index) => ({
  id: `m${index}`, from, to, kind, text, at: teamStart + minute * MIN, arrivedAt: teamStart + minute * MIN + 4000,
}))
