import { test, expect } from 'playwright/test'
import { assertStoryHealthy, openStory, waitForDiffRender } from './story-ready.mjs'

test.afterEach(async ({ page }) => {
  await assertStoryHealthy(page)
})

const themes = ['dark', 'light']
const viewports = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
}

const flows = [
  {
    // The Graph view draws the trace's agents as a spawn tree, and selecting one opens the same drawer as the Timeline.
    name: 'run-graph-view',
    story: 'run-traceworkspace--timeline-and-graph',
    act: async (page) => {
      if (await page.getByRole('radio', { name: 'Graph', exact: true }).getAttribute('aria-checked') !== 'true') await page.getByRole('radio', { name: 'Graph', exact: true }).click()
      // Agent cards only: the tree also draws a frame node around a parent's packed workers.
      const cards = page.locator('.react-flow__node-agent, .react-flow__node-liveAgent, .ag-phone-select')
      await expect(cards).toHaveCount(5)
      await cards.filter({ hasText: 'verifier' }).click()
      await expect(page.getByLabel('verifier conversation', { exact: true })).toBeVisible()
    },
  },
  {
    // Fit view reveals all 95 workers and their manager header without overlap or an empty Files pane.
    name: 'run-graph-factory',
    story: 'run-traceworkspace--factory-run',
    act: async (page) => {
      if (await page.getByRole('radio', { name: 'Graph', exact: true }).getAttribute('aria-checked') !== 'true') await page.getByRole('radio', { name: 'Graph', exact: true }).click()
      await expect(page.locator('.agent-graph[data-layout="ready"], .agent-graph[data-layout="list"]')).toBeVisible()
      const cards = page.locator('.react-flow__node-agent, .react-flow__node-liveAgent, .ag-phone-select')
      await expect(page.getByLabel('Run status')).toContainText('96 agents')
      expect(await cards.count()).toBeLessThan(96)
      await expect(page.getByRole('region', { name: 'Code at the cursor' })).toHaveCount(0)
      if (await page.locator('[data-layout="list"]').count()) {
        const seen = new Set()
        for (let n = 0; n < 4; n++) {
          for (const id of await cards.evaluateAll(nodes => nodes.map(node => node.dataset.agentId))) seen.add(id)
          if (n < 3) await page.getByRole('button', { name: 'Next', exact: true }).click()
        }
        expect(seen.size).toBe(96)
        for (let n = 0; n < 3; n++) await page.getByRole('button', { name: 'Previous', exact: true }).click()
        return
      }
      await page.getByRole('button', { name: 'Fit View', exact: true }).click()
      await expect(cards).toHaveCount(96)
      await expect.poll(() => page.evaluate(() => {
        const pane = document.querySelector('.agent-graph').getBoundingClientRect()
        return [...document.querySelectorAll('.react-flow__node-agent, .react-flow__node-liveAgent')].filter((card) => {
          const r = card.getBoundingClientRect()
          return r.width === 0 || r.left < pane.left - 1 || r.right > pane.right + 1 || r.top < pane.top - 1 || r.bottom > pane.bottom + 1
        }).length
      })).toBe(0)
      const root = await cards.filter({ hasText: 'root' }).first().boundingBox()
      const frame = await page.locator('.react-flow__node-agentFrame').first().boundingBox()
      const workersTop = await cards.evaluateAll(nodes => Math.min(...nodes.filter(node => !node.classList.contains('ag-frame-owner')).map(node => node.getBoundingClientRect().top)))
      expect(root.y).toBeGreaterThanOrEqual(frame.y)
      expect(root.y + root.height).toBeLessThanOrEqual(workersTop)
      await expect(page.locator('.ag-frame-owner')).toHaveCount(1)
    },
  },
  {
    name: 'dashboard-action-menu',
    story: 'dashboard-sandboxcard--running',
    act: async (page) => {
      await page.getByRole('button', { name: 'Sandbox options' }).click()
      await expect(page.getByRole('menuitem', { name: 'Stop Sandbox' })).toBeVisible()
    },
  },
  {
    name: 'session-selection',
    story: 'workspace-sessionsidebar--interactive',
    act: async (page) => {
      await page.getByRole('textbox', { name: 'Search sessions' }).fill('Auth token')
      const session = page.getByRole('button', { name: /Auth token refresh/ })
      await session.click()
      await expect(session).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('button', { name: /File ingestion pipeline/ })).toHaveCount(0)
    },
  },
  {
    name: 'artifact-diff',
    story: 'workbench-sandboxartifactpane--default',
    act: async (page) => {
      const diff = page.getByRole('tab', { name: 'Diff' })
      await diff.click()
      await expect(diff).toHaveAttribute('aria-selected', 'true')
      await waitForDiffRender(page, 'RetryOptions')
    },
  },
  {
    name: 'integration-disconnect',
    story: 'integrations-integrationspanel--default',
    act: async (page) => {
      await page.getByTestId('integration-search').fill('Slack')
      await page.getByTestId('integration-slack').click()
      await page.getByRole('button', { name: 'More actions for Slack' }).click()
      await page.getByTestId('disconnect-slack').click()
      await expect(page.getByRole('dialog', { name: 'Disconnect Slack?' })).toBeVisible()
    },
  },
]

