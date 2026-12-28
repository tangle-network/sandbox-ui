import { test, expect } from 'playwright/test'
import { openStory, assertStoryHealthy } from './story-ready.mjs'

test.afterEach(async ({ page }) => { await assertStoryHealthy(page) })

const env = `# payments
STRIPE_API_KEY=sk_test_1
not a pair
OPENAI_API_KEY='sk-new'
EMPTY=
TWICE=first
TWICE=second
TLS_CERT=-----BEGIN CERTIFICATE-----
MIIDdzCCAl==
-----END CERTIFICATE-----
export app.url="https://example.com"`

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`imports the good lines of a .env file and names the others ${viewport.width}`, async ({ page, baseURL }, testInfo) => {
    await openStory(page, 'pages-secretspage--manage-secrets', 'light', viewport, baseURL)
    await page.getByRole('button', { name: 'Import .env' }).click()
    const dialog = page.getByRole('dialog', { name: 'Import a .env file' })
    const contents = dialog.getByRole('textbox', { name: 'File contents' })
    await contents.fill(env)
    const lines = dialog.getByRole('listitem')
    await expect(lines).toHaveText([
      'STRIPE_API_KEY',
      'Line 3 is not a NAME=value pair.',
      'OPENAI_API_KEYReplaces the saved value',
      'Line 5 gives EMPTY no value.',
      'TWICEUsed instead of line 6',
      'TLS_CERT',
      'APP_URL',
    ])
    await page.screenshot({ path: testInfo.outputPath('import.png') })
    await dialog.getByRole('button', { name: 'Import 5 secrets' }).click()
    await expect(dialog.getByText('Saved', { exact: true })).toHaveCount(5)
    await contents.fill(env.replace('not a pair', 'FIXED=1').replace('EMPTY=\n', ''))
    await dialog.getByRole('button', { name: 'Import 1 secret' }).click()
    await expect(dialog).toBeHidden()
    for (const name of ['STRIPE_API_KEY', 'TWICE', 'TLS_CERT', 'APP_URL', 'FIXED'])
      await expect(page.getByRole('button', { name: `Delete ${name}` })).toBeVisible()
  })
}

test('stops reading a .env file where a value never ends', async ({ page, baseURL }) => {
  await openStory(page, 'pages-secretspage--manage-secrets', 'dark', { width: 1440, height: 900 }, baseURL)
  await page.getByRole('button', { name: 'Import .env' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('A=1\nCERT="-----BEGIN CERTIFICATE-----\nMIID=dzCC')
  await expect(dialog.getByRole('listitem')).toHaveText(['A', 'Line 2 starts CERT but its value never ends, so nothing after it was read.'])
  await expect(dialog.getByRole('button', { name: 'Import 1 secret' })).toBeEnabled()
})

test('replaces the value of a name that is already saved, and keeps a pasted value’s line breaks', async ({ page, baseURL }, testInfo) => {
  await openStory(page, 'pages-secretspage--manage-secrets', 'light', { width: 390, height: 844 }, baseURL)
  await page.getByRole('button', { name: 'New secret' }).click()
  const dialog = page.getByRole('dialog', { name: 'New secret' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill('openai_api_key')
  await expect(dialog).toContainText('OPENAI_API_KEY is already saved. Saving replaces its value.')
  const value = dialog.getByLabel('Value', { exact: true })
  await value.evaluate((input) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text', '-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----\n')
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
  })
  await expect(value).toHaveValue('-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----')
  await page.screenshot({ path: testInfo.outputPath('replace.png') })
  await dialog.getByRole('button', { name: 'Replace value' }).click()
  await expect(dialog).toBeHidden()
})

test('shows two warnings about deleting as two paragraphs', async ({ page, baseURL }, testInfo) => {
  await openStory(page, 'pages-secretspage--delete-warnings', 'light', { width: 390, height: 844 }, baseURL)
  await page.getByRole('button', { name: 'Delete OPENAI_API_KEY' }).click()
  const warnings = page.getByRole('dialog').getByText('If this key leaked')
  await expect(warnings).toBeVisible()
  expect((await warnings.innerText()).split('\n\n')).toEqual([
    'If this key leaked, revoke it at its provider: a running sandbox can keep a copy.',
    'A stopped sandbox that uses it may not start again.',
  ])
  await page.screenshot({ path: testInfo.outputPath('delete-warnings.png') })
})
