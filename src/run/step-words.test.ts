import { describe, expect, it } from "vitest"
import type { FlowSpan } from "@tangle-network/charts"
import { messageRecipients, stepWords } from "./step-words"

const tool = (name: string, startMs = 0): FlowSpan => ({ kind: "tool", name, startMs, endMs: startMs + 10 })

describe("stepWords", () => {
  it("says what a tool does, however its name is spelled", () => {
    expect(stepWords(tool("Bash"), "running")).toBe("Running a command")
    expect(["WebSearch", "web_search", "mcp__browser__web_search"].map(name => stepWords(tool(name), "done"))).toEqual(Array(3).fill("Searched the web"))
    expect(stepWords({ kind: "model", name: "Model call" }, "running")).toBe("Thinking")
    expect(stepWords(tool("ToolSearch"), "running")).toBe("Using tool search")
  })

  it("says on what, when the step's name does", () => {
    expect(stepWords(tool("Bash python plan_routes.py"), "running")).toBe("Running python plan_routes.py")
    expect(stepWords(tool("Read brief.md"), "done")).toBe("Read brief.md")
  })

  it("keeps a step the host named itself", () => {
    expect(stepWords(tool("Compare both maps"), "running")).toBe("Started Compare both maps")
    expect(stepWords({ kind: "model", name: "plan" }, "done")).toBe("plan")
  })

  it("names who a message went to, only when the record has that message", () => {
    const spans = [tool("SendMessage", 1_000), tool("SendMessage", 60_000), tool("Bash", 1_000)]
    const found = messageRecipients(spans, () => "lead", [{ from: "lead", to: ["maps"], at: 5_001_000 }, { from: "maps", to: ["lead"], at: 5_060_000 }],
      5_000_000, id => ({ lead: "Lead", maps: "Draw the maps" })[id])
    expect(spans.map(span => stepWords(span, "running", found.get(span)))).toEqual(["Writing to Draw the maps", "Writing a message", "Running a command"])
  })
})
