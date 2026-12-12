import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { openHost } from './runtime-host.mjs'

test('a narrow agent preview returns to the other files, even after a read fails', { timeout: 90_000 }, async () => {
  const host = await openHost({ workflow: true, agentFiles: true }), { page } = host
  try {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.getByRole('button', { name: /^Files/ }).click()
    const files = page.getByRole('region', { name: 'Retained files', exact: true })
    const back = files.getByRole('button', { name: 'Back to files' })
    const download = files.getByRole('link', { name: 'Download', exact: true })
    const readManifest = async () => {
      const [item] = await Promise.all([page.waitForEvent('download'), download.click()])
      assert.equal(JSON.parse(await readFile(await item.path(), 'utf8')).name, '@tangle-network/sandbox-ui')
    }
    await files.getByRole('treeitem', { name: 'package.json', exact: true }).click()
    await files.getByRole('radio', { name: 'Diff vs Git', exact: true }).click()
    await files.getByText('Read plain-text diff', { exact: true }).click()
    await files.getByText('Provenance', { exact: true }).click()
    await files.getByText(host.baselineRef, { exact: true }).waitFor()
    await readManifest()
    await page.setViewportSize({ width: 390, height: 844 })
    await back.waitFor()
    const full = files.getByRole('button', { name: 'Full screen', exact: true })
    const title = files.locator('span[title="package.json"]:visible')
    await title.waitFor()
    assert.equal(await title.evaluate(el => el.scrollWidth <= el.clientWidth), true)
    const [saveBox, fullBox, diffBox] = await Promise.all([
      download.boundingBox(),
      full.boundingBox(),
      files.getByRole('radio', { name: 'Diff vs Git', exact: true }).boundingBox(),
    ])
    assert.ok(saveBox && fullBox && diffBox)
    assert.ok(saveBox.x + saveBox.width <= fullBox.x && Math.abs(saveBox.y - fullBox.y) < 1)
    assert.ok(diffBox.y >= saveBox.y + saveBox.height)
    await readManifest()
    await full.click()
    await readManifest()
    await files.getByRole('button', { name: 'Exit full screen' }).click()
    await back.click()
    const list = page.url()
    assert.equal(await download.count(), 0)
    await page.reload()
    const other = files.getByText('package.json', { exact: true })
    await other.waitFor()
    assert.equal(page.url(), list)
    host.refuse('file', 403)
    await other.click()
    await files.getByRole('alert').filter({ hasText: /403/ }).waitFor()
    assert.equal(await download.count(), 0)
    await back.press('Enter')
    host.refuse('file', 200)
    await other.click()
    await download.waitFor()
    assert.equal(await download.getAttribute('download'), 'package.json')
    const link = page.url()
    assert.ok(!link.includes('package.json'))
    await page.reload()
    await download.waitFor()
    assert.equal(page.url(), link)
    await readManifest()
    await back.click()
    await files.getByText('LICENSE', { exact: true }).click()
    const [license] = await Promise.all([page.waitForEvent('download'), download.click()])
    assert.equal(license.suggestedFilename(), 'LICENSE')
    assert.equal(await readFile(await license.path(), 'utf8'), host.content)
  } finally { await host.close() }
})

test('a large check file scrolls inside the run and its download follows the account and recorded bytes', { timeout: 90_000 }, async () => {
  const host = await openHost({ workflow: true }), { page } = host
  try {
    const button = name => page.getByRole('button', { name })
    const download = page.getByRole('link', { name: /Download/ })
    await page.setViewportSize({ width: 360, height: 740 })
    await button(/^Graph$/).click()
    const node = page.locator('.react-flow__node').first()
    await node.focus()
    await node.press('Enter')
    await page.getByRole('region', { name: 'Execution graph' }).waitFor({ state: 'hidden' })
    const result = page.getByRole('region', { name: 'Result', exact: true })
    assert.equal(await result.evaluate(view => view === document.activeElement), true)
    const canFocusClosedGraph = await node.evaluate(target => {
      target.focus()
      return target.contains(document.activeElement)
    })
    assert.equal(canFocusClosedGraph, false)
    await button(/^Files/).click()
    host.refuse('file', 409)
    await button(/styles\.css/).click()
    await page.getByRole('alert').filter({ hasText: /verify/ }).waitFor()
    assert.equal(await download.count(), 0, 'An equal-size file with changed bytes must not be offered')
    await button('All files').click()
    host.refuse('file', 200)
    await button(/styles\.css/).click()
    await download.waitFor()
    const link = page.url()
    assert.match(link, /#run=run-A&step=check-A&tab=Files&file=0\.styles$/)
    await page.reload()
    await download.waitFor()
    assert.equal(page.url(), link)
    await button('Data').click()
    await button(/^Files/).click()
    await download.waitFor()
    assert.equal(page.url(), link)
    await button(/^Graph$/).click()
    await page.reload()
    const restoredMap = page.getByRole('region', { name: 'Execution graph' })
    await restoredMap.waitFor()
    assert.ok(await restoredMap.evaluate(el => el.contains(document.activeElement)))
    await page.keyboard.press('Escape')
    await download.waitFor()
    const fetches = host.requests.filter(req => req.path.startsWith('/api/artifacts/')).length
    await page.goto(link.replace('0.styles', '0.unknown'))
    await page.getByRole('alert').filter({ hasText: /no longer/ }).waitFor()
    assert.equal(host.requests.filter(req => req.path.startsWith('/api/artifacts/')).length, fetches)
    await page.goto(link)
    await download.waitFor()
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 740 })
      await page.getByLabel('styles.css', { exact: true }).waitFor()
      const scrolled = await page.getByRole('region', { name: 'Files', exact: true }).evaluate(view => {
        view.scrollTop = view.scrollHeight
        return [view.scrollTop > 0, view.scrollWidth <= view.clientWidth, document.documentElement.scrollHeight <= innerHeight, document.documentElement.scrollWidth <= innerWidth]
      })
      assert.deepEqual(scrolled, [true, true, true, true])
    }
    await host.aRefresh
    await button('Switch account').click()
    await page.waitForFunction(() => window.authorityUrls.created.length && window.authorityUrls.created.every(url => window.authorityUrls.revoked.includes(url)))
    assert.equal(await download.count(), 0)
    assert.equal(await page.getByLabel('styles.css', { exact: true }).count(), 0)
    assert.ok(host.requests.some(req => req.account === 'A' && req.path === '/api/artifacts/styles'))
  } finally { await host.close() }
})