for (const flow of flows) {
  for (const theme of themes) {
    for (const [viewportName, viewport] of Object.entries(viewports)) {
      test(`${flow.name} ${theme} ${viewportName}`, async ({ page, baseURL }) => {
        await openStory(page, flow.story, theme, viewport, baseURL)
        await flow.act(page)
        await expect(page).toHaveScreenshot(`${flow.name}-${theme}-${viewportName}.png`, {
          fullPage: false,
        })
      })
    }
  }
}

for (const [viewportName, viewport] of Object.entries(viewports)) {
  test(`snapshot actions stay in view and address the full snapshot ID ${viewportName}`, async ({ page, baseURL }) => {
    await openStory(page, 'dashboard-snapshotlist--restore-point-history', 'light', viewport, baseURL)
    const row = page.getByRole('row').filter({ hasText: 'snap-8c29f0' })
    const restore = row.getByRole('button', { name: 'Restore', exact: true })
    const publish = row.getByRole('button', { name: 'Save as template' })
    // Click would scroll a clipped action into view and hide the regression.
    await expect(restore).toBeInViewport({ ratio: 1 })
    await expect(publish).toBeInViewport({ ratio: 1 })
    await expect(row).toContainText('Uploaded')
    await expect(page.getByRole('row').filter({ hasText: 'snap-4a11b7' })).toContainText('Upload failed')
    await expect(page.getByRole('row').filter({ hasText: 'snap-5f144e' })).toContainText('Upload status unavailable')
    await restore.click()
    await expect(page.getByText('Restore requested for snap-8c29f0-a8e4')).toBeVisible()
    await publish.click()
    await expect(page.getByText('Template requested for snap-8c29f0-a8e4')).toBeVisible()
    await page.getByRole('button', { name: 'Create snapshot' }).click()
    await page.getByRole('button', { name: 'Create', exact: true }).click()
    await expect(page.getByText('Upload pending')).toBeVisible()
  })
}

// Real layout geometry: the mobile header spans the viewport and the desktop
// layout reserves no header row at all; collapsing the rail widens the content.
for (const theme of themes) {
  for (const [viewportName, viewport] of Object.entries(viewports)) {
    test(`dashboard-header-bounds ${theme} ${viewportName}`, async ({ page, baseURL }) => {
      await openStory(page, 'dashboard-dashboardlayout--labeled-rail', theme, viewport, baseURL)
      await page.evaluate((mode) => document.documentElement.classList.toggle('dark', mode === 'dark'), theme)
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      // CSS, not role: the open drawer marks the page behind it aria-hidden.
      const header = page.locator('nav[aria-label="Mobile navigation"]')
      const main = page.locator('main')
      const measure = async () => {
        const bounds = await header.boundingBox()
        expect(bounds.x).toBe(0)
        expect(bounds.x + bounds.width).toBe(viewport.width)
      }
      await test.info().attach('header geometry', { body: await page.screenshot(), contentType: 'image/png' })
      // Anchor and scrollIntoView targets must land below the fixed mobile bar.
      const scrollPadding = viewportName === 'desktop' ? 'auto' : `${(await header.boundingBox())?.height}px`
      await expect(page.locator('html')).toHaveCSS('scroll-padding-top', scrollPadding)
      if (viewportName === 'desktop') {
        await expect(header).toBeHidden()
        const before = await main.boundingBox()
        expect(before.y).toBe(0)
        expect(before.x + before.width).toBe(viewport.width)
        await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click()
        await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible()
        await expect.poll(async () => (await main.boundingBox()).x).toBeLessThan(before.x)
        const after = await main.boundingBox()
        expect(after.y).toBe(0)
        expect(after.x + after.width).toBe(viewport.width)
      } else {
        await measure()
        await page.getByRole('button', { name: 'Open menu', exact: true }).click()
        await expect(page.getByRole('link', { name: 'Workspaces', exact: true })).toBeVisible()
        await measure()
      }
    })
  }
}

