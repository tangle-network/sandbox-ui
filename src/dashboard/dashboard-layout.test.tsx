import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it, vi } from "vitest"
import { DashboardLayout } from "./dashboard-layout"

it("reaches a read notification with the arrow keys and says that it is read", async () => {
  const user = userEvent.setup()
  const onMarkRead = vi.fn()
  const at = "2026-10-04T06:00:00Z"
  render(
    <DashboardLayout
      navItems={[]}
      notifications={{
        items: [
          { id: "new", title: "Snapshot ready", message: "It can be restored.", read: false, createdAt: at },
          { id: "old", title: "Sandbox stopped", message: "It was idle.", read: true, createdAt: at },
        ],
        unreadCount: 1,
        onMarkRead,
      }}
    >
      <p>Page</p>
    </DashboardLayout>,
  )

  screen.getByRole("button", { name: "Notifications" }).focus()
  await user.keyboard("{Enter}")
  const menu = await screen.findByRole("menu", { name: "Notifications" })
  const unread = within(menu).getByRole("menuitem", { name: /^Snapshot ready/ })
  expect(unread).toHaveFocus()

  await user.keyboard("{ArrowDown}")
  const read = within(menu).getByText("Sandbox stopped").closest("[role=menuitem]")
  expect(read).toHaveFocus()
  expect(read).toHaveAccessibleName(/^Read\s*Sandbox stopped/)

  // Enter has nothing to do on it; on the unread one it still marks it as read.
  await user.keyboard("{Enter}")
  expect(onMarkRead).not.toHaveBeenCalled()
  expect(menu).toBeInTheDocument()
  await user.keyboard("{ArrowUp}{Enter}")
  expect(onMarkRead).toHaveBeenCalledExactlyOnceWith("new")
})
