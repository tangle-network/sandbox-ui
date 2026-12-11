/** Actual installed viewer over HTTP: account changes and revoked retained resources lose authority. */
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openHost } from './runtime-host.mjs'

test('same API switches account before new evidence or a refusal can expose old scope', { timeout: 90_000 }, async () => {
  const host = await openHost(), { page } = host
  try {
    await page.getByText('Finished · viewer closed', { exact: true }).waitFor()
    await host.aRefresh
    await page.getByRole('button', { name: 'Switch account', exact: true }).click()
    await page.waitForFunction(() => !document.querySelector('main.ws-live')?.textContent.includes('Private A task'), null, { timeout: 5000 })
    assert.equal(await page.getByRole('link', { name: 'Download', exact: true }).count(), 0)
    assert.equal(await page.getByText('Private A document', { exact: true }).count(), 0, 'The shared document hook discards old-account data even with keepPrevious')
    assert.equal(await page.getByText('Finished · viewer closed', { exact: true }).count(), 0)
    await page.waitForFunction(() => window.authorityUrls.created.every(url => window.authorityUrls.revoked.includes(url)))
    await page.waitForTimeout(200)
    const b = host.requests.filter(request => request.account === 'B')
    assert.ok(b.some(request => request.path === '/probe'))
    console.log('Auth scope requests', JSON.stringify(b))
    assert.ok(b.every(request => request.etag === undefined), 'New account requests never carry A entity tags')
    await host.capture('account-b-before-evidence')
    host.releaseB()
    await page.getByLabel('Document authority', { exact: true }).getByText('B refused', { exact: true }).waitFor()
    await page.getByText('Private B task', { exact: true }).waitFor()
    await page.getByRole('button', { name: /^B worker,/ }).click()
    await page.getByRole('alert').filter({ hasText: 'Resource refused: 403' }).waitFor()
    assert.ok(host.requests.filter(request => request.account === 'B').every(request => request.etag === undefined), 'The new selected agent never receives an old-account validator')
    assert.equal(await page.getByText('Private A document', { exact: true }).count(), 0)
    assert.equal(await page.getByRole('link', { name: 'Download', exact: true }).count(), 0)
    assert.equal(await page.getByText('Late private A document', { exact: true }).count(), 0, 'A late old-account completion cannot restore its data')
    await host.capture('account-b-refused')
  } finally { await host.close() }
})

test('inventory and file refusals remove preview, complete coverage and download, then recover', { timeout: 120_000 }, async () => {
  const host = await openHost(), { page } = host
  try {
    const files = page.getByRole('region', { name: 'Retained files', exact: true })
    for (const target of ['file', 'inventory']) for (const status of [401, 403, 404]) {
      const created = await page.evaluate(() => [...window.authorityUrls.created])
      host.refuse(target, status)
      await page.getByRole('alert').filter({ hasText: `Resource refused: ${status}` }).waitFor({ timeout: 8000 })
      assert.equal(await page.getByRole('link', { name: 'Download', exact: true }).count(), 0)
      assert.equal(await files.getByText(host.content.trim(), { exact: true }).count(), 0)
      if (target === 'inventory') assert.equal(await page.getByText('Conversation retained', { exact: true }).count(), 0)
      await page.waitForFunction(urls => urls.every(url => window.authorityUrls.revoked.includes(url)), created)
      await host.capture(`${target}-refused-${status}`)
      host.refuse(target, 200)
      await files.getByText(host.content.trim(), { exact: true }).waitFor({ timeout: 8000 })
      if (!await page.getByRole('link', { name: 'Download', exact: true }).count()) await page.getByText('Provenance', { exact: true }).click()
      const download = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download', exact: true }).click()]).then(([value]) => value)
      assert.equal(await readFile(await download.path(), 'utf8'), host.content)
    }
    assert.ok(host.requests.some(request => request.etag === '"inventory-A"'), 'Valid retained inventory uses real 304 revalidation')
    await host.capture('recovered-retained-files')
  } finally { await host.close() }
})
