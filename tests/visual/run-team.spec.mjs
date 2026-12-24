import { test, expect } from 'playwright/test'

const story = id => `/iframe.html?id=run-traceworkspace--${id}&viewMode=story&globals=sandboxTheme:dark`
const messages = page => page.getByRole('region', { name: 'Recorded messages' })
const layout = (page, name) => page.getByRole('radiogroup', { name: 'Graph layout' }).getByRole('radio', { name }).click()

test('one clock moves the messages, the wall and the graph together', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(story('team-messages'))
  await expect(messages(page).locator('article').first()).toContainText('The canal path adds four minutes')
  await expect(page.locator('[data-call-id="m7:access"]')).toBeAttached()

  await page.getByRole('slider', { name: 'Playback position' }).fill(String(10 * 60_000))
  await expect(messages(page).getByText('Messages', { exact: true })).toBeVisible()
  await expect(messages(page).locator('article')).toHaveCount(5)
  await expect(messages(page).locator('article').first()).toContainText('Choose one picture per stop.')
  await expect(page.locator('[data-call-id="m7:access"]')).toHaveCount(0)
  await layout(page, 'Grid')
  const wall = page.getByRole('region', { name: 'Fleet activity' })
  await expect(wall.locator('article')).toHaveCount(6)
  await expect(wall.locator('article').filter({ has: page.getByRole('button', { name: /^Choose the pictures/ }) })).toContainText('From Lead')
  // The guide's last checker had not started yet, on the wall or in the list.
  await expect(page.getByText('Check every date')).toHaveCount(0)
})

test('an agent opened on the graph shows its conversation and no card over the graph', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(story('team-messages'))
  await page.getByRole('button', { name: /^Draw the maps/ }).first().click()
  await expect(page.getByLabel('Draw the maps conversation', { exact: true })).toBeVisible()
  await expect(messages(page)).toHaveCount(0)
  await page.mouse.move(2, 2)
  await expect(page.locator('.ag-popover, [data-agent-metrics]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Close conversation' }).click()
  await expect(messages(page)).toBeVisible()
})

test('a replayed message stays lit at the fastest speed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(story('team-messages'))
  await page.getByRole('radio', { name: '60x', exact: true }).click()
  await page.getByRole('slider', { name: 'Playback position' }).fill(String(20 * 60_000))
  await page.evaluate(() => {
    const lit = window.__lit = {}
    const look = now => {
      for (const call of document.querySelectorAll('[data-held]')) (lit[call.dataset.callId] ??= { from: now }).to = now
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.waitForTimeout(3500)
  // The message took four seconds to arrive: 67 ms at this speed.
  const { from, to } = await page.evaluate(() => window.__lit['m9:lead'])
  expect(to - from).toBeGreaterThanOrEqual(600)
})
