import { expect, test } from 'playwright/test'
import { openStory } from './story-ready.mjs'

const open = async (page, baseURL, viewport = { width: 1440, height: 1000 }) => {
  await openStory(page, 'pages-startupscriptspage--manage-scripts', 'light', viewport, baseURL)
}

for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
  test(`writes a script from an example, and keeps the numbers it is given ${viewport.width}`, async ({ page, baseURL }, testInfo) => {
    await open(page, baseURL, viewport)
    await page.getByRole('button', { name: 'New script' }).click()
    const dialog = page.getByRole('dialog', { name: 'New startup script' })
    await dialog.getByRole('button', { name: 'Clone a repository' }).click()
    const script = dialog.getByRole('textbox', { name: 'Script', exact: true })
    await expect(dialog.getByRole('button', { name: 'Create script' })).toBeDisabled()
    await page.screenshot({ path: testInfo.outputPath('example.png') })
    await script.fill((await script.inputValue()).replace('owner/name', 'octocat/Hello-World'))
    await expect(dialog.getByRole('group', { name: 'Examples' })).toBeHidden()

    await dialog.getByRole('checkbox', { name: 'DATABASE_URL' }).click()
    await dialog.getByRole('button', { name: 'More options' }).click()
    const limit = dialog.getByLabel('Time limit (seconds)')
    await limit.fill('')
    await limit.pressSequentially('1200')
    await dialog.getByRole('button', { name: 'More options' }).click()
    await dialog.getByRole('button', { name: 'Create script' }).click()
    await expect(limit).toBeFocused()
    await limit.fill('')
    await limit.pressSequentially('120')
    await page.screenshot({ path: testInfo.outputPath('options.png') })
    await dialog.getByRole('button', { name: 'Create script' }).click()
    await expect(dialog).toBeHidden()

    await page.getByRole('button', { name: 'Edit Clone a repository' }).click()
    const edit = page.getByRole('dialog', { name: 'Edit Clone a repository' })
    await expect(edit.getByRole('textbox', { name: 'Script', exact: true })).toHaveValue(/octocat\/Hello-World/)
    await expect(edit.getByRole('checkbox', { name: 'DATABASE_URL' })).toBeChecked()
    await expect(edit.getByLabel('Time limit (seconds)')).toHaveValue('120')
  })
}

test('names a secret that is not saved, and keeps a script when the page behind is clicked', async ({ page, baseURL }) => {
  await open(page, baseURL)
  await page.getByRole('button', { name: 'New script' }).click()
  const dialog = page.getByRole('dialog', { name: 'New startup script' })
  await dialog.getByRole('button', { name: 'Set up an SSH key' }).click()
  await expect(dialog.getByRole('group', { name: 'Secrets it can read' })).toContainText('SSH_PRIVATE_KEYNot saved, so the script runs without it')
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Deploy key')
  await page.mouse.click(5, 5)
  await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('Deploy key')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
})
