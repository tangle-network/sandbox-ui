import { readFileSync } from 'node:fs'
import { test } from 'playwright/test'
import { assertStoryHealthy, openStory } from './story-ready.mjs'

test.afterEach(async ({ page }) => {
  await assertStoryHealthy(page)
})

const index = JSON.parse(readFileSync(new URL('../../storybook-static/index.json', import.meta.url)))
const stories = Object.values(index.entries).filter((entry) => entry.type === 'story')
const phone = { width: 390, height: 844 }

// Every story opens on a phone without an error, an outside request or a page that scrolls sideways.
const pinnedTheme = (id) => id.match(/--(?:[a-z0-9-]*-)?(light|dark)(?:-theme)?$/)?.[1]
for (const story of stories) {
  test(`${story.id} opens`, async ({ page, baseURL }) => {
    await openStory(page, story.id, pinnedTheme(story.id) ?? 'light', phone, baseURL)
  })
}
