/** Public packed hook over actual HTTP pages and native SSE; no substituted hook or transport. */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { build } from 'vite'
import { chromium } from 'playwright'

const consumer = process.env.RUNTIME_VIEWER_CONSUMER
assert.ok(consumer, 'Use a fresh installed package consumer')
const frame = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
const row = (seq, text, extra = {}) => ({ seq, at: new Date(Date.UTC(2026, 9, 30, 0, 0, seq)).toISOString(), attempt: seq + 1, event: { kind: 'text_delta', text }, ...extra })
async function bundle(scratch) {
  const entry = resolve(scratch, 'history.jsx')
  await writeFile(entry, `import React,{useLayoutEffect,useState}from'react';import{createRoot}from'react-dom/client';import{useAgentStream}from'@tangle-network/sandbox-ui/run';
function Host() {
  const [alive,setAlive]=useState(true), [agent,setAgent]=useState('agent'), [replay,setReplay]=useState()
  const [initialPage,startAt]=useState(), [prefetchEarlier,includeEarlier]=useState(false)
  const state=useAgentStream('/'+agent,undefined,{
    url:'/history?node='+agent,alive,initialPage,prefetchEarlier,supportsHead:agent==='offsets',
    onLiveTail:rows=>(window.tails??=[]).push(rows.at(-1)?.seq)
  },replay)
  useLayoutEffect(()=>{
    (window.commits??=[]).push({agent,ids:state.entries.map(item=>item.id),generation:state.generation,loading:state.history?.loading})
  },[agent,state])
  return <>
    <output data-state>{JSON.stringify(state)}</output>
    <button onClick={()=>setReplay({through:Date.UTC(2026,9,30,0,0,9)})}>Through 9</button>
    <button onClick={()=>setReplay(undefined)}>Unfreeze</button>
    <button onClick={()=>state.history?.beginningPage()}>Beginning</button>
    <button onClick={()=>state.history?.latest()}>Latest</button>
    <button onClick={()=>state.history?.older()}>Older</button>
    <button onClick={()=>state.history?.newer()}>Newer</button>
    <button onClick={()=>setAlive(false)}>Settle</button>
    <button onClick={()=>setAgent('offsets')}>Archived offsets</button>
    <button onClick={()=>startAt('latest')}>Open outcome</button>
    <button onClick={()=>includeEarlier(true)}>Include earlier pages</button>
    <button onClick={()=>{setAlive(true);setAgent('other')}}>Select other</button>
  </>
}
createRoot(document.getElementById('host')).render(<Host/>);`)
  const built = await build({ configFile: false, logLevel: 'silent', define: { 'process.env.NODE_ENV': JSON.stringify('production') }, build: { write: false, lib: { entry, formats: ['es'], fileName: () => 'host.js' }, rollupOptions: { output: { chunkFileNames: 'host/[name]-[hash].js' } } } })
  return new Map((Array.isArray(built) ? built : [built]).flatMap(result => result.output).map(item => [item.fileName, item.type === 'chunk' ? item.code : item.source]))
}
function protocol(chunks) {
  const requests = [], clients = new Set()
  let rows = Array.from({ length: 2060 }, (_, seq) => row(seq, `Original row ${seq}`)), generation = 'original', alive = true, delay = 0
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname.startsWith('/assets/')) { res.setHeader('content-type', 'text/javascript'); return res.end(chunks.get(url.pathname.slice(8))) }
    if (url.pathname === '/') return res.end('<!doctype html><div id="host"></div><script type="module" src="/assets/host.js"></script>')
    if (url.pathname === '/favicon.ico') return res.writeHead(204).end()
    requests.push({ path: url.pathname, query: Object.fromEntries(url.searchParams) })
    if (url.pathname === '/history') {
      if (url.searchParams.get('node') === 'other') return setTimeout(()=>res.writeHead(403).end('refused'),250)
      const limit = Number(url.searchParams.get('limit')), before = url.searchParams.get('before'), after = url.searchParams.get('after')
      const selected = url.searchParams.get('head') === '1' ? rows.slice(0, limit)
        : before !== null ? rows.filter(item => item.seq < Number(before)).slice(-limit) : after !== null ? rows.filter(item => item.seq > Number(after)).slice(0, limit) : rows.slice(-limit)
      return setTimeout(() => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ generation, events: selected, firstSeq: selected[0]?.seq ?? null, lastSeq: selected.at(-1)?.seq ?? null, hasEarlier: !!selected[0]?.seq, hasMore: !!selected.length && selected.at(-1).seq < rows.at(-1).seq, alive })) }, delay)
    }
    if (!['/agent', '/offsets', '/other'].includes(url.pathname)) return res.writeHead(404).end()
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' }); res.write(': connected\n\n')
    clients.add(res); res.on('close', () => clients.delete(res))
  })
  return { server, requests, clients, send(event, value) { for (const res of clients) res.write(frame(event, value)) }, close() { for (const res of clients) res.end() },
    reset(value, next) { generation = value; rows = next; this.send('reset', { generation }); this.send('rows', { generation, events: rows, lastSeq: rows.at(-1)?.seq, alive }) },
    settle() { alive = false; delay = 250 }, generation: () => generation }
}
const state = page => page.locator('[data-state]').textContent().then(JSON.parse)
const wait = (page, check) => page.waitForFunction(check)

