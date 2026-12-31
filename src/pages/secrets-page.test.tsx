import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import type { EarlierSandboxes } from "./earlier-sandboxes"
import { SecretsPage, type SecretsApiClient } from "./secrets-page"

const EARLIER: EarlierSandboxes[] = [
  { name: "STRIPE_API_KEY", sandboxes: 3, hosts: ["api.stripe.com"] },
  { name: "MAPS_KEY", sandboxes: 1, hosts: ["maps.example.com"] },
]

async function open(press: "New secret" | "Import .env", earlierSandboxes: () => Promise<EarlierSandboxes[]> = async () => EARLIER) {
  const createSecret = vi.fn<SecretsApiClient["createSecret"]>(async () => {})
  render(<SecretsPage apiClient={{ listSecrets: async () => [], createSecret, deleteSecret: async () => {}, earlierSandboxes }} />)
  const again = async () => {
    fireEvent.click(await screen.findByRole("button", { name: press }))
    return within(await screen.findByRole("dialog"))
  }
  return { createSecret, again, dialog: await again() }
}

type Queries = Awaited<ReturnType<typeof open>>["dialog"]
const set = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } })
const setName = (dialog: Queries, name: string) => set(dialog.getByRole("textbox", { name: "Name" }), name)
const setValue = (dialog: Queries, value: string) => set(dialog.getByLabelText("Value"), value)
const tick = async (dialog: Queries) => {
  fireEvent.click(await dialog.findByRole("checkbox"))
  expect(dialog.getByRole("checkbox")).toBeChecked()
}

describe("giving a new value to earlier sandboxes", () => {
  it("does not carry the consent for one name over to another", async () => {
    const { dialog, createSecret } = await open("New secret")
    setName(dialog, "STRIPE_API_KEY")
    setValue(dialog, "one")
    await tick(dialog)
    setName(dialog, "MAPS_KEY")
    expect(dialog.getByRole("checkbox")).not.toBeChecked()
    fireEvent.click(dialog.getByRole("button", { name: "Create secret" }))
    await waitFor(() => expect(createSecret).toHaveBeenCalledWith("MAPS_KEY", "one", undefined))
  })

  it("takes the consent back when the value changes, also when the old value returns", async () => {
    const { dialog, createSecret } = await open("New secret")
    setName(dialog, "STRIPE_API_KEY")
    setValue(dialog, "one")
    await tick(dialog)
    setValue(dialog, "two")
    expect(dialog.getByRole("checkbox")).not.toBeChecked()
    setValue(dialog, "one")
    expect(dialog.getByRole("checkbox")).not.toBeChecked()
    await tick(dialog)
    fireEvent.click(dialog.getByRole("button", { name: "Create secret" }))
    await waitFor(() => expect(createSecret).toHaveBeenCalledWith("STRIPE_API_KEY", "one", { earlierSandboxes: "update" }))
  })

  it("does not keep the consent when the dialog is closed and opened again", async () => {
    const { dialog, again } = await open("New secret")
    setName(dialog, "STRIPE_API_KEY")
    setValue(dialog, "one")
    await tick(dialog)
    fireEvent.click(dialog.getByRole("button", { name: "Cancel" }))
    const next = await again()
    setName(next, "STRIPE_API_KEY")
    setValue(next, "one")
    expect(await next.findByRole("checkbox")).not.toBeChecked()
  })

  it("does not give a name added to an import the consent for the others", async () => {
    const { dialog, createSecret } = await open("Import .env")
    const contents = dialog.getByRole("textbox", { name: "File contents" })
    set(contents, "STRIPE_API_KEY=1")
    await tick(dialog)
    set(contents, "STRIPE_API_KEY=1\nMAPS_KEY=2")
    expect(dialog.getByRole("checkbox")).not.toBeChecked()
    fireEvent.click(dialog.getByRole("button", { name: "Import 2 secrets" }))
    await waitFor(() => expect(createSecret).toHaveBeenCalledTimes(2))
    expect(createSecret).toHaveBeenCalledWith("STRIPE_API_KEY", "1", undefined)
    expect(createSecret).toHaveBeenCalledWith("MAPS_KEY", "2", undefined)
  })

  it("asks again for the lines that an import could not save", async () => {
    const { dialog, createSecret } = await open("Import .env")
    createSecret.mockImplementationOnce(async () => { throw new Error("Try later.") })
    set(dialog.getByRole("textbox", { name: "File contents" }), "STRIPE_API_KEY=1\nMAPS_KEY=2")
    await tick(dialog)
    fireEvent.click(dialog.getByRole("button", { name: "Import 2 secrets" }))
    expect(await dialog.findByRole("button", { name: "Import 1 secret" })).toBeEnabled()
    expect(createSecret).toHaveBeenLastCalledWith("MAPS_KEY", "2", { earlierSandboxes: "update" })
    expect(dialog.getByRole("checkbox")).not.toBeChecked()
  })

  it.each(["New secret", "Import .env"] as const)("waits until the page knows who used the name: %s", async (press) => {
    let answer!: (names: EarlierSandboxes[]) => void
    const { dialog, createSecret } = await open(press, () => new Promise((resolve) => { answer = resolve }))
    if (press === "New secret") {
      setName(dialog, "STRIPE_API_KEY")
      setValue(dialog, "one")
    } else set(dialog.getByRole("textbox", { name: "File contents" }), "STRIPE_API_KEY=one")
    const button = dialog.getByRole("button", { name: press === "New secret" ? "Create secret" : "Import 1 secret" })
    expect(button).toBeDisabled()
    expect(dialog.getByRole("status")).toHaveTextContent("Checking whether earlier sandboxes used this")
    fireEvent.submit(button.closest("form")!)
    expect(createSecret).not.toHaveBeenCalled()
    answer(EARLIER)
    expect(await dialog.findByRole("checkbox")).not.toBeChecked()
    expect(button).toBeEnabled()
  })

  it("asks when the app hands over the question while the dialog is open", async () => {
    const client: SecretsApiClient = { listSecrets: async () => [], createSecret: async () => {}, deleteSecret: async () => {} }
    const { rerender } = render(<SecretsPage apiClient={client} />)
    fireEvent.click(await screen.findByRole("button", { name: "New secret" }))
    const dialog = within(await screen.findByRole("dialog"))
    setName(dialog, "STRIPE_API_KEY")
    setValue(dialog, "one")
    expect(dialog.getByRole("button", { name: "Create secret" })).toBeEnabled()
    rerender(<SecretsPage apiClient={{ ...client, earlierSandboxes: async () => EARLIER }} />)
    expect(await dialog.findByRole("checkbox")).not.toBeChecked()
    expect(dialog.getByRole("button", { name: "Create secret" })).toBeEnabled()
  })

  it("says why it could not find out, and then gives the value to new sandboxes only", async () => {
    const { dialog, createSecret } = await open("New secret", async () => { throw new Error("The service is busy.") })
    setName(dialog, "STRIPE_API_KEY")
    setValue(dialog, "one")
    expect(await dialog.findByText("Only new sandboxes get this. Earlier ones couldn't be checked: The service is busy.")).toBeVisible()
    expect(dialog.queryByRole("checkbox")).toBeNull()
    fireEvent.click(dialog.getByRole("button", { name: "Create secret" }))
    await waitFor(() => expect(createSecret).toHaveBeenCalledWith("STRIPE_API_KEY", "one", undefined))
  })
})
