import { test, expect } from 'playwright/test'
import { assertStoryHealthy, openStory } from './story-ready.mjs'

const id = (name) => `dashboard-continuewith--${name}`
const views = {
  mobile: { viewport: { width: 390, height: 844 }, beside: [], listed: ['MiniMax', 'Mistral', 'DeepSeek', 'GLM'] },
  desktop: { viewport: { width: 1365, height: 900 }, beside: ['MiniMax', 'Mistral'], listed: ['DeepSeek', 'GLM'] },
}
const box = (locator) => locator.evaluate((node) => {
  const { left, right, top, bottom, height } = node.getBoundingClientRect()
  return { left, right, top, bottom, height }
})

for (const theme of ['light', 'dark']) {
  for (const [size, { viewport, beside, listed }] of Object.entries(views)) {
    test.describe(`continue control in ${theme} ${size}`, () => {
      test.afterEach(({ page }) => assertStoryHealthy(page))

      test('stands on the message box and continues after one press', async ({ page, baseURL }, info) => {
        await openStory(page, id('at-its-limit'), theme, viewport, baseURL)
        const control = page.getByRole('region', { name: 'Continue' })
        const main = control.getByRole('button', { name: 'Continue with Kimi Code Moonshot · Plan Answered' })
        const message = page.getByPlaceholder('Message')
        await expect(control).toContainText('GLM at its limit')
        await expect(control.locator('time').first()).toContainText(/^Back at /)
        await expect(page.getByRole('status')).toHaveText('GLM at its limit. Continue with Kimi Code, Moonshot, Plan?')
        for (const name of ['MiniMax', 'Mistral']) {
          await expect(control.getByRole('button', { name: `Continue with ${name}` })).toHaveCount(beside.includes(name) ? 1 : 0)
        }

        // Who pays is said before every press.
        if (size === 'desktop') await expect(control.getByRole('button', { name: 'Continue with Mistral' })).toContainText('Key')

        // One outline, the message box directly under the control and as wide as it.
        const shape = await box(page.locator('.ctw'))
        const top = await box(control)
        const composer = await box(page.locator('.tc-composer'))
        expect(Math.abs(top.left - composer.left)).toBeLessThanOrEqual(1)
        expect(Math.abs(top.right - composer.right)).toBeLessThanOrEqual(1)
        expect(Math.abs(top.bottom - composer.top)).toBeLessThanOrEqual(1)
        expect(shape.bottom - composer.bottom).toBeLessThanOrEqual(2)
        expect(await page.locator('.tc-composer').evaluate((node) => getComputedStyle(node).borderTopColor)).toMatch(/, 0\)$|transparent/)

        // It stays when somebody reads back, and everything to press and read is large enough.
        await page.getByTestId('conversation').evaluate((node) => { node.scrollTop = 0 })
        expect((await box(control)).top).toBe(top.top)
        for (const button of await control.getByRole('button').all()) expect((await box(button)).height).toBeGreaterThanOrEqual(44)
        const small = await control.evaluate((node) => [...node.querySelectorAll('*')]
          .filter((item) => [...item.childNodes].some((child) => child.nodeType === 3 && child.data.trim()) && parseFloat(getComputedStyle(item).fontSize) < 15)
          .map((item) => item.textContent))
        expect(small).toEqual([])
        await page.screenshot({ path: info.outputPath(`continue-${theme}-${size}.png`) })

        // The draft and the message box itself survive, two presses count once, and the company's answer ends the control.
        await message.fill('Ring it twice.')
        const field = await message.elementHandle()
        await main.dblclick()
        await expect(control.getByRole('button', { name: /^Continuing with Kimi Code/ })).toBeVisible()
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

      test('moves on when the next plan is used up too', async ({ page, baseURL }) => {
        await openStory(page, id('the-next-fails-too'), theme, viewport, baseURL)
        const control = page.getByRole('region', { name: 'Continue' })
        await control.getByRole('button', { name: /^Continue with Kimi Code/ }).focus()
        await page.keyboard.press('Enter')
        const next = control.getByRole('button', { name: /^Continue with MiniMax MiniMax · Plan Not used yet/ })
        await expect(control).toContainText('Kimi Code at its limit')
        await expect(next).toBeFocused()
        await expect(page.getByText('Continued with')).toHaveCount(0)
        // A balance is not one press away without its amount.
        await expect(control.getByRole('button', { name: 'Continue with DeepSeek' })).toHaveCount(0)
        await control.getByRole('button', { name: 'More ways to continue' }).click()
        const list = size === 'mobile' ? page.getByRole('dialog').getByRole('button') : page.getByRole('menuitem')
        await expect(list.nth(-2)).toContainText('Kimi Code')
        await expect(list.nth(-2)).toHaveAttribute('aria-disabled', 'true')
        await expect(list.last()).toHaveText('Connect a plan')
        // The closed list gives the keyboard back to its button. Until then it hides the control from this test.
        await page.keyboard.press('Escape')
        await expect(list).toHaveCount(0)
        await expect(control.getByRole('button', { name: 'More ways to continue' })).toBeFocused()
        await next.focus()
        await page.keyboard.press('Enter')
        // A keyboard that was on the control goes on in the message box.
        await expect(page.getByText('Continued with')).toHaveCount(1)
        await expect(control).toHaveCount(0)
        await expect(page.getByPlaceholder('Message')).toBeFocused()
      })

      test('opens the rest from the keyboard', async ({ page, baseURL }) => {
        await openStory(page, id('at-its-limit'), theme, viewport, baseURL)
        const more = page.getByRole('button', { name: 'More ways to continue' })
        await more.focus()
        await page.keyboard.press('Enter')
        const list = size === 'mobile' ? page.getByRole('dialog').getByRole('button') : page.getByRole('menuitem')
        await expect(list).toHaveCount(listed.length + 1)
        for (const [index, name] of listed.entries()) await expect(list.nth(index)).toContainText(name)
        await expect(list.filter({ hasText: 'DeepSeek' })).toContainText('$184')
        await expect(list.first()).toBeFocused()
        // The row the keyboard is on looks different from the others.
        if (size === 'desktop') {
          const fill = (row) => row.evaluate((node) => getComputedStyle(node).backgroundColor)
          expect(await fill(list.first())).not.toBe(await fill(list.last()))
        }

        // A used-up row can be read, not chosen.
        const used = list.filter({ hasText: 'GLM' })
        await used.focus()
        await page.keyboard.press('Enter')
        await expect(used).toBeVisible()
        await expect(page.locator('[data-presses]')).toHaveAttribute('data-presses', '0')
        await page.keyboard.press('Escape')
        await expect(list).toHaveCount(0)
        await expect(more).toBeFocused()

        await page.keyboard.press('Enter')
        await list.filter({ hasText: 'DeepSeek' }).focus()
        await page.keyboard.press('Enter')
        await expect(page.getByRole('button', { name: /^Continuing with DeepSeek/ })).toBeFocused()
        await expect(page.getByText('Continued with DeepSeek')).toBeAttached()
      })

      test('says what to do about a file, or with nothing left', async ({ page, baseURL }, info) => {
        await openStory(page, id('a-file-stays-behind'), theme, viewport, baseURL)
        await expect(page.getByRole('button', { name: /^Add tides\.csv again/ })).toBeVisible()
        await page.getByRole('button', { name: 'Without it' }).click()
        await expect(page.getByRole('button', { name: /^Continue with Kimi Code/ })).toBeVisible()

        // What a press leaves behind is said before it, for the button and for each row.
        await openStory(page, id('leaves-files-behind'), theme, viewport, baseURL)
        const bar = page.getByRole('region', { name: 'Continue' })
        const behind = bar.getByText('stays behind')
        await expect(behind).toBeVisible()
        await expect(bar.getByRole('button', { name: /^Continue with Kimi Code/ })).toHaveAccessibleDescription(/^tide-clock-.*\.pdf stays behind$/)
        await expect(page.getByRole('status')).toHaveText(/Moonshot, Plan\? tide-clock-.*\.pdf stays behind\.$/)
        const edge = await box(bar)
        expect((await box(behind)).right).toBeLessThanOrEqual(edge.right)
        // MiniMax takes everything along, so it may not stand beside a button that says otherwise.
        await expect(bar.getByRole('button', { name: 'Continue with MiniMax' })).toHaveCount(0)
        await page.screenshot({ path: info.outputPath(`leaves-${theme}-${size}.png`) })
        await bar.getByRole('button', { name: 'More ways to continue' }).click()
        const list = size === 'mobile' ? page.getByRole('dialog').getByRole('button') : page.getByRole('menuitem')
        await expect(list.filter({ hasText: 'DeepSeek' })).toContainText('3 files stay behind')
        // A row says it only where it differs from the button, whose line a phone's list has at its head.
        await expect(list.filter({ hasText: 'MiniMax' })).toContainText('No file stays behind')
        await expect(list.filter({ hasText: 'Mistral' })).not.toContainText('behind')
        if (size === 'mobile') await expect(page.getByRole('dialog')).toHaveAccessibleDescription(/^tide-clock-.*\.pdf stays behind$/)
        await page.screenshot({ path: info.outputPath(`leaves-list-${theme}-${size}.png`) })

        // Money is shown before it is used.
        await openStory(page, id('only-the-balance'), theme, viewport, baseURL)
        await expect(page.getByRole('button', { name: 'Continue with DeepSeek DeepSeek Balance $184' })).toBeVisible()

        await openStory(page, id('nothing-left'), theme, viewport, baseURL)
        const control = page.getByRole('region', { name: 'Continue' })
        await expect(control.getByRole('button', { name: 'Connect a plan' })).toBeVisible()
        await expect(control.getByRole('button', { name: /^Continue with/ })).toHaveCount(0)
      })

      test('says what goes along, to whom, and what a press pays for', async ({ page, baseURL }, info) => {
        // Every word is inside the page, its own line and the button around it. `hidden` cuts without a scrollbar.
        const whole = async (words, around) => {
          const [inner, outer] = [await box(words), await box(around)]
          expect(inner.left).toBeGreaterThanOrEqual(outer.left - 1)
          expect(inner.right).toBeLessThanOrEqual(outer.right + 1)
          expect(inner.bottom).toBeLessThanOrEqual(outer.bottom + 1)
          expect(await words.evaluate((node) => node.scrollWidth <= node.clientWidth + 1 || getComputedStyle(node).display === 'inline')).toBe(true)
        }
        await openStory(page, id('only-this-question'), theme, viewport, baseURL)
        const bar = page.getByRole('region', { name: 'Continue' })
        const main = bar.getByRole('button', { name: 'Continue with DeepSeek DeepSeek through Example Router Balance $184 Only this question' })
        for (const words of ['DeepSeek through Example Router', '$184', 'Only this question']) await whole(main.getByText(words, { exact: true }), main.locator('small'))
        await whole(main.locator('small'), main)
        await expect(main).toHaveAccessibleDescription('Goes along: 4 messages · The stopped answer · 3 steps · 3 results · tides.csv')
        await expect(page.getByRole('status')).toContainText('DeepSeek through Example Router, Balance $184? Only this question. Goes along: 4 messages, The stopped answer')
        for (const words of ['4 messages', 'The stopped answer', '3 steps', '3 results', 'tides.csv']) await whole(bar.getByText(words, { exact: true }), bar)
        await page.screenshot({ path: info.outputPath(`once-${theme}-${size}.png`) })

        await openStory(page, id('also-later-messages'), theme, viewport, baseURL)
        const key = bar.getByRole('button', { name: /^Continue with Mistral Mistral AI through Example Router · Key .*Also later messages$/ })
        for (const words of ['Mistral AI through Example Router · Key', 'Also later messages']) await whole(key.getByText(words, { exact: true }), key.locator('small'))
        await whole(key.locator('small'), key)
        await expect(page.getByRole('status')).toContainText('Mistral AI through Example Router, Key? Also later messages. Goes along:')
        await page.screenshot({ path: info.outputPath(`stays-${theme}-${size}.png`) })

        await openStory(page, id('says-what-goes-along'), theme, viewport, baseURL)
        const plan = bar.getByRole('button', { name: /^Continue with Kimi Code Moonshot through Example Router · Plan/ })
        await whole(plan.getByText('Moonshot through Example Router · Plan', { exact: true }), plan.locator('small'))
        await expect(plan).toHaveAccessibleDescription(/^Goes along: 4 messages .* tides\.csv bell\.wav stays behind$/)
        // A small button shows the name only, so a plan that goes through somebody else stands in the list.
        await expect(bar.getByRole('button', { name: 'Continue with Mistral' })).toHaveCount(0)
        await page.screenshot({ path: info.outputPath(`along-${theme}-${size}.png`) })
        await bar.getByRole('button', { name: 'More ways to continue' }).click()
        const list = page.getByRole(size === 'mobile' ? 'dialog' : 'menu')
        const rows = list.getByRole(size === 'mobile' ? 'button' : 'menuitem')
        const row = rows.filter({ hasText: 'DeepSeek' })
        const keyRow = rows.filter({ hasText: 'Mistral' })
        for (const words of ['Mistral AI through Example Router · Key', 'Also later messages']) await whole(keyRow.getByText(words, { exact: true }), keyRow)
        // The sheet covers the line under the button, so it has the line itself. Beside a menu that line stays in view.
        const line = list.getByText('Goes along:')
        await expect(line).toHaveCount(size === 'mobile' ? 1 : 0)
        if (size === 'mobile') {
          await whole(line, list)
          expect((await box(line)).bottom).toBeLessThanOrEqual((await box(rows.first())).top + 1)
        }
        await expect(list).toHaveAccessibleDescription(/^Goes along: 4 messages .* tides\.csv bell\.wav stays behind$/)
        for (const words of ['DeepSeek through Example Router · Balance', '$184', 'Only this question']) await whole(row.getByText(words, { exact: true }), row)
        await page.screenshot({ path: info.outputPath(`along-list-${theme}-${size}.png`) })
        // A plan at its limit opens its connection, and continues nothing.
        const used = rows.filter({ hasText: 'GLM' })
        await expect(used).toContainText('Open connection')
        await used.click()
        await expect(list).toHaveCount(0)
        await expect(page.locator('[data-presses]')).toHaveAttribute('data-opened', 'glm')
        await expect(page.locator('[data-presses]')).toHaveAttribute('data-presses', '0')
      })

      test('forks from a message, and fits a narrow column and a card', async ({ page, baseURL }) => {
        await openStory(page, id('under-a-message'), theme, viewport, baseURL)
        await page.getByRole('button', { name: 'Fork', exact: true }).click()
        const list = size === 'mobile' ? page.getByRole('dialog', { name: 'Fork with' }) : page.getByRole('menu', { name: 'Fork with' })
        await list.getByText('Mistral', { exact: true }).click()
        await expect(page.locator('output')).toHaveText('fork mistral')
        await expect(list).toHaveCount(0)

        for (const name of ['at-its-limit', 'narrow-column', 'in-a-card']) {
          await openStory(page, id(name), theme, viewport, baseURL)
          const title = page.getByRole('region', { name: 'Continue' }).locator('.ctw-main .ctw-who > b')
          await expect(title).toBeVisible()
          expect(await title.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
        }
      })
    })
  }
}
