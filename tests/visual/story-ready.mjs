import { expect } from 'playwright/test'

const guards = new WeakMap()

export async function assertStoryHealthy(page) {
  const state = guards.get(page)
  // The catalog inventory test does not open a rendered story.
  if (!state) return
  await expect(page.locator('.sb-errordisplay')).not.toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, 'Horizontal scrolling belongs inside the component').toBeLessThanOrEqual(1)
  expect(state.externalRequests, 'Story fixtures must be self-contained').toEqual([])
  expect(state.errors, 'Story runtime errors invalidate snapshots').toEqual([])
}

export async function openStory(page, id, theme, viewport, baseURL, { reducedMotion = 'reduce', args } = {}) {
  if (!guards.has(page)) {
    const origin = new URL(baseURL).origin
    const state = { errors: [], externalRequests: [] }
    guards.set(page, state)
    page.on('pageerror', (error) => state.errors.push(error.message))
    // The fixed clock logs timer exceptions instead of emitting pageerror.
    page.on('console', (message) => {
      if (message.type() === 'error') state.errors.push(message.text())
    })
    const context = page.context()
    // Request events include redirects and service workers that bypass routing.
    context.on('request', (request) => {
      const url = new URL(request.url())
      if (/^https?:$/.test(url.protocol) && url.origin !== origin) state.externalRequests.push(url.href)
    })
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (/^https?:$/.test(url.protocol) && url.origin !== origin) {
        return route.abort('blockedbyclient')
      }
      return route.continue()
    })
    await context.routeWebSocket('**/*', (socket) => {
      const url = new URL(socket.url())
      url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:'
      if (url.origin !== origin) {
        state.externalRequests.push(socket.url())
        return socket.close()
      }
      socket.connectToServer()
    })
  }
  // Keep Date stable while Storybook timers run; frozen timers can leave stories blank.
  await page.clock.setFixedTime(new Date('2026-09-23T12:00:00Z'))
  await page.setViewportSize(viewport)
  await page.emulateMedia({ colorScheme: theme, reducedMotion })

  const params = new URLSearchParams({
    id,
    viewMode: 'story',
    globals: `sandboxTheme:${theme}`,
  })
  if (/^workflows-agentgraph--(live-run-cards|burst)$/.test(id)) params.set('args', 'at:0')
  if (/^workflows-agentgraph-hub--(live|call-lifecycle)$/.test(id)) params.set('args', `at:${id.endsWith('--live') ? 6.9 : 3.8};loop:0`)
  if (args) params.set('args', args)
  await page.goto(`/iframe.html?${params}`, { waitUntil: 'load' })

  // Walk until the first visible element; the selector engine would inspect every cell in large tables.
  // Some full-screen stories paint inside a zero-size root child, and dialogs render in a portal.
  await page.waitForFunction(() => {
    const isVisible = (element) => {
      const rect = element.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility === 'visible'
    }
    const root = document.getElementById('storybook-root')
    if (root) {
      const elements = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT)
      while (elements.nextNode()) {
        if (isVisible(elements.currentNode)) return true
      }
    }
    return [...document.querySelectorAll('[role="dialog"]')].some(isVisible)
    // Poll on an interval, not requestAnimationFrame: a story can be fully painted while
    // rAF callbacks stall, and the rAF poll then never re-checks (the timed-out page
    // snapshot shows the rendered story).
  }, null, { timeout: 30_000, polling: 100 })
  await expect(page.locator('.sb-errordisplay')).not.toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-sandbox-ui', 'true')
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
  await expect(page.locator('html')).toHaveClass(new RegExp(`(?:^|\\s)${theme}(?:\\s|$)`))
  await expect(page.locator('html')).not.toHaveClass(new RegExp(`(?:^|\\s)${theme === 'dark' ? 'light' : 'dark'}(?:\\s|$)`))
  await page.waitForFunction(() => {
    const stylesheets = [...document.querySelectorAll('link[rel="stylesheet"]')]
    return stylesheets.length > 0 && stylesheets.every((link) => Boolean(link.sheet)) &&
      Boolean(getComputedStyle(document.documentElement).getPropertyValue('--duration-fast').trim())
  })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(() => Array.from(document.querySelectorAll('body img')).every((img) => {
    const rect = img.getBoundingClientRect()
    const visible = rect.top < innerHeight && rect.bottom > 0 && rect.left < innerWidth && rect.right > 0
    return !visible || (img.complete && img.naturalWidth > 0)
  }))
  // Lazy chunks (syntax highlighting, diff renderers) arrive after first paint; on a
  // busy host they can land after a stable screenshot unless the network is idle.
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  }))
  await assertStoryHealthy(page)
}

/** Code surfaces render plain text first and again once their grammar loads; wait until the markup holds still. */
export async function waitForCodeRender(page) {
  await page.waitForFunction(() => {
    const roots = [...document.querySelectorAll('[data-code-surface] diffs-container')].map((element) => element.shadowRoot)
    if (roots.length === 0 || roots.some((root) => !root?.textContent?.trim())) return false
    const markup = roots.map((root) => root.innerHTML).join('')
    const settled = window.__codeMarkup === markup
    window.__codeMarkup = markup
    return settled
  }, undefined, { polling: 400 })
  await page.evaluate(async () => {
    await document.fonts.load('400 13px "Geist Mono"')
    await document.fonts.ready
  })
}

export async function waitForDiffRender(page, expectedText) {
  await page.waitForFunction(
    (text) => document.querySelector('[data-testid="diff-view"] diffs-container')?.shadowRoot?.textContent?.includes(text),
    expectedText,
  )
  // The diff custom element mounts after the initial story font wait.
  await page.evaluate(async () => {
    await document.fonts.load('400 13px "Geist Mono"')
    await document.fonts.ready
  })
}