const recordingTest = test.extend({ video: 'on' })

const tabNavigation = [['Home', 'Code'], ['ArrowLeft', 'Changes'], ['ArrowLeft', 'Preview'],
  ['ArrowLeft', 'Code'], ['End', 'Changes'], ['ArrowRight', 'Code'], ['ArrowRight', 'Preview'],
  ['ArrowRight', 'Changes'], ['Home', 'Code'], ['End', 'Changes']]

const readAncestorScroll = host => host.evaluate(element => {
  const ancestors = []
  for (let node = element.parentElement; node; node = node.parentElement) ancestors.push({ x: node.scrollLeft, y: node.scrollTop })
  return { windowX: scrollX, windowY: scrollY, ancestors }
})

function expectLocalFocusClearance(bounds) {
  expect(bounds.paddingLeft).toBeGreaterThan(0)
  expect(bounds.paddingRight).toBeGreaterThan(0)
  expect(bounds.left - bounds.paddingLeft, 'Focused tab halo must fit inside the local scrollport').toBeGreaterThanOrEqual(bounds.hostLeft - 1)
  expect(bounds.right + bounds.paddingRight, 'Focused tab halo must fit inside the local scrollport').toBeLessThanOrEqual(bounds.hostRight + 1)
}

for (const theme of themes) {
  recordingTest(`workbench tab feedback and alignment ${theme}`, async ({ page, baseURL }) => {
    await openStory(page, 'workbench-pilltabs--switch-views', theme, viewports.desktop, baseURL)
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    const tabs = page.getByRole('tablist', { name: 'Workbench view' })
    const preview = tabs.getByRole('tab', { name: 'Preview' })
    const fill = () => preview.evaluate(tab => getComputedStyle(tab).backgroundColor)
    const indicator = tabs.locator(':scope > [aria-hidden]')
    await expect(indicator).toHaveCSS('transition-property', 'none')
    const rest = await fill()
    const before = await preview.boundingBox()
    await preview.hover()
    const hover = await fill()
    await page.mouse.down()
    const pressed = await fill()
    await page.mouse.up()
    expect(new Set([rest, hover, pressed]).size).toBe(3)
    await expect(preview).toHaveAttribute('aria-selected', 'true')
    expect(await preview.boundingBox()).toEqual(before)
    await page.keyboard.press('End')
    const changes = tabs.getByRole('tab', { name: 'Changes' })
    await expect(changes).toBeFocused()
    await expect(changes).toHaveAttribute('aria-selected', 'true')
    // A late label resize moves the active tab without changing the rail width.
    await tabs.evaluate(rail => { rail.style.width = '420px' })
    await preview.evaluate(tab => { tab.style.paddingLeft = '32px' })
    await expect.poll(async () => {
      const selected = await changes.boundingBox()
      const thumb = await indicator.boundingBox()
      return Math.abs(selected.x - thumb.x) + Math.abs(selected.width - thumb.width)
    }).toBeLessThan(0.5)
  })
}

