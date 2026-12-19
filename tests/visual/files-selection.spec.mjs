import { expect, test } from "playwright/test"

test.use({ video: "on" })

test("selecting lines in the source reports them, and Preview | Source switches the mode", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1100, height: 700 })
  await page.goto("/iframe.html?id=workspace-workspacefilespane--selection-as-context-frame&viewMode=story")
  const readout = page.locator("[data-selection-readout]")
  await expect(readout).toHaveText("Nothing selected")
  const first = page.locator('[data-line="7"]').first()
  const last = page.locator('[data-line="9"]').first()
  await first.waitFor()
  const a = await first.boundingBox()
  const b = await last.boundingBox()
  // Drag from the start of line 7 to the end of line 9.
  await page.mouse.move(a.x + 4, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width - 40, b.y + b.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect(readout).toHaveText("claims/run-plan.md · lines 7-9 · edit")
  await page.waitForTimeout(800)
  await page.screenshot({ path: testInfo.outputPath("selected-lines.png") })
  // A click in the source collapses it.
  await page.mouse.click(a.x + Math.min(a.width / 2, 200), a.y + a.height / 2)
  await expect(readout).toHaveText("Nothing selected")
  await page.waitForTimeout(800)
  await page.getByRole("radio", { name: "Preview" }).click()
  await expect(page.locator("[data-primary-content]")).toHaveAttribute("data-preview-mode", "view")
  await expect(page.getByRole("radio", { name: "Source" })).toHaveAttribute("aria-checked", "false")
  await page.waitForTimeout(800)
  await page.screenshot({ path: testInfo.outputPath("preview-mode.png") })
})
