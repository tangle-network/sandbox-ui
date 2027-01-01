import { test, expect } from 'playwright/test'
import { assertStoryHealthy, openStory } from './story-ready.mjs'
import { AA_NORMAL, contrast } from '../../scripts/text-dim-surfaces.mjs'

const viewport = { width: 390, height: 844 }

function rgb(value) {
  const match = value.match(/^rgb\((\d+), (\d+), (\d+)\)$/)
  expect(match, `Expected an opaque browser color, received ${value}`).not.toBeNull()
  return match.slice(1).map(Number)
}

async function expectReadable(theme, label, locator) {
  const colors = await locator.evaluate((element) => {
    let plane = element
    while (plane && !getComputedStyle(plane).backgroundColor.startsWith('rgb(')) plane = plane.parentElement
    return { foreground: getComputedStyle(element).color, background: plane && getComputedStyle(plane).backgroundColor }
  })
  expect(contrast(rgb(colors.foreground), rgb(colors.background)), `${theme} ${label} on its rendered surface`).toBeGreaterThanOrEqual(AA_NORMAL)
}

test('blocks an unexpected WebSocket after a flow opens', async ({ page, baseURL }) => {
  await openStory(page, 'workspace-statusbanner--error', 'dark', viewport, baseURL)
  await page.evaluate(() => new Promise((resolve) => {
    const socket = new WebSocket('wss://visual-guard.invalid/capture')
    socket.addEventListener('close', resolve, { once: true })
  }))
  await page.screenshot()
  await expect(assertStoryHealthy(page)).rejects.toThrow('Story fixtures must be self-contained')
})

test('blocks an unexpected request after a flow opens', async ({ page, baseURL }) => {
  let externalCompleted = false
  await page.context().route('https://visual-guard.invalid/**', async (route) => {
    externalCompleted = true
    await route.fulfill({ body: 'unexpected service' })
  })
  await openStory(page, 'workspace-statusbanner--error', 'dark', viewport, baseURL)
  await page.evaluate(() => fetch('https://visual-guard.invalid/capture').catch(() => undefined))
  await page.screenshot()
  expect(externalCompleted).toBe(false)
  await expect(assertStoryHealthy(page)).rejects.toThrow('Story fixtures must be self-contained')
})

test('rejects document overflow introduced after a flow opens', async ({ page, baseURL }) => {
  await openStory(page, 'workspace-statusbanner--error', 'dark', viewport, baseURL)
  await page.evaluate(() => {
    const element = document.createElement('div')
    element.style.cssText = 'position:absolute;left:0;top:0;width:900px;height:1px'
    document.body.append(element)
  })
  await page.screenshot()
  await expect(assertStoryHealthy(page)).rejects.toThrow('Horizontal scrolling belongs inside the component')
})

for (const theme of ['light', 'dark']) {
  test(`keeps every sandbox status readable in ${theme} mode`, async ({ page, baseURL }) => {
    await openStory(page, 'dashboard-sandboxstatuspill--every-status', theme, { width: 1440, height: 900 }, baseURL)
    const statuses = ['Running', 'Failed', 'Provisioning', 'Creating', 'Stopped', 'Hibernating', 'Archived', 'Expired']
    for (const status of statuses) {
      const label = page.getByText(status, { exact: true })
      await expect(label).toBeVisible()
      await expectReadable(theme, status, label)
    }
    await assertStoryHealthy(page)
  })
}

test('rejects runtime errors recorded after a screenshot', async ({ page, baseURL }) => {
  await openStory(page, 'workspace-statusbanner--error', 'dark', viewport, baseURL)
  await page.screenshot()
  await Promise.all([
    page.waitForEvent('console', (message) => message.type() === 'error' && message.text().includes('capture-time failure')),
    page.evaluate(() => setTimeout(() => { throw new Error('capture-time failure') }, 0)),
  ])
  await expect(assertStoryHealthy(page)).rejects.toThrow('Story runtime errors invalidate snapshots')
})

