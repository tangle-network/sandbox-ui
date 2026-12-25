import { readFileSync } from 'node:fs'
import { test, expect } from 'playwright/test'
import { assertStoryHealthy, openStory, waitForDiffRender } from './story-ready.mjs'

test.afterEach(async ({ page }) => {
  await assertStoryHealthy(page)
})

const index = JSON.parse(readFileSync(new URL('../../storybook-static/index.json', import.meta.url)))
const stories = Object.values(index.entries).filter((entry) => entry.type === 'story')
const viewports = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
}

// The parts most apps show, in both themes and at both widths. A new library version changes all of
// them at once, so there are few enough to look at one by one. Behaviour belongs in the other specs.
const pictures = {
  'pages-authpage--sign-in': async () => {},
  'dashboard-dashboardlayout--labeled-rail': async () => {},
  'workspace-sessionsidebar--quiet': async () => {},
  'run-traceworkspace--agent-drawer-open': (page) => expect(page.getByText('Submit result')).toBeVisible(),
  'workbench-changespane--many-files': (page) => waitForDiffRender(page, 'RetryOptions'),
  'workbench-embeddedappview--with-toolbar-actions': async (page) => {
    const preview = page.frameLocator('iframe')
    await expect(preview.getByRole('heading', { name: 'Local preview fixture' })).toBeVisible()
    await preview.locator('body').evaluate(async () => document.fonts.ready)
  },
  'workflows-workflowgraph--mixed': async (page) => {
    await expect(page.locator('.wf-graph')).toHaveAttribute('data-layout', 'ready')
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
  },
  'integrations-integrationspanel--default': async () => {},
}

for (const [id, ready] of Object.entries(pictures)) {
  for (const theme of ['light', 'dark']) {
    for (const [viewportName, viewport] of Object.entries(viewports)) {
      test(`${id} ${theme} ${viewportName}`, async ({ page, baseURL }) => {
        await openStory(page, id, theme, viewport, baseURL)
        await ready(page)
        // One missing icon is about 100 pixels, far below the default limit.
        await expect(page).toHaveScreenshot(`${id}-${theme}-${viewportName}.png`, { maxDiffPixels: 40 })
      })
    }
  }
}

// Every story opens on a phone without an error, an outside request or a page that scrolls sideways.
const pinnedTheme = (id) => id.match(/--(?:[a-z0-9-]*-)?(light|dark)(?:-theme)?$/)?.[1]
for (const story of stories) {
  if (story.id in pictures) continue
  test(`${story.id} opens`, async ({ page, baseURL }) => {
    await openStory(page, story.id, pinnedTheme(story.id) ?? 'light', viewports.mobile, baseURL)
  })
}
