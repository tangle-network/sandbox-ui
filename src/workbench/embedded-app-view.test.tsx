import { fireEvent, render, screen } from "@testing-library/react"
import * as React from "react"
import { describe, expect, it } from "vitest"
import { EmbeddedAppView } from "./embedded-app-view"

function RemoveApp() {
  const [asking, setAsking] = React.useState(false)
  return asking ? <p>Remove this app?</p> : <button type="button" onClick={() => setAsking(true)}>Remove</button>
}

const app = (id: string) => ({ id, name: `App ${id}`, status: "ready" as const, previewUrl: `https://${id}.example.com/` })
const view = (id: string) => (
  <EmbeddedAppView app={app(id)} allowedOrigins={["https://one.example.com", "https://two.example.com"]} toolbarActions={<RemoveApp />} className="hidden md:block" />
)

describe("EmbeddedAppView", () => {
  it("closes the question about one app when another app is shown", () => {
    const { rerender } = render(view("one"))
    fireEvent.click(screen.getByRole("button", { name: "Remove" }))
    rerender(view("one"))
    expect(screen.getByText("Remove this app?")).toBeTruthy()

    rerender(view("two"))
    expect(screen.queryByText("Remove this app?")).toBeNull()
  })

  it("keeps the app at full height whatever display the caller sets", () => {
    render(view("one"))
    const frame = screen.getByTitle("App one", { selector: "iframe" })
    const column = frame.parentElement!.parentElement!
    expect(column.className).toContain("flex-col")
    expect(column.parentElement).toBe(screen.getByRole("region", { name: "App one app" }))
  })
})