test('packed bounded history keeps native cursor, identity, settlement and refusal semantics', { timeout: 90_000 }, async () => {
  const scratch = await mkdtemp(resolve(consumer, '.history-host-')), chunks = await bundle(scratch), wire = protocol(chunks)
  await new Promise(resolve => wire.server.listen(0, '127.0.0.1', resolve))
  const browser = await chromium.launch({ headless: true }), page = await browser.newPage()
  try {
    await page.goto(`http://127.0.0.1:${wire.server.address().port}/`)
    await wait(page, () => document.querySelector('[data-state]')?.textContent)
    assert.ok((await state(page)).history, 'the public hook owns actual bounded history, rather than a local consumer engine')
    await wait(page, () => { const s = JSON.parse(document.querySelector('[data-state]').textContent); return !s.history.loading && s.entries.length === 200 })
    assert.equal((await state(page)).entries[0].content, 'Original row 1860')
    assert.equal((await state(page)).lastSeq, 2059)
    assert.deepEqual(await page.evaluate(() => window.tails), [2059])
    const readCount = wire.requests.filter(item => item.path === '/history').length
    await page.waitForTimeout(1200)
    assert.equal(wire.requests.filter(item => item.path === '/history').length, readCount, 'a live tail does not poll HTTP')
    assert.equal(wire.clients.size, 1, JSON.stringify(wire.requests))
    assert.equal(wire.requests.filter(item => item.path === '/agent').length, 1)
    await page.getByRole('button', { name: 'Older', exact: true }).click()
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries.length === 400)
    assert.equal((await state(page)).entries[0].content, 'Original row 1660')
    await page.waitForFunction(() => JSON.parse(document.querySelector('[data-state]').textContent).history.reading)
    assert.equal(wire.clients.size, 0, 'reading older history suspends the live connection')
    // Crossing the 2,000-row limit in either direction must leave a cursor for
    // the rows the reader can actually see, including the page just evicted.
    for (const first of [1460, 1260, 1060, 860, 660, 460, 260, 60, 0]) {
      await page.getByRole('button', { name: 'Older', exact: true }).click()
      await page.waitForFunction(first => JSON.parse(document.querySelector('[data-state]').textContent).entries[0]?.content === `Original row ${first}`, first)
    }
    const oldest = await state(page)
    assert.equal(oldest.lastSeq, 1999)
    assert.equal(oldest.history.more, true)
    await page.getByRole('button', { name: 'Newer', exact: true }).click()
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries.at(-1)?.content === 'Original row 2059')
    assert.equal((await state(page)).entries[0].content, 'Original row 60')
    await page.getByRole('button', { name: 'Beginning', exact: true }).click()
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries[0]?.content === 'Original row 0')
    assert.equal((await state(page)).entries.length, 200)
    assert.deepEqual(await page.evaluate(() => window.tails), [2059], 'historical reads cannot signal live activity')
    await page.getByRole('button', { name: 'Newer', exact: true }).click()
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries.length === 400)
    assert.equal((await state(page)).entries.at(-1).content, 'Original row 399')
    await page.getByRole('button', { name: 'Latest', exact: true }).click()
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries[0]?.content === 'Original row 1860')
    while (!wire.clients.size) await page.waitForTimeout(20)
    wire.reset('zero-generation', [row(0, 'Sequence zero survives')])
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries[0]?.content === 'Sequence zero survives')
    const connects = () => wire.requests.filter(item => item.path === '/agent')
    const connected = connects().length
    wire.close()
    // The page waits a second before it connects again, and longer on a busy machine.
    while (connects().length === connected) await page.waitForTimeout(20)
    assert.equal(connects().at(-1).query.after, '0', 'reconnect includes the actual zero cursor')
    assert.equal(connects().at(-1).query.generation, 'zero-generation')
    wire.send('rows', { generation: 'zero-generation', events: [row(1, '', { stream: 'a', attempt: 1, event: { kind: 'tool_call', toolCallId: 'same', toolName: 'bash', args: { command: 'first' } } }), row(2, '', { stream: 'a', attempt: 1, event: { kind: 'tool_result', toolCallId: 'same', status: 'error', exitCode: 127, result: { error: 'first failed' } } }), row(3, '', { stream: 'a', attempt: 2, event: { kind: 'tool_call', toolCallId: 'same', toolName: 'command_execution' } }), row(4, '', { stream: 'a', attempt: 2, event: { kind: 'tool_result', toolCallId: 'same', exitCode: 0, result: 'second succeeded' } }), row(5, '', { stream: 'b', attempt: 1, event: { kind: 'tool_call', toolCallId: 'same', toolName: 'bash' } }), row(6, '', { stream: 'b', attempt: 1, event: { kind: 'tool_result', toolCallId: 'same', result: { isError: true, error: 'other session failed' } } })], lastSeq: 6, alive: true })
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).lastSeq === 6)
    const tools = (await state(page)).entries.filter(item => item.kind === 'tool')
    assert.equal(tools.length, 3); assert.equal(new Set(tools.map(item => item.id)).size, 3)
    assert.deepEqual(tools.map(item => item.call.status), ['error', 'success', 'error'])
    assert.deepEqual(tools.map(item => item.command), [{ exitCode: 127, output: 'first failed' }, { exitCode: 0, output: 'second succeeded' }, undefined])
    assert.ok(tools[0].call.output.includes('first failed') && tools[2].call.output.includes('other session failed'))
    // Resumed controllers can replay completed call IDs at new cursors.
    // Finish the second observation on a later page, repeating its boundary.
    const observe = seq => row(seq, '', { stream: 'lead', attempt: 1, event: {
      kind: 'tool-call', toolCallId: 'observe', toolName: 'observe_agent', args: { agent: 'reader' },
    } })
    const reply = (seq, result) => row(seq, '', { stream: 'lead', attempt: 1, event: {
      kind: 'tool-result', toolCallId: 'observe', result,
    } })
    wire.send('rows', { generation: 'zero-generation', events: [observe(7), reply(8, 'waiting'), observe(9)], lastSeq: 9 })
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).lastSeq === 9)
    const pair = (await state(page)).entries.slice(-2)
    assert.deepEqual(pair.map(item => item.call.status), ['success', 'running'])
    assert.notEqual(pair[0].id, pair[1].id)
    assert.deepEqual(pair[1].repeatOf, { id: pair[0].id, at: pair[0].at })
    wire.send('rows', { generation: 'zero-generation', events: [observe(9), reply(10, 'ready'), observe(11), reply(12, 'ready')], lastSeq: 12 })
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).lastSeq === 12)
    const observed = (await state(page)).entries.filter(item => item.name === 'observe_agent')
    assert.deepEqual(observed.map(item => item.call.output), ['waiting', 'ready', 'ready'])
    assert.deepEqual(observed.map(item => item.seq), [7, 9, 11], 'workflow links use each start cursor')
    assert.equal(observed[1].id, pair[1].id)
    assert.equal(observed[2].repeatOf.id, pair[0].id)
    assert.equal(new Set(observed.map(item => item.call.id)).size, 3)
    // Selecting the earlier instant must restore the second in-flight
    // observation, even though the later output is already in memory.
    const requests = wire.requests.length
    await page.getByRole('button', { name: 'Through 9' }).click()
    const frozen = await state(page)
    assert.equal(frozen.lastSeq, 12)
    assert.deepEqual(frozen.entries.slice(-2), pair)
    await page.getByRole('button', { name: 'Unfreeze' }).click()
    assert.deepEqual((await state(page)).entries.slice(-3), observed)
    assert.equal(wire.requests.length, requests)
    // Retained child streams have sparse full snapshots and reuse the *same* part ID
    // after a tool. Exercise them across native SSE frames, including a replayed cursor.
    const update = (seq, part, delta) => ({
      seq, at: row(seq).at, stream: 'child', attempt: 1, type: 'message.part.updated',
      data: { type: 'message.part.updated', part: { sessionID: 's', messageID: 'm', id: 'part', ...part }, delta },
    })
    const text = (seq, value, delta, messageID = 'm') => update(seq, { type: 'text', text: value, messageID }, delta)
    const tool = (seq, state) => update(seq, { type: 'tool', id: 't', tool: 'read', callID: 'call', state })
    wire.reset('native', [text(0, 'Read the')])
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries[0]?.content === 'Read the')
    const initial = (await state(page)).entries[0]
    wire.send('rows', { generation: 'native', events: [
      text(1, 'Read the report.', 't.', 'rotated'), tool(2, { status: 'running', input: { path: 'report' }, time: { start: 2000 } }),
    ], lastSeq: 2 })
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).lastSeq === 2)
    const open = (await state(page)).entries
    assert.deepEqual(open[0], { ...initial, content: 'Read the report.' })
    assert.equal(open[1].call.status, 'running')
    const delta = row(8, 'yes', { attempt: 2 })
    wire.send('rows', { generation: 'native', events: [
      tool(3, { status: 'completed', output: 'ok', time: { start: 2000, end: 2350 } }),
      text(4, 'The '), text(5, 'The report is complete.', '.'), text(6, 'The report is complete.', '.'),
      row(7, '', { event: { kind: 'user', text: 'Confirmed?' } }), delta,
    ], lastSeq: 8 })
    wire.send('rows', { generation: 'native', events: [delta, { ...delta, seq: 9 }], lastSeq: 9 })
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).lastSeq === 9)
    const shown = (await state(page)).entries
    assert.equal(shown.length, 5)
    assert.deepEqual(shown.filter(e => e.kind === 'message').map(e => [e.role, e.content]), [
      ['assistant', 'Read the report.'], ['assistant', 'The report is complete.'], ['user', 'Confirmed?'], ['assistant', 'yesyes'],
    ])
    assert.equal(new Set(shown.map(e => e.id)).size, shown.length)
    assert.deepEqual(shown[1].call, { ...open[1].call, status: 'success', output: 'ok', duration: 350 })
    // A resumed result can know the exit code without knowing either input or output.
    wire.send('rows', { generation: 'native', window: 'recorded-tail', events: [
      update(10, { type: 'tool', id: 'resumed', tool: 'bash', callID: 'late', state: {
        status: 'error', input: {}, output: null, metadata: { argsCaptured: false, outputCaptured: false, exitCode: 127 },
      } }),
    ], lastSeq: 10 })
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).lastSeq === 10)
    const partial = await state(page)
    assert.equal(partial.recording, 'tail')
    const resumed = partial.entries.at(-1)
    assert.deepEqual(resumed.command, { exitCode: 127 })
    assert.equal(resumed.input, undefined)
    assert.equal(resumed.call.output, undefined)
    wire.send('rows', { generation: 'native', window: 'verified-native', coverage: { status: 'complete' }, events: [], lastSeq: 10 })
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).recording === 'complete')
    // A heartbeat updates one liveness notice. It cannot manufacture calls, reopen a
    // settled result, or split cumulative text while another tool is running.
    const pulse = (seq, elapsedMs) => ({ seq, stream: 'child', attempt: 1, type: 'tool-heartbeat',
      data: { partId: 'background', toolName: 'bash', elapsedMs } })
    wire.reset('activity', [text(0, 'Checking'), pulse(1, 7500)])
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).generation === 'activity' && JSON.parse(document.querySelector('[data-state]').textContent).lastSeq === 1)
    const progress = (await state(page)).entries
    assert.equal(progress[1]?.kind, 'notice')
    wire.send('rows', { generation: 'activity', events: [
      pulse(2, 69585), text(3, 'Checking now.'), tool(4, { status: 'failed', error: 'refused', time: { start: 2000, end: 2400 } }),
      tool(5, { status: 'running' }), update(6, { type: 'text', role: 'user', text: 'Try' }),
      update(7, { type: 'text', role: 'user', text: 'Try again.' }), text(8, 'Yes.'), text(9, undefined, ' Yes.'),
      update(10, { type: 'text', sessionID: 'other', text: 'Different session.' }),
      update(11, { type: 'tool', sessionID: 'other', callID: 'call', tool: 'read', state: { status: 'completed' } }),
    ], lastSeq: 11 })
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).lastSeq === 11)
    const activity = (await state(page)).entries
    const notices = activity.filter(e => e.kind === 'notice')
    assert.equal(notices.length, 1)
    assert.equal(notices[0].id, progress[1].id)
    assert.match(notices[0].text, /bash running for 1m/)
    assert.deepEqual(activity.filter(e => e.kind === 'message').map(e => [e.role, e.content]), [
      ['assistant', 'Checking now.'], ['user', 'Try again.'], ['assistant', 'Yes. Yes.'], ['assistant', 'Different session.'],
    ])
    const calls = activity.filter(e => e.kind === 'tool')
    assert.deepEqual(calls.map(e => e.call.status), ['error', 'success'])
    assert.equal(calls[0].call.output, 'refused')
    assert.equal(calls[0].at, Date.parse(row(4).at), 'a result-only observation cannot appear before its arrival')
    assert.equal(new Set(activity.map(e => e.id)).size, activity.length)
    const fragment = seq => ({ seq, stream: 'child', attempt: 1, type: 'raw',
      data: { type: 'raw', event: { type: 'text', part: { id: 'same', type: 'text', text: 'go' } } } })
    const thinking = (seq, value) => update(seq, { type: 'reasoning', text: value })
    const starting = pulse(3, 2500)
    wire.reset('fragments', [
      thinking(0, 'Plan'), thinking(1, 'Plan the check.'), tool(2, { status: 'running' }),
      { ...starting, data: { ...starting.data, partId: 't' } },
    ])
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).generation === 'fragments' && JSON.parse(document.querySelector('[data-state]').textContent).lastSeq === 3)
    assert.deepEqual((await state(page)).entries.map(e => e.kind), ['reasoning', 'tool', 'notice'])
    wire.send('rows', { generation: 'fragments', events: [
      tool(4, { status: 'completed', output: 'found' }), fragment(5), fragment(6),
    ], lastSeq: 6 })
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).lastSeq === 6)
    const completed = (await state(page)).entries
    assert.deepEqual(completed.map(e => e.kind), ['reasoning', 'tool', 'message'])
    assert.equal(completed[0].text, 'Plan the check.')
    assert.equal(completed[1].call.output, 'found')
    assert.equal(completed[2].content, 'gogo')
    wire.reset('bounded', Array.from({ length: 2005 }, (_, seq) => row(seq, `Bounded row ${seq}`)))
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).lastSeq === 2004)
    assert.equal((await state(page)).entries.length, 2000); assert.equal((await state(page)).entries[0].content, 'Bounded row 5')
    const retained = (await state(page)).entries.map(item => item.id)
    wire.settle(); await page.getByRole('button', { name: 'Settle', exact: true }).click()
    assert.deepEqual((await state(page)).entries.map(item => item.id), retained, 'alive-to-settled preserves the existing window while the final HTTP read is pending')
    await wait(page, () => !JSON.parse(document.querySelector('[data-state]').textContent).alive)
    assert.deepEqual((await state(page)).entries.map(item => item.id), retained)
    // The second record starts after byte 200. A page count cannot double as a cursor.
    wire.reset('offsets', Array.from({ length: 237 }, (_, i) => row(i * 204, 'Offset row ' + i)))
    await page.getByRole('button', { name: 'Archived offsets' }).click()
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries.at(-1)?.content === 'Offset row 199')
    const firstQuery = wire.requests.filter(item => item.path === '/history').at(-1).query
    assert.equal(firstQuery.head, '1')
    assert.equal(firstQuery.before, undefined)
    assert.equal((await state(page)).entries[0].content, 'Offset row 0')
    await page.getByRole('button', { name: 'Newer', exact: true }).click()
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries.length === 237)
    const continuation = wire.requests.filter(item => item.path === '/history').at(-1).query
    assert.equal(continuation.after, String(199 * 204))
    assert.equal(continuation.generation, 'offsets')
    assert.equal(continuation.head, undefined)
    assert.equal((await state(page)).history.more, false)
    // Open the same settled agent at its outcome. It should require one
    // request even when there are more than 2,000 rows in the recording.
    wire.reset('long', Array.from({ length: 2507 }, (_, i) => row(i * 204, 'Part ' + i)))
    const prior = wire.requests.length
    const liveTails = await page.evaluate(() => window.tails)
    await page.getByRole('button', { name: 'Open outcome' }).click()
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries.at(-1)?.content === 'Part 2506')
    assert.deepEqual(wire.requests.slice(prior), [{ path: '/history', query: { node: 'offsets', limit: '200' } }])
    const outcome = await state(page)
    assert.equal(outcome.alive, false)
    assert.equal(outcome.history.earlier, true)
    assert.equal(outcome.entries[0].content, 'Part 2307')
    await page.getByRole('button', { name: 'Older' }).click()
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries[0]?.content === 'Part 2107')
    assert.equal(wire.requests.at(-1).query.before, String(2307 * 204))
    assert.equal(wire.requests.at(-1).query.generation, 'long')
    await page.getByRole('button', { name: 'Beginning' }).click()
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries[0]?.content === 'Part 0')
    await page.getByRole('button', { name: 'Latest' }).click()
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries.at(-1)?.content === 'Part 2506')
    // Changing only the preload preference must open the full bounded
    // recording in one visible step, without moving the outcome.
    const startRead = wire.requests.length
    const startFrame = await page.evaluate(() => window.commits.length)
    await page.getByRole('button', { name: 'Include earlier pages' }).click()
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).entries[0]?.content === 'Part 507')
    const recording = await state(page)
    assert.equal(recording.entries.length, 2000)
    assert.equal(recording.entries.at(-1).content, 'Part 2506')
    assert.equal(recording.history.earlier, true)
    assert.deepEqual(wire.requests.slice(startRead).map(item => item.query.before),
      [undefined, ...[2007, 1507, 1007].map(index => String(index * 204))])
    const visible = await page.evaluate(i => window.commits.slice(i).map(c => c.ids.length).filter(Boolean), startFrame)
    assert.deepEqual([...new Set(visible)], [2000])
    assert.deepEqual(await page.evaluate(() => window.tails), liveTails)
    assert.equal(wire.clients.size, 0)
    await page.getByRole('button', { name: 'Select other', exact: true }).click()
    const first = await page.evaluate(() => window.commits.find(commit => commit.agent === 'other'))
    assert.equal(first.agent, 'other'); assert.deepEqual(first.ids, []); assert.equal(first.generation, undefined); assert.equal(first.loading, true)
    await wait(page, () => JSON.parse(document.querySelector('[data-state]').textContent).error?.includes('HTTP 403'))
    const refused = await state(page)
    assert.equal(refused.entries.length, 0); assert.equal(refused.history.loading, false)
    assert.equal(wire.clients.size, 0)
    assert.equal(wire.requests.filter(item => item.path === '/other').length, 0, 'a refused bootstrap never opens another stream')
  } finally { wire.close(); await browser.close(); await new Promise(resolve => wire.server.close(resolve)); await rm(scratch, { recursive: true, force: true }) }
})
