import { fireEvent, render, screen } from "@testing-library/react"
import { expect, it, vi } from "vitest"
import { SnapshotList } from "./snapshot-list"

it("lets a caller report incomplete history without hiding Create or implying there are no snapshots", () => {
  const onCreate = vi.fn()
  const props = { snapshots: [], onCreate, onRestore: vi.fn() }
  const { rerender } = render(<SnapshotList {...props} />)
  expect(screen.getByText("No snapshots yet")).toBeVisible()
  rerender(<SnapshotList {...props} emptyState="History is incomplete" />)
  expect(screen.getByText("History is incomplete")).toBeVisible()
  rerender(<SnapshotList {...props} emptyState={null} />)
  expect(screen.queryByText("No snapshots yet")).not.toBeInTheDocument()
  expect(screen.queryByText("History is incomplete")).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Create snapshot" }))
  fireEvent.click(screen.getByRole("button", { name: "Create" }))
  expect(onCreate).toHaveBeenCalledTimes(1)
})