for (const [viewportName, viewport] of Object.entries(viewports)) {
  recordingTest.describe(`pill-tabs-overflow ${viewportName}`, () => {
    recordingTest.use({ hasTouch: viewportName === 'mobile', isMobile: viewportName === 'mobile' })
    for (const theme of themes) {
      for (const reducedMotion of ['no-preference', 'reduce']) {
        recordingTest(`${theme} ${reducedMotion}`, async ({ page, baseURL }) => {
          await openStory(page, 'workbench-pilltabs--switch-views', theme, viewport, baseURL)
          await page.emulateMedia({ colorScheme: theme, reducedMotion })
          expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))
            .toBe(reducedMotion === 'reduce')
          const host = page.getByTestId('pill-tabs-fixture')
          // The existing story is embedded in the same kind of local scrollport as a phone review pane.
          await host.evaluate(element => { element.style.width = '132px'; element.style.overflowX = 'auto' })
          await host.scrollIntoViewIfNeeded()
          const tabs = host.getByRole('tablist', { name: 'Workbench view' })
          const scrollState = () => readAncestorScroll(host)
          const before = await scrollState()
          if (viewportName === 'mobile') {
            const box = await host.boundingBox()
            const tabBox = await tabs.boundingBox()
            const startX = box.x + box.width * .85, endX = box.x + box.width * .15, y = tabBox.y + tabBox.height / 2
            const cdp = await page.context().newCDPSession(page)
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: startX, y }] })
            for (let step = 1; step <= 12; step++) {
              await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: startX + (endX - startX) * step / 12, y }] })
              await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)))
            }
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
            await expect.poll(() => host.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
            await cdp.detach()
          }
          await tabs.getByRole('tab', { name: 'Code', exact: true }).focus()
          const observations = []
          for (const [key, name] of tabNavigation) {
            await page.keyboard.press(key)
            const tab = tabs.getByRole('tab', { name, exact: true })
            await expect(tab).toBeFocused()
            await expect(tab).toHaveAttribute('aria-selected', 'true')
            await expect(tabs.locator('[role="tab"][tabindex="0"]')).toHaveCount(1)
            await expect(tabs.locator('[role="tab"][aria-selected="true"]')).toHaveCount(1)
            await expect(tab).toHaveAttribute('tabindex', '0')
            await expect(tab).toBeInViewport({ ratio: 1 })
            const bounds = await tab.evaluate(element => {
              const tab = element.getBoundingClientRect()
              const host = element.closest('[data-testid="pill-tabs-fixture"]')
              const rect = host.getBoundingClientRect()
              const padding = getComputedStyle(element.closest('[role="tablist"]'))
              const focus = getComputedStyle(element)
              return { left: tab.left, right: tab.right, top: tab.top, bottom: tab.bottom,
                paddingLeft: Number.parseFloat(padding.paddingLeft), paddingRight: Number.parseFloat(padding.paddingRight),
                focusBoxShadow: focus.boxShadow, focusOutlineWidth: focus.outlineWidth, hostLeft: rect.left + host.clientLeft,
                hostRight: rect.left + host.clientLeft + host.clientWidth, hostTop: rect.top + host.clientTop,
                hostBottom: rect.top + host.clientTop + host.clientHeight, viewport: innerWidth, viewportHeight: innerHeight }
            })
            await recordingTest.info().attach(`focus clearance ${observations.length + 1} ${key}`, {
              body: Buffer.from(JSON.stringify({ key, name, before, after: await scrollState(), bounds }, null, 2)), contentType: 'application/json' })
            expectLocalFocusClearance(bounds)
            expect(bounds.left).toBeGreaterThanOrEqual(Math.max(0, bounds.hostLeft) - 1)
            expect(bounds.right).toBeLessThanOrEqual(Math.min(bounds.viewport, bounds.hostRight) + 1)
            expect(bounds.top).toBeGreaterThanOrEqual(Math.max(0, bounds.hostTop) - 1)
            expect(bounds.bottom).toBeLessThanOrEqual(Math.min(bounds.viewportHeight, bounds.hostBottom) + 1)
            await expect.poll(() => tabs.evaluate(element => {
              const active = element.querySelector('[aria-selected="true"]').getBoundingClientRect()
              const indicator = element.querySelector(':scope > [aria-hidden="true"]').getBoundingClientRect()
              return Math.max(Math.abs(active.left - indicator.left), Math.abs(active.width - indicator.width))
            })).toBeLessThan(2)
            const panel = host.getByRole('tabpanel')
            await expect(panel).toHaveAttribute('aria-labelledby', await tab.getAttribute('id'))
            await expect(tab).toHaveAttribute('aria-controls', await panel.getAttribute('id'))
            await expect(panel).toHaveText(`Showing ${name.toLowerCase()}`)
            expect(await scrollState(), 'Tab navigation must preserve ancestor reading positions').toEqual(before)
            expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
            observations.push({ key, name, bounds })
          }
          await recordingTest.info().attach('tab reachability', { body: Buffer.from(JSON.stringify({ theme, viewportName, reducedMotion, observations }, null, 2)), contentType: 'application/json' })
          await recordingTest.info().attach('final tab', { body: await page.screenshot(), contentType: 'image/png' })
        })

        recordingTest(`nested ${theme} ${reducedMotion}`, async ({ page, baseURL }) => {
          await openStory(page, 'workbench-pilltabs--switch-views', theme, viewport, baseURL)
          await page.emulateMedia({ colorScheme: theme, reducedMotion })
          expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))
            .toBe(reducedMotion === 'reduce')
          const host = page.getByTestId('pill-tabs-fixture')
          // This ancestor deliberately clips the local strip: qualify local reveal and preserve outer reading position.
          // Full viewport visibility remains independently required by the original eight cases above.
          await host.evaluate(element => {
            const outer = document.createElement('div')
            outer.dataset.nestedScrollFixture = ''
            Object.assign(outer.style, { width: '112px', height: '100px', overflow: 'auto' })
            const content = document.createElement('div')
            Object.assign(content.style, { width: '360px', height: '240px', padding: '40px 0 0 80px', boxSizing: 'border-box' })
            element.before(outer)
            outer.append(content)
            content.append(element)
            Object.assign(element.style, { width: '132px', overflowX: 'auto' })
            outer.scrollLeft = 100
            outer.scrollTop = 40
          })
          const outer = page.locator('[data-nested-scroll-fixture]')
          expect(await outer.evaluate(element => ({ x: element.scrollLeft, y: element.scrollTop }))).toEqual({ x: 100, y: 40 })
          const tabs = host.getByRole('tablist', { name: 'Workbench view' })
          await tabs.getByRole('tab', { name: 'Code', exact: true }).evaluate(element => element.focus({ preventScroll: true }))
          const before = await readAncestorScroll(host)
          const observations = []
          for (const [key, name] of tabNavigation) {
            await page.keyboard.press(key)
            const tab = tabs.getByRole('tab', { name, exact: true })
            const bounds = await tab.evaluate(element => {
              const tab = element.getBoundingClientRect()
              const host = element.closest('[data-testid="pill-tabs-fixture"]')
              const rect = host.getBoundingClientRect()
              const padding = getComputedStyle(element.closest('[role="tablist"]'))
              const focus = getComputedStyle(element)
              return { left: tab.left, right: tab.right, top: tab.top, bottom: tab.bottom,
                paddingLeft: Number.parseFloat(padding.paddingLeft), paddingRight: Number.parseFloat(padding.paddingRight),
                focusBoxShadow: focus.boxShadow, focusOutlineWidth: focus.outlineWidth,
                hostLeft: rect.left + host.clientLeft, hostRight: rect.left + host.clientLeft + host.clientWidth,
                hostTop: rect.top + host.clientTop, hostBottom: rect.top + host.clientTop + host.clientHeight }
            })
            const after = await readAncestorScroll(host)
            const observation = { assertionScope: 'ancestor-clipped local bounds only', key, name, before, after, bounds }
            observations.push(observation)
            await recordingTest.info().attach(`nested ${observations.length} ${key}`, {
              body: Buffer.from(JSON.stringify(observation, null, 2)), contentType: 'application/json' })
            expect(after, 'Nested tabs must preserve ancestor reading positions on both axes').toEqual(before)
            await expect(tab).toBeFocused()
            await expect(tab).toHaveAttribute('aria-selected', 'true')
            await expect(tabs.locator('[role="tab"][tabindex="0"]')).toHaveCount(1)
            await expect(tabs.locator('[role="tab"][aria-selected="true"]')).toHaveCount(1)
            await expect(tab).toHaveAttribute('tabindex', '0')
            expectLocalFocusClearance(bounds)
            expect(bounds.left).toBeGreaterThanOrEqual(bounds.hostLeft - 1)
            expect(bounds.right).toBeLessThanOrEqual(bounds.hostRight + 1)
            expect(bounds.top).toBeGreaterThanOrEqual(bounds.hostTop - 1)
            expect(bounds.bottom).toBeLessThanOrEqual(bounds.hostBottom + 1)
            await expect.poll(() => tabs.evaluate(element => {
              const active = element.querySelector('[aria-selected="true"]').getBoundingClientRect()
              const indicator = element.querySelector(':scope > [aria-hidden="true"]').getBoundingClientRect()
              return Math.max(Math.abs(active.left - indicator.left), Math.abs(active.width - indicator.width))
            })).toBeLessThan(2)
            const panel = host.getByRole('tabpanel')
            await expect(panel).toHaveAttribute('aria-labelledby', await tab.getAttribute('id'))
            await expect(tab).toHaveAttribute('aria-controls', await panel.getAttribute('id'))
            await expect(panel).toHaveText(`Showing ${name.toLowerCase()}`)
            expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
          }
          await recordingTest.info().attach('nested tab reachability', {
            body: Buffer.from(JSON.stringify({ theme, viewportName, reducedMotion, observations }, null, 2)), contentType: 'application/json' })
          await recordingTest.info().attach('nested final tab', { body: await page.screenshot(), contentType: 'image/png' })
        })
      }
    }
  })
}