test('rejects external requests reached through a same-origin redirect', async ({ page, baseURL }) => {
  await openStory(page, 'workspace-statusbanner--error', 'dark', viewport, baseURL)
  const target = new URL('/index.json', baseURL)
  target.hostname = 'localhost'
  await page.context().route('**/guard-redirect', (route) => route.fulfill({
    status: 302, headers: { Location: target.href },
  }))
  const requested = page.context().waitForEvent('request', (request) => request.url() === target.href)
  await page.evaluate(() => fetch('/guard-redirect').catch(() => undefined))
  await requested
  await page.screenshot()
  await expect(assertStoryHealthy(page)).rejects.toThrow('Story fixtures must be self-contained')
})

test('rejects external requests made by a service worker', async ({ page, baseURL }) => {
  await openStory(page, 'workspace-statusbanner--error', 'dark', viewport, baseURL)
  const target = new URL('/index.json', baseURL)
  target.hostname = 'localhost'
  await page.context().route('**/guard-sw.js', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `
      self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
      self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
      self.addEventListener('message', event => event.waitUntil(
        fetch(${JSON.stringify(target.href)}).catch(() => {}).then(() => event.source.postMessage('done'))
      ))
    `,
  }))
  const requested = page.context().waitForEvent('request', (request) => request.url() === target.href && Boolean(request.serviceWorker()))
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/guard-sw.js')
    await navigator.serviceWorker.ready
    await new Promise((resolve) => {
      if (navigator.serviceWorker.controller) resolve()
      else navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })
    })
    await new Promise((resolve) => {
      navigator.serviceWorker.addEventListener('message', resolve, { once: true })
      navigator.serviceWorker.controller.postMessage('fetch')
    })
  })
  await requested
  await page.screenshot()
  await expect(assertStoryHealthy(page)).rejects.toThrow('Story fixtures must be self-contained')
})

test('keeps an embedded app interactive and its toolbar usable on mobile', async ({ page, baseURL }) => {
  await openStory(page, 'workbench-embeddedappview--ready', 'dark', viewport, baseURL)
  const frame = page.frameLocator('iframe')
  await expect(frame.getByRole('heading', { name: 'Local preview fixture' })).toBeVisible()
  await frame.getByRole('button', { name: 'Test preview interaction' }).click()
  await expect(frame.locator('#result')).toHaveText('The preview button works.')
  const reload = page.getByRole('button', { name: 'Reload Reporting' })
  await reload.focus()
  await page.keyboard.press('Enter')
  await expect(frame.locator('#result')).toContainText('The frame loaded.')
  await expect(page.locator('iframe')).toHaveAttribute('sandbox', 'allow-scripts allow-forms')
  await expect(page.getByRole('link', { name: 'Open Reporting in new tab' })).toHaveAttribute('href', /preview-fixture/)
  await assertStoryHealthy(page)

  await openStory(page, 'workbench-embeddedappview--with-toolbar-actions', 'dark', viewport, baseURL)
  const toolbar = page.getByRole('heading', { name: 'Reporting' }).locator('..')
  const bounds = await toolbar.evaluate((element) => {
    const open = element.querySelector('[aria-label="Open Reporting in new tab"]')
    return {
      height: element.getBoundingClientRect().height,
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      openRight: open?.getBoundingClientRect().right,
      toolbarRight: element.getBoundingClientRect().right,
    }
  })
  expect(bounds.height).toBe(56)
  expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.clientWidth)
  expect(bounds.openRight).toBeLessThanOrEqual(bounds.toolbarRight)
  await assertStoryHealthy(page)
})

test('keeps the page still while a run\'s files reveal the open one', async ({ page, baseURL }) => {
  // On the run page the files sit below the waterfall, out of the first view; revealing the open file's tree row
  // scrolled the whole window to it (agent-record 0.90.0, 190 px three seconds after load).
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    document.head.append(Object.assign(document.createElement('style'), { textContent: '#storybook-root { padding-top: 150vh }' }))
  }))
  await openStory(page, 'run-retainedfiles--files', 'dark', { width: 1440, height: 900 }, baseURL)
  await expect(page.locator('[data-files] diffs-container')).toContainText('round_poly_in_place')
  await expect(page.getByRole('treeitem', { selected: true })).toHaveCount(1)
  expect(await page.evaluate(() => scrollY), 'A pane scrolls only itself').toBe(0)
})
