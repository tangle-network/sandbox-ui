import { readFileSync } from 'node:fs'
import { test, expect } from 'playwright/test'
import { assertStoryHealthy, openStory, waitForCodeRender, waitForDiffRender } from './story-ready.mjs'

test.afterEach(async ({ page }) => {
  await assertStoryHealthy(page)
})

const index = JSON.parse(readFileSync(new URL('../../storybook-static/index.json', import.meta.url)))
const stories = Object.values(index.entries).filter((entry) => entry.type === 'story')
const criticalModules = [
  'src/stories/dashboard/SandboxTable.stories.tsx',
  'src/stories/workbench/changes-pane.stories.tsx',
  'src/stories/workbench/DiffView.stories.tsx',
  'src/stories/workbench/PreviewView.stories.tsx',
  'src/stories/workbench/EmbeddedAppView.stories.tsx',
  'src/stories/terminal/TerminalView.stories.tsx',
]
const viewports = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
}
const tablet = { width: 768, height: 1024 }
// Two pictures cover both themes and both widths. Of 95 commits that changed a picture up to
// December 2026, all four combinations caught two that these miss, for twice the release time.
const shots = [['light', 'desktop'], ['dark', 'mobile']]

test('catalog contains stories and critical states', () => {
  expect(stories.length).toBeGreaterThan(0)
  for (const story of stories) {
    expect(story.id, 'Storybook IDs must be safe snapshot names').toMatch(/^[a-z0-9_-]+$/i)
  }
  for (const module of criticalModules) {
    expect(stories.some((story) => story.importPath.replace(/^\.\//, '') === module), module).toBe(true)
  }
})

const pinnedTheme = (id) => id.match(/--(?:[a-z0-9-]*-)?(light|dark)(?:-theme)?$/)?.[1]

for (const story of stories) {
  const critical = criticalModules.includes(story.importPath.replace(/^\.\//, ''))
  const pinned = pinnedTheme(story.id)
  const storyShots = pinned ? [[pinned, 'desktop'], [pinned, 'mobile']] : shots
  for (const [theme, viewportName] of critical ? [...storyShots, [pinned ?? 'light', 'tablet']] : storyShots) {
    const viewport = viewportName === 'tablet' ? tablet : viewports[viewportName]
    test(`${story.id} ${theme} ${viewportName}`, async ({ page, baseURL }, testInfo) => {
      await openStory(page, story.id, theme, viewport, baseURL)
      if (story.id === 'workspace-sandboxworkbench--long-header' && viewportName === 'mobile') {
        // Anchor the transcript after it wraps so the phone frame includes the end of the reply.
        const lastReply = page.getByText(/Done\. The condition now accepts/)
        await lastReply.evaluate(node => node.scrollIntoView({ block: 'end', behavior: 'instant' }))
        await expect(lastReply).toBeInViewport()
      }
      if (/^workbench-previewview--(local-app|verified-response|failed-check)$/.test(story.id) ||
        /^workbench-embeddedappview--(ready|verified-metadata)$/.test(story.id)) {
        const preview = page.frameLocator('iframe')
        await expect(preview.getByRole('heading', { name: 'Local preview fixture' })).toBeVisible()
        await preview.locator('body').evaluate(async () => document.fonts.ready)
      }
      if (/^workbench-changespane--(default|many-files|commit-failed|committing)$/.test(story.id)) {
        await waitForDiffRender(page, 'RetryOptions')
      }
      // The reader for a kind of file loads when a file of that kind opens.
      if (story.id === 'run-retainedfiles--files') await expect(page.locator('[data-files] diffs-container')).toContainText('round_poly_in_place')
      if (story.id === 'run-retainedfiles--refused') await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
      if (/^workbench-diffview--(changed-line|dark-theme|light-theme)$/.test(story.id)) {
        await waitForDiffRender(page, 'retryDelay')
      }
      if (/^workbench-diffreadability--(wrapped|horizontal-scroll|narrow)$/.test(story.id)) {
        await waitForDiffRender(page, 'endpoint')
      }
      if (/^workbench-code(surface|view)--/.test(story.id)) await waitForCodeRender(page)
      if (story.id === 'workbench-diffreadability--unbroken-text') {
        await waitForDiffRender(page, 'END_OF_LINE')
      }
      const screenshotName = `${story.id}-${theme}-${viewportName}.png`
      if (story.id.startsWith('workflows-agentgraph-hub--')) await expect(page.locator('.ag-root .ag-canvas-wrap')).toBeVisible()
      else if (story.id.startsWith('workflows-agentgraph--')) {
        const graph = page.locator('.agent-graph')
        await expect(graph).toHaveAttribute('data-layout', /ready|list/)
        if (await graph.evaluate(el => el.clientWidth) <600) await expect(graph).toHaveAttribute('data-layout', 'list')
        else await expect(page.locator('.react-flow')).toHaveClass(new RegExp(`\\b${theme}\\b`))
      } else if (story.id.startsWith('workflows-')) {
        await expect(page.locator('.react-flow__node').first()).toBeVisible()
        const graphTheme = story.id === 'workflows-workflowgraph--nested-vault' ? 'light' : theme
        await expect(page.locator('.react-flow').first()).toHaveClass(new RegExp(`\\b${graphTheme}\\b`))
        if (story.id === 'workflows-workflowgraph--nested-vault') {
          const hostScheme = await page.getByTestId('workflow-nested-vault').evaluate((element) => getComputedStyle(element).colorScheme)
          expect(hostScheme).toBe('light')
        }
        await expect(page.getByText('Loading graph…')).toHaveCount(0)
        if (story.id.startsWith('workflows-workflowgraph--')) {
          const graphs = page.locator('.wf-graph')
          await expect(graphs.first()).toBeVisible()
          for (const graph of await graphs.all()) {
            await expect(graph).toHaveAttribute('data-layout', 'ready')
            await expect(graph.locator('.react-flow__node').first()).toBeVisible()
          }
          // Keep the complete composition when the story compares several canvases.
          const subject = await graphs.count() === 1 ? graphs : page.locator('#storybook-root')
          await expect(subject).toHaveScreenshot(screenshotName)
          return
        }
        if (story.id === 'workflows-framing-candidates--narrow-host') {
          await expect(page.locator('.react-flow__node[data-id="trigger"]')).toHaveCount(2)
        }
      }
      if (/^workflows-agentgraph-hub--(live|call-lifecycle)$/.test(story.id)) {
        await page.screenshot({ path: testInfo.outputPath(`${story.id}-${theme}-${viewportName}-frame.png`), animations: 'disabled', caret: 'hide' })
      }
      await expect(page).toHaveScreenshot(screenshotName, {
        fullPage: critical || story.id === 'workflows-framing-candidates--narrow-host',
      })
    })
  }
}
