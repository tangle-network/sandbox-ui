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

for (const [theme, viewport] of [['light', { width: 1440, height: 900 }], ['dark', { width: 390, height: 844 }]]) {
  test(`says who used a name before, and gives them the new value only on request ${viewport.width}`, async ({ page, baseURL }, testInfo) => {
    await openStory(page, 'pages-secretspage--earlier-names', theme, viewport, baseURL)
    const asked = page.getByRole('list', { name: 'Asked for' }).getByRole('listitem')
    const dialog = page.getByRole('dialog', { name: 'New secret' })
    const name = dialog.getByRole('textbox', { name: 'Name' })
    const include = dialog.getByRole('checkbox', { name: 'Also give it to earlier sandboxes' })
    const value = dialog.getByLabel('Value', { exact: true })
    const save = async () => {
      await dialog.getByRole('button', { name: 'Create secret' }).click()
      await expect(dialog).toBeHidden()
    }

    await page.getByRole('button', { name: 'New secret' }).click()
    await name.fill('STRIPE_API')
    await expect(include).toHaveCount(0)
    await name.fill('STRIPE_API_KEY')
    await expect(dialog.getByRole('status')).toHaveText("3 sandboxes used this name before, for api.stripe.com. They don't get the new value.")
    await expect(include).not.toBeChecked()
    await page.screenshot({ path: testInfo.outputPath('used-before.png') })
    await value.fill('sk_test_1')
    await save()
    await expect(asked).toHaveText(['STRIPE_API_KEY: only new'])

    await page.getByRole('button', { name: 'New secret' }).click()
    await name.fill('MAPS_KEY')
    await expect(dialog.getByRole('status')).toHaveText("1 sandbox used this name before, for maps.example.com, tiles.example.com and 2 more. It doesn't get the new value.")
    await dialog.getByRole('button', { name: '2 more' }).press('Enter')
    await value.fill('sk_test_1')
    await include.press('Space')
    await expect(dialog.getByRole('status')).toHaveText(
      '1 sandbox used this name before, for maps.example.com, tiles.example.com, routes.example.com and places.example.com. It gets the new value.',
    )
    await page.screenshot({ path: testInfo.outputPath('also-earlier.png') })
    await save()
    await expect(asked).toHaveText(['STRIPE_API_KEY: only new', 'MAPS_KEY: update'])
  })
}

test('an import names each name that sandboxes used before, and asks once', async ({ page, baseURL }, testInfo) => {
  await openStory(page, 'pages-secretspage--earlier-names', 'light', { width: 390, height: 844 }, baseURL)
  await page.getByRole('button', { name: 'Import .env' }).click()
  const dialog = page.getByRole('dialog', { name: 'Import a .env file' })
  await dialog.getByRole('textbox', { name: 'File contents' }).fill('STRIPE_API_KEY=1\nNEW_KEY=2\nMAPS_KEY=3')
  await expect(dialog.getByRole('status').getByRole('paragraph')).toHaveText([
    "3 sandboxes used STRIPE_API_KEY before, for api.stripe.com. They don't get the new value.",
    "1 sandbox used MAPS_KEY before, for maps.example.com, tiles.example.com and 2 more. It doesn't get the new value.",
  ])
  const include = dialog.getByRole('checkbox', { name: 'Also give it to earlier sandboxes' })
  await expect(include).toHaveCount(1)
  await expect(include).not.toBeChecked()
  await page.screenshot({ path: testInfo.outputPath('import-used-before.png') })
  await include.check()
  await dialog.getByRole('button', { name: 'Import 3 secrets' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('list', { name: 'Asked for' }).getByRole('listitem')).toHaveText([
    'STRIPE_API_KEY: update',
    'NEW_KEY: only new',
    'MAPS_KEY: update',
  ])
})
