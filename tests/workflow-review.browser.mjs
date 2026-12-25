import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { openHost } from './runtime-host.mjs'

test('a narrow agent preview returns to the other files, even after a read fails', { timeout: 90_000 }, async () => {
  const host = await openHost({ workflow: true, agentFiles: true }), { page } = host
  try {
    const requests = []
    page.on('response', response => {
      const path = new URL(response.url()).pathname
      if (path.startsWith('/api/agents/')) requests.push({
        path, status: response.status(), startedAt: new Date(response.request().timing().startTime).toISOString(),
        endedAt: new Date().toISOString(),
      })
    })
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.getByRole('button', { name: /^Files/ }).click()
    const files = page.getByRole('region', { name: 'Retained files', exact: true })
    const back = files.getByRole('button', { name: 'All files', exact: true })
    const more = files.getByRole('button', { name: 'More', exact: true })
    const inMenu = name => page.getByRole('menuitem', { name, exact: true })
    const save = async button => {
      const [item] = await Promise.all([page.waitForEvent('download'), button.click()])
      return { name: item.suggestedFilename(), content: await readFile(await item.path(), 'utf8') }
    }
    const readManifest = async button => {
      const file = await save(button)
      assert.equal(file.name, 'package.json')
      assert.equal(JSON.parse(file.content).name, '@tangle-network/sandbox-ui')
    }
    const saveFromMenu = async () => { await more.click(); return inMenu('Download') }
    await files.getByRole('treeitem', { name: 'package.json', exact: true }).click()
    await files.getByRole('radio', { name: 'Diff vs Git', exact: true }).click()
    await files.getByText('Read plain-text diff', { exact: true }).click()
    await files.getByText('Provenance', { exact: true }).click()
    await files.getByText(host.baselineRef, { exact: true }).waitFor()
    await readManifest(files.getByRole('link', { name: 'Download', exact: true }))

    // On a phone one file has the pane. Its name, its views and its actions share the bar.
    await page.setViewportSize({ width: 390, height: 844 })
    await back.waitFor()
    const title = files.getByTitle('package.json', { exact: true }), view = files.getByRole('combobox', { name: 'View' })
    await title.waitFor()
    assert.ok((await view.textContent()).includes('Diff vs Git'))
    assert.ok(await title.evaluate(el => [...el.querySelectorAll('span')].every(part => part.scrollWidth <= part.clientWidth + 1)), 'The whole name is readable')
    const [titleBox, viewBox, moreBox] = await Promise.all([title.boundingBox(), view.boundingBox(), more.boundingBox()])
    assert.ok(titleBox && viewBox && moreBox)
    assert.ok(titleBox.x + titleBox.width <= viewBox.x + 1 && viewBox.x + viewBox.width <= moreBox.x + 1 && moreBox.x + moreBox.width <= 390)
    await readManifest(await saveFromMenu())
    await more.click()
    await inMenu('Full screen').click()
    await readManifest(await saveFromMenu())
    await more.click()
    await inMenu('Exit full screen').click()

    // A refused file says why and offers no copy of itself. The list stays in reach, and so does another try.
    await back.click()
    assert.equal(await more.count(), 0)
    const license = files.getByRole('treeitem', { name: 'LICENSE', exact: true })
    const denied = page.waitForResponse(res => res.status() === 403 && new URL(res.url()).pathname.endsWith('/file'))
    host.refuse('file', 403)
    await license.click()
    await files.getByRole('alert').filter({ hasText: /403/ }).waitFor()
    const { reason } = await (await denied).json()
    await more.click()
    await inMenu('Full screen').waitFor()
    assert.equal(await inMenu('Download').count(), 0)
    await page.keyboard.press('Escape')
    await back.press('Enter')
    host.refuse('file', 200)
    await license.click()
    await files.getByRole('button', { name: 'Try again' }).click()
    await files.getByText('Provenance', { exact: true }).waitFor()
    assert.deepEqual(await save(await saveFromMenu()), { name: 'LICENSE', content: host.content })

    // The address opens the same file again, without saying its name.
    await back.click()
    await files.getByRole('treeitem', { name: 'package.json', exact: true }).click()
    await title.waitFor()
    const link = page.url()
    assert.ok(!link.includes('package.json'))
    await page.reload()
    await files.getByText('Provenance', { exact: true }).waitFor()
    assert.equal(page.url(), link)
    await readManifest(await saveFromMenu())
    await page.setViewportSize({ width: 320, height: 690 })
    await page.getByRole('button', { name: 'Conversation', exact: true }).click()
    const log = page.getByRole('log', { name: 'Conversation' })
    const result = log.getByRole('region', { name: 'Recorded result' })
    const raw = result.getByLabel('Result JSON', { exact: true })
    const report = JSON.parse(host.report)
    const expand = result.getByRole('button', { name: 'Full summary' })
    await expand.waitFor()
    assert.ok(await result.evaluate(el => {
      const box = el.getBoundingClientRect(), log = el.closest('[role="log"]').getBoundingClientRect()
      return box.top >= log.top - 1 && box.bottom <= log.bottom + 1
    }), 'The result heading and actions fit together on the first screen')
    await expand.click()
    await result.getByText(report.summary, { exact: true }).waitFor()
    await result.getByRole('button', { name: 'Shorter' }).click()
    assert.ok((await log.innerText()).includes(report.package.name))
    assert.ok(!(await log.innerText()).includes(report.baselineRef))
    await result.getByText('Result JSON', { exact: true }).click()
    assert.equal(await raw.textContent(), host.report)
    assert.ok(await raw.evaluate(el => el.clientHeight > 0 && el.scrollHeight > el.clientHeight &&
      el.clientHeight <= innerHeight / 2 && el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth))
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await result.getByRole('button', { name: 'Copy result JSON' }).click()
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), host.report)

    await log.getByText(host.request, { exact: true }).waitFor()
    assert.ok(!(await log.innerText()).includes('Request from intake'))
    const inspect = log.getByRole('button', { name: /^Inspect call 1/ })
    await inspect.click()
    const call = page.getByRole('region', { name: 'Tool call' })
    const input = call.locator('pre').filter({ hasText: report.baselineRef }).first()
    await input.waitFor()
    assert.ok(await input.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    await call.getByText('Original result', { exact: true }).click()
    const output = call.getByLabel('Original result', { exact: true })
    assert.equal(await output.textContent(), host.report)
    assert.ok(await output.evaluate(el => el.clientHeight > 0 && el.scrollHeight > el.clientHeight &&
      el.clientHeight <= innerHeight / 2 && el.scrollWidth <= el.clientWidth + 1))
    await call.getByRole('button', { name: 'Conversation', exact: true }).click()
    assert.ok(await inspect.evaluate(el => el === document.activeElement))
    await page.getByRole('button', { name: 'Context', exact: true }).click()
    const context = page.getByRole('region', { name: 'Context', exact: true })
    await context.getByText('Original handoff', { exact: true }).click()
    const original = context.getByLabel('Original handoff', { exact: true })
    assert.equal(await original.textContent(), host.handoff.text)
    assert.ok(await original.evaluate(el => el.clientHeight > 0 && el.clientHeight <= innerHeight / 2 &&
      el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth))
    await context.getByRole('button', { name: 'Copy original handoff' }).click()
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), host.handoff.text)

    // Reopen a saved file link after the final archive exceeds the preview budget.
    const limit = 'Workspace preview exceeds the 25 MiB limit'
    host.limitPreview(limit)
    await page.goto(link)
    // A first step has a plain task and the run ID as its sender. Retain
    // user-written wording that happens to repeat the delivery prefix.
    const plain = 'Request from support\nReview the public exports.'
    host.handoff.text = 'Request from wfrun_check-A\n' + plain
    await page.reload()
    const limited = page.getByRole('region', { name: 'Workspace preview' })
    await limited.getByText(limit, { exact: true }).waitFor()
    await host.capture('workspace-preview-limit')
    assert.equal(await page.getByText(/no longer in this version/).count(), 0)
    assert.ok(await limited.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth))
    await page.getByRole('button', { name: 'Conversation', exact: true }).click()
    await result.waitFor()
    assert.equal(await page.getByText(limit, { exact: true }).count(), 0)
    assert.ok((await log.innerText()).includes('Request from support'))
    assert.ok(!(await log.innerText()).includes('wfrun_check-A'))
    await page.getByRole('button', { name: 'Context', exact: true }).click()
    await context.getByText('Original handoff', { exact: true }).click()
    assert.equal(await original.textContent(), host.handoff.text)

    // Replay the requests leading up to the denied file as a recorded workflow.
    const denial = requests.findIndex(({ status }) => status === 403)
    assert.ok(denial >= 3)
    const workers = requests.slice(0, denial + 1).map(({ path, startedAt, endedAt }, i) => ({
      id: 'request-' + i, label: path.split('/').at(-1), status: i === denial ? 'down' : 'done', runtime: 'cli',
      startedAt, endedAt,
    }))
    const failed = workers.at(-1)
    failed.reason = reason
    const routes = workers.map(({ id, label }, i) => ({
      id, from: workers[i - 1]?.label ?? 'entry', to: label, sources: i ? [workers[i - 1].id] : [],
    }))
    host.review({
      id: 'history', status: 'failed', workers, routes, outcome: { kind: 'failed', reason },
      startedAt: workers[0].startedAt, completedAt: failed.endedAt,
    })
    await page.goto(new URL('/?review#run=history&step=' + failed.id + '&mode=map', page.url()).href)
    const current = page.locator('[data-layout="ready"] .react-flow__node [data-current]')
    await current.waitFor()
    await page.waitForFunction(el => {
      const box = el.getBoundingClientRect()
      return [box.top + 8, box.bottom - 8].every(y => el.contains(document.elementFromPoint(box.left + box.width / 2, y)))
    }, await current.elementHandle())
    const toolbar = () => page.locator('.wr-map .react-flow').evaluate(map => {
      const bottom = map.querySelector('.react-flow__renderer').getBoundingClientRect().bottom
      return Array.from(map.querySelectorAll('.react-flow__panel button'), button => {
        const box = button.getBoundingClientRect()
        return box.top >= bottom && box.width >= 44 && box.height >= 44 &&
          button.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
      })
    })
    assert.deepEqual(await toolbar(), [true, true, true, true, true])
    await current.click()
    const cause = page.getByRole('region', { name: 'Step failure' }).getByText(reason, { exact: true })
    await cause.waitFor()
    assert.equal(await page.getByRole('button', { name: 'Why it stopped' }).count(), 0)
    assert.equal(await page.locator('.wr-step-heading .wr-status').count(), 0)
    assert.equal(await page.getByRole('region', { name: 'Timeline' }).count(), 0)
    await page.getByRole('button', { name: /^Timeline/ }).press('Enter')
    await page.getByRole('region', { name: 'Timeline' }).waitFor()
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none', 'A pane opened with a key shows where the focus went')
    assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).boxShadow), 'none', 'The frame would cut off a halo around the pane')
    await page.getByRole('button', { name: 'Close run details' }).click()
    await cause.waitFor()

    // Keep every connector inside the map after fitting the graph next to
    // the transcript, even when the route wraps past the rightmost card.
    host.review({
      id: 'history', status: 'failed', workers: workers.slice(-3),
      routes: [{ ...routes.at(-3), from: 'entry', sources: [] }, ...routes.slice(-2)],
      outcome: { kind: 'failed', reason },
    })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.reload()
    await page.getByRole('button', { name: 'Graph', exact: true }).click()
    await current.waitFor()
    // Beside the transcript too, the buttons never cover a step.
    assert.deepEqual(await toolbar(), [true, true, true, true, true])
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom In' }).click()
    // The edge now cuts steps off. Reaching one with a keyboard must not
    // scroll the drawing, because nothing would scroll it back.
    assert.deepEqual(await page.locator('.wr-map .react-flow__renderer').evaluate(frame => {
      const room = frame.getBoundingClientRect()
      const cut = Array.from(frame.querySelectorAll('.react-flow__node')).filter(step => {
        const box = step.getBoundingClientRect()
        const seen = box.right > room.left && box.left < room.right && box.bottom > room.top && box.top < room.bottom
        return seen && (box.left < room.left || box.right > room.right || box.top < room.top || box.bottom > room.bottom)
      })
      for (const step of cut) step.focus()
      return [cut.length > 0, frame.scrollLeft, frame.scrollTop]
    }), [true, 0, 0])
    await page.getByRole('button', { name: 'Fit View', exact: true }).click()
    await page.waitForFunction(() => {
      const frame = document.querySelector('.wr-map .react-flow__renderer').getBoundingClientRect()
      const paths = document.querySelectorAll('.wr-map .react-flow__edge-path')
      return paths.length === 2 && Array.from(paths).every(path => {
        const box = path.getBoundingClientRect()
        return box.left > frame.left && box.right < frame.right && box.top > frame.top && box.bottom < frame.bottom
      })
    })

    await cause.waitFor()
    const graph = page.getByRole('region', { name: 'Execution graph' })
    const prior = page.locator('.wr-map .react-flow__node').first()
    await prior.press('Enter')
    await cause.waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: 'Data', exact: true }).click()
    const data = page.getByRole('region', { name: 'Data', exact: true })
    await data.waitFor()
    const params = new URLSearchParams(new URL(page.url()).hash.slice(1))
    assert.equal(params.get('mode'), 'map')
    assert.equal(params.get('step'), workers.at(-3).id)
    assert.equal(params.get('tab'), 'Data')
    await page.reload()
    await current.waitFor()
    await data.waitFor()
    const left = await graph.boundingBox(), right = await data.boundingBox()
    assert.ok(left && right && left.x + left.width <= right.x)
    const camera = page.locator('.wr-map .react-flow__viewport')
    const initial = await camera.getAttribute('style')
    await page.getByRole('button', { name: 'Zoom In' }).click()
    await page.waitForFunction(([el, before]) => el.getAttribute('style') !== before, [await camera.elementHandle(), initial])
    const zoomed = await camera.getAttribute('style')
    await page.keyboard.press('Escape')
    await graph.waitFor({ state: 'hidden' })
    await data.waitFor()
    assert.equal(await camera.boundingBox(), null)
    await page.getByRole('button', { name: 'Graph', exact: true }).click()
    await current.waitFor()
    assert.equal(await camera.getAttribute('style'), zoomed)

    // A closed run can still have a worker with no final journal entry.
    const interrupted = { ...workers[0], status: 'running', endedAt: undefined }
    const publication = { ...workers[1], label: 'Package', runtime: 'graph-check' }
    host.review({
      id: 'history', status: 'failed', workers: [interrupted, publication], routes: routes.slice(0, 2),
      startedAt: interrupted.startedAt, completedAt: failed.endedAt, outcome: { kind: 'failed', reason },
      checks: [{ nodeId: publication.id, status: 'done', pass: true, outputs: { files: [host.stylesheet], status: 'retained' } }],
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(new URL('/?incomplete#run=history&step=' + interrupted.id + '&tab=Files', page.url()).href)
    const missing = scope => scope.getByText('No final result', { exact: true }).waitFor()
    await missing(page.getByRole('navigation', { name: 'Choose step' }))
    await page.setViewportSize({ width: 1280, height: 800 })
    await missing(page.locator('.wr-step-heading'))
    // Both cards fit at full size above one another beside this inspector.
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.getByRole('button', { name: 'Graph', exact: true }).click()
    await graph.waitFor()
    await page.waitForFunction(() => {
      const nodes = [...document.querySelectorAll('.wr-map .react-flow__node')]
      const [first, last] = nodes.map(node => node.getBoundingClientRect())
      return nodes.length === 2 && first.bottom < last.top &&
        nodes.every(node => node.getBoundingClientRect().width >= node.offsetWidth - 1)
    })
    await page.keyboard.press('Escape')
    await graph.waitFor({ state: 'hidden' })
    await page.setViewportSize({ width: 390, height: 844 })
    await limited.getByRole('button', { name: 'Open conversation' }).waitFor()
    const related = page.getByRole('region', { name: 'Files saved by Package' })
    await related.getByRole('button', { name: /styles\.css/ }).click()
    await page.getByRole('link', { name: /^Download/ }).waitFor()
    assert.ok(page.url().endsWith('#run=history&step=' + publication.id + '&tab=Files&file=0.styles'))

    // A self-check can exit successfully because the verifier will run the commands.
    const note = 'verify runs these commands at the gated head in the prepared case image'
    host.review({
      id: 'deferred', status: 'done', workers: [{ ...publication, label: 'Self-check' }],
      startedAt: publication.startedAt, completedAt: publication.endedAt,
      checks: [{ nodeId: publication.id, status: 'done', pass: true, exitCode: 0, json: { ran: false, note, self_check: [] } }],
    })
    await page.goto(new URL('/?deferred#run=deferred&step=' + publication.id + '&tab=Result', page.url()).href)
    await page.getByText(note, { exact: true }).waitFor()
    await page.locator('.wr-step-heading').getByText('Not run').waitFor()
    assert.equal(await page.locator('.wr-inspector').getByText('Passed', { exact: true }).count(), 0)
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
    const saved = result.getByRole('region', { name: 'Saved files' })
    await saved.getByRole('button', { name: /styles\.css/ }).waitFor()
    host.refuse('file', 409)
    await saved.getByRole('button', { name: /styles\.css/ }).click()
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
    assert.equal(await restoredMap.evaluate(el => getComputedStyle(el).outlineStyle), 'none', 'A focus the reader did not ask for draws no ring')
    const graphLink = page.url()
    await button(/^Run details$/).click()
    await page.getByRole('region', { name: 'Run details', exact: true }).waitFor()
    await button(/^Close run details$/).click()
    await restoredMap.waitFor()
    assert.equal(page.url(), graphLink)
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