// Exercise the real consumer: its own tabs row must scroll without translating
// the artifact header or active panel. No fixture-created scroll wrapper.
const artifactTabNavigation = [['Home', 'Code'], ['ArrowLeft', 'Ports'], ['ArrowLeft', 'Preview'],
  ['ArrowLeft', 'Diff'], ['ArrowLeft', 'Code'], ['End', 'Ports'], ['ArrowRight', 'Code'],
  ['ArrowRight', 'Diff'], ['ArrowRight', 'Preview'], ['ArrowRight', 'Ports'], ['Home', 'Code'], ['End', 'Ports']]

for (const [viewportName, viewport] of Object.entries(viewports)) {
  recordingTest.describe(`artifact-tabs-local-scroll ${viewportName}`, () => {
    recordingTest.use({ hasTouch: viewportName === 'mobile', isMobile: viewportName === 'mobile' })
    for (const theme of themes) {
      for (const reducedMotion of ['no-preference', 'reduce']) {
        recordingTest(`${theme} ${reducedMotion}`, async ({ page, baseURL }) => {
          // Mount the four self-contained views once. Check readiness on the pane the test will exercise.
          await openStory(page, 'workbench-sandboxartifactpane--default', theme, viewport, baseURL, {
            reducedMotion, args: 'terminal:!undefined',
          })
          const tabs = page.getByRole('tablist', { name: 'Artifact view' })
          const host = tabs.locator('..')
          const pane = host.locator('..')
          const panel = pane.getByRole('tabpanel')
          // Change only the embedding column width, never its overflow behavior.
          await pane.evaluate(element => { element.style.width = '300px' })
          await expect(tabs.getByRole('tab')).toHaveCount(4)
          await expect.poll(() => host.evaluate(element => element.scrollWidth - element.clientWidth)).toBeGreaterThan(0)
          const readPanePosition = () => pane.evaluate(element => {
            const rect = node => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom } }
            const ancestors = []
            for (let node = element; node; node = node.parentElement) ancestors.push({ x: node.scrollLeft, y: node.scrollTop })
            return { windowX: scrollX, windowY: scrollY, ancestors, root: rect(element),
              header: rect(element.firstElementChild), identity: { left: element.firstElementChild.firstElementChild.getBoundingClientRect().left,
                top: element.firstElementChild.firstElementChild.getBoundingClientRect().top, text: element.firstElementChild.firstElementChild.textContent },
              panel: rect(element.querySelector('[role="tabpanel"]')) }
          })
          await tabs.getByRole('tab', { name: 'Code', exact: true }).evaluate(element => element.focus({ preventScroll: true }))
          const before = await readPanePosition()
          const observations = []
          for (const [key, name] of artifactTabNavigation) {
            await page.keyboard.press(key)
            const tab = tabs.getByRole('tab', { name, exact: true })
            await expect(tab).toBeFocused()
            await expect(tab).toHaveAttribute('aria-selected', 'true')
            const bounds = await tab.evaluate(element => {
              const r = element.getBoundingClientRect(), host = element.closest('[role="tablist"]').parentElement
              const h = host.getBoundingClientRect(), padding = getComputedStyle(element.closest('[role="tablist"]'))
              const focus = getComputedStyle(element)
              return { left: r.left, right: r.right, top: r.top, bottom: r.bottom,
                paddingLeft: parseFloat(padding.paddingLeft), paddingRight: parseFloat(padding.paddingRight),
                focusBoxShadow: focus.boxShadow, focusOutlineWidth: focus.outlineWidth,
                hostLeft: h.left + host.clientLeft, hostRight: h.left + host.clientLeft + host.clientWidth,
                localScrollLeft: host.scrollLeft }
            })
            const observation = { key, name, before, after: await readPanePosition(), bounds }
            observations.push(observation)
            await recordingTest.info().attach(`artifact ${observations.length} ${key}`, {
              body: Buffer.from(JSON.stringify(observation, null, 2)), contentType: 'application/json' })
            expect(observation.after, 'Artifact tab navigation must preserve the header, panel and outer reading positions').toEqual(before)
            expectLocalFocusClearance(bounds)
            await expect(tab).toBeInViewport({ ratio: 1 })
            await expect(tabs.locator('[role="tab"][tabindex="0"]')).toHaveCount(1)
            await expect(tabs.locator('[role="tab"][aria-selected="true"]')).toHaveCount(1)
            await expect(panel).toHaveAttribute('aria-labelledby', await tab.getAttribute('id'))
            await expect(tab).toHaveAttribute('aria-controls', await panel.getAttribute('id'))
            await expect.poll(() => tabs.evaluate(element => {
              const active = element.querySelector('[aria-selected="true"]').getBoundingClientRect()
              const indicator = element.querySelector(':scope > [aria-hidden="true"]').getBoundingClientRect()
              return Math.max(Math.abs(active.left - indicator.left), Math.abs(active.width - indicator.width))
            })).toBeLessThan(2)
            if (name === 'Code') await expect(panel.locator('.sandbox-code-view-editor')).toContainText('RetryOptions')
            if (name === 'Diff') await waitForDiffRender(page, 'RetryOptions')
            if (name === 'Preview') await expect(panel.frameLocator('iframe').getByRole('heading', { name: 'Local preview fixture' })).toBeVisible()
            if (name === 'Ports') await expect(panel.getByRole('button', { name: /Copy public URL for port 3000:/ })).toBeVisible()
          }
          if (viewportName === 'mobile') {
            await tabs.getByRole('tab', { name: 'Code', exact: true }).evaluate(element => element.focus({ preventScroll: true }))
            await page.keyboard.press('Home')
            const box = await host.boundingBox(), tabBox = await tabs.boundingBox()
            const startX = box.x + box.width * .85, endX = box.x + box.width * .15, y = tabBox.y + tabBox.height / 2
            const cdp = await page.context().newCDPSession(page)
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: startX, y }] })
            for (let step = 1; step <= 12; step++) {
              await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: startX + (endX - startX) * step / 12, y }] })
              await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)))
            }
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
            await expect.poll(() => host.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
            expect(await readPanePosition()).toEqual(before)
            await cdp.detach()
            await tabs.getByRole('tab', { name: 'Ports', exact: true }).tap()
            await expect(tabs.getByRole('tab', { name: 'Ports', exact: true })).toHaveAttribute('aria-selected', 'true')
            await expect.poll(() => tabs.evaluate(element => {
              const active = element.querySelector('[aria-selected="true"]').getBoundingClientRect()
              const indicator = element.querySelector(':scope > [aria-hidden="true"]').getBoundingClientRect()
              return Math.max(Math.abs(active.left - indicator.left), Math.abs(active.width - indicator.width))
            })).toBeLessThan(2)
            expect(await readPanePosition()).toEqual(before)
          }
          await recordingTest.info().attach('artifact tab reachability', {
            body: Buffer.from(JSON.stringify({ theme, viewportName, reducedMotion, observations }, null, 2)), contentType: 'application/json' })
          await recordingTest.info().attach('artifact final tab', { body: await page.screenshot(), contentType: 'image/png' })
        })
      }
    }
  })
}
