import { test, expect } from 'playwright/test'
import { assertStoryHealthy, openStory } from './story-ready.mjs'

const id = (name) => `dashboard-continuewith--${name}`
const views = { mobile: { width: 390, height: 844 }, desktop: { width: 1365, height: 900 } }
const box = (locator) => locator.evaluate((node) => {
  const { left, right, top, bottom, width, height } = node.getBoundingClientRect()
  return { left, right, top, bottom, width, height }
})
/** Nothing is cut: every word is inside what it stands on. */
const whole = (locator) => locator.evaluate((node) => [node, ...node.querySelectorAll('*')].every((item) => item.scrollWidth <= item.clientWidth + 1 || getComputedStyle(item).display === 'inline'))

for (const theme of ['light', 'dark']) {
  for (const [size, viewport] of Object.entries(views)) {
    test.describe(`continue control in ${theme} ${size}`, () => {
      const phone = size === 'mobile'
      const parts = (page) => {
        const control = page.getByRole('region', { name: 'Continue' })
        return {
          control, message: page.getByPlaceholder('Message'),
          more: control.getByRole('button', { name: 'More ways to continue' }),
          list: page.getByRole(phone ? 'dialog' : 'menu'),
          rows: page.getByRole(phone ? 'dialog' : 'menu').getByRole(phone ? 'button' : 'menuitem'),
        }
      }
      test.afterEach(({ page }) => assertStoryHealthy(page))

      test('is one row with one button, and continues after one press', async ({ page, baseURL }, info) => {
        await openStory(page, id('at-its-limit'), theme, viewport, baseURL)
        const { control, message, more } = parts(page)
        const main = control.getByRole('button', { name: 'Continue with Kimi', exact: true })
        // These words and no others.
        await expect(control).toHaveText('GLM is at its limitContinue with Kimi')
        await expect(page.getByRole('status')).toHaveText('GLM is at its limit. Continue with Kimi?')
        await expect(control.getByRole('button')).toHaveCount(2)

        // One outline with the message box. The button and its arrow are one pill, as high as each other and with nothing between.
        const [shape, bar, composer, left, right] = await Promise.all([page.locator('.ctw'), control, page.locator('.tc-composer'), main, more].map(box))
        expect(Math.abs(bar.left - composer.left)).toBeLessThanOrEqual(1)
        expect(Math.abs(bar.right - composer.right)).toBeLessThanOrEqual(1)
        expect(Math.abs(bar.bottom - composer.top)).toBeLessThanOrEqual(1)
        expect(shape.bottom - composer.bottom).toBeLessThanOrEqual(2)
        expect(Math.abs(left.right - right.left)).toBeLessThanOrEqual(0.5)
        expect(Math.abs(left.height - right.height)).toBeLessThanOrEqual(0.5)
        for (const one of [left, right]) for (const side of [one.width, one.height]) expect(side).toBeGreaterThanOrEqual(phone ? 44 : 36)
        // One line high, on a phone too, with the button at the right and what stopped beside it.
        expect(bar.height).toBeLessThanOrEqual(phone ? 54 : 46)
        expect(Math.abs(bar.right - right.right)).toBeLessThanOrEqual(9)
        // There only its logo is seen, the words are still read out.
        const [why, said] = await Promise.all([control.locator('.ctw-why'), control.getByText('GLM is at its limit', { exact: true })].map(box))
        if (phone) expect(said.top).toBeGreaterThanOrEqual(why.bottom)
        else expect(said.top).toBeLessThan(why.bottom - 10)
        expect(why.right).toBeLessThanOrEqual(left.left - 7)

        // What stopped begins where the words in the message box begin.
        const words = await message.evaluate((node) => node.getBoundingClientRect().left + parseFloat(getComputedStyle(node).paddingLeft))
        expect(Math.abs((await box(control.locator('.ctw-mark').first())).left - words)).toBeLessThanOrEqual(4)

        // It stays when somebody reads back.
        await page.getByTestId('conversation').evaluate((node) => { node.scrollTop = 0 })
        expect((await box(control)).top).toBe(bar.top)
        await page.screenshot({ path: info.outputPath(`continue-${theme}-${size}.png`) })

        // The draft and the message box itself survive, two presses count once, and the first words end the control.
        await message.fill('Ring it twice.')
        const field = await message.elementHandle()
        await main.dblclick()
        await expect(control).toContainText('Continuing with Kimi')
        await expect(control).toHaveCount(0)
        await expect(page.locator('[data-presses]')).toHaveAttribute('data-presses', '1')
        await expect(message).toHaveValue('Ring it twice.')
        expect(await message.evaluate((node, before) => node === before, field)).toBe(true)
        await page.getByRole('button', { name: 'Without 12 steps, 2 images' }).click()
        const receipt = page.getByRole('dialog', { name: 'What came along' })
        await expect(receipt).toContainText('Messages14 of 14')
        await expect(receipt).toContainText('Steps0 of 12')
        await expect(receipt).toContainText('FilesSame computer')
      })

      test('says who pays where it is not the plan, in the list and on the button', async ({ page, baseURL }, info) => {
        await openStory(page, id('at-its-limit'), theme, viewport, baseURL)
        const { more, rows, list } = parts(page)
        await more.click()
        await expect(rows).toHaveText(['ChatGPT', 'ClaudeKey', 'Gemini$3', 'Connect a plan'])
        // No row looks chosen before somebody is on it.
        const grounds = () => rows.evaluateAll((all) => all.map((row) => getComputedStyle(row).backgroundColor))
        await expect.poll(async () => new Set(await grounds()).size).toBe(1)
        for (const row of await rows.all()) {
          const { height } = await box(row)
          expect(height).toBeGreaterThanOrEqual(phone ? 44 : 36)
          expect(height).toBeLessThanOrEqual(52)
        }
        await page.screenshot({ path: info.outputPath(`list-${theme}-${size}.png`) })
        await list.getByText('Claude', { exact: true }).click()
        await expect(page.getByText('Continued with Claude, before that GLM')).toHaveCount(1)

        await openStory(page, id('the-balance-pays'), theme, viewport, baseURL)
        await expect(parts(page).control.getByRole('button', { name: 'Continue with Gemini · $3', exact: true })).toBeVisible()
        await expect(page.getByRole('status')).toHaveText('GLM is at its limit. Continue with Gemini, $3?')
        await page.screenshot({ path: info.outputPath(`balance-${theme}-${size}.png`) })

        await openStory(page, id('the-balance-is-not-known'), theme, viewport, baseURL)
        await expect(parts(page).control.getByRole('button', { name: 'Continue with Gemini · Balance', exact: true })).toBeVisible()

        await openStory(page, id('two-of-the-same'), theme, viewport, baseURL)
        await expect(parts(page).control.getByRole('button', { name: 'Continue with Claude · Work · Key', exact: true })).toBeVisible()
        await parts(page).more.click()
        await expect(rows.first()).toHaveText('Claude · The one I share at home')
      })

      test('works from the keyboard, also when the next one is used up too', async ({ page, baseURL }) => {
        await openStory(page, id('the-next-fails-too'), theme, viewport, baseURL)
        const { control, message, more, rows, list } = parts(page)
        await control.getByRole('button', { name: 'Continue with Kimi', exact: true }).focus()
        await page.keyboard.press('Enter')
        const next = control.getByRole('button', { name: 'Continue with ChatGPT', exact: true })
        await expect(control).toContainText('Kimi is at its limit')
        await expect(next).toBeFocused()
        await expect(page.getByText('Continued with')).toHaveCount(0)
        // The arrow has a name and a ring of its own, apart from the button's.
        const ring = (node) => node.evaluate((item) => getComputedStyle(item).outlineStyle !== 'none' && getComputedStyle(item).boxShadow !== 'none')
        expect(await ring(next)).toBe(true)
        await page.keyboard.press('Tab')
        await expect(more).toBeFocused()
        expect(await ring(more)).toBe(true)
        expect(await ring(next)).toBe(false)
        await page.keyboard.press('Enter')
        // What is used up is not in the list.
        await expect(rows).toHaveText(['ClaudeKey', 'Gemini$3', 'Connect a plan'])
        // The closed list gives the keyboard back to its button. Until then it hides the control from this test.
        await page.keyboard.press('Escape')
        await expect(list).toHaveCount(0)
        await expect(more).toBeFocused()
        await next.focus()
        await page.keyboard.press('Enter')
        // A keyboard that was on the control goes on in the message box.
        await expect(page.getByText('Continued with')).toHaveCount(1)
        await expect(control).toHaveCount(0)
        await expect(message).toBeFocused()
      })

      test('says what to do about a file, or with nothing left', async ({ page, baseURL }, info) => {
        await openStory(page, id('leaves-files-behind'), theme, viewport, baseURL)
        const { control } = parts(page)
        await expect(control.getByRole('button', { name: 'Continue with Kimi', exact: true })).toHaveAccessibleDescription(/^tide-clock-.*\.pdf stays here$/)
        await expect(page.getByRole('status')).toHaveText(/Continue with Kimi\? tide-clock-.*\.pdf stays here\.$/)
        // A long file name gives way, the words after it do not.
        expect((await box(control.getByText('stays here', { exact: true }))).right).toBeLessThanOrEqual((await box(control)).right)
        await page.screenshot({ path: info.outputPath(`leaves-${theme}-${size}.png`) })

        await openStory(page, id('a-file-stays-behind'), theme, viewport, baseURL)
        await expect(control).toContainText('tides.csv can’t go along')
        await expect(control.getByRole('button', { name: 'Add it again' })).toBeVisible()
        await control.getByRole('button', { name: 'Without it' }).click()
        await expect(control.getByRole('button', { name: 'Continue with Kimi', exact: true })).toBeVisible()

        await openStory(page, id('nothing-left'), theme, viewport, baseURL)
        await expect(control).toHaveText('GLM is at its limitConnect a plan')
      })

      test('forks from a message, and never cuts a name', async ({ page, baseURL }) => {
        await openStory(page, id('under-a-message'), theme, viewport, baseURL)
        await page.getByRole('button', { name: 'Fork', exact: true }).click()
        const list = phone ? page.getByRole('dialog', { name: 'Fork with' }) : page.getByRole('menu', { name: 'Fork with' })
        await list.getByText('Claude', { exact: true }).click()
        await expect(page.locator('output')).toHaveText('fork claude')
        await expect(list).toHaveCount(0)

        for (const name of ['at-its-limit', 'narrow-column', 'in-a-card', 'two-of-the-same', 'the-longest-name']) {
          await openStory(page, id(name), theme, viewport, baseURL)
          expect(await whole(parts(page).control.locator('.ctw-main'))).toBe(true)
        }
        // The widest button: one line, whole, with its arrow. On a small phone what stopped goes over it, with a gap.
        await openStory(page, id('the-longest-name'), theme, { width: 360, height: 740 }, baseURL)
        const { control, more } = parts(page)
        const main = control.getByRole('button', { name: 'Continue with ChatGPT · $3', exact: true })
        expect(await whole(main)).toBe(true)
        expect((await box(main)).height).toBeLessThanOrEqual(46)
        expect((await box(more)).right).toBeLessThanOrEqual((await box(control)).right)
        expect((await box(main)).top - (await box(control.locator('.ctw-why'))).bottom).toBeGreaterThanOrEqual(7)
        expect((await box(control.getByText('GLM is at its limit', { exact: true }))).top).toBeLessThan((await box(main)).top - 20)
        // From 390 px on its logo is beside it.
        await page.setViewportSize({ width: 390, height: 740 })
        const mark = await box(control.locator('.ctw-mark').first())
        expect(mark.right).toBeLessThan((await box(main)).left)
        expect(mark.bottom).toBeGreaterThan((await box(main)).top)
      })
    })
  }
}
