import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

/** Exercise the installed public hook against a real, controllable event stream. */
export async function verifySessionReconnect(consumerDir) {
  const root = await mkdtemp(join(consumerDir, '.session-reconnect-'))
  await writeFile(join(root, 'index.html'), '<div id="root"></div><script type="module" src="/main.jsx"></script>')
  await writeFile(join(root, 'main.jsx'), `import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useSessionStream } from '@tangle-network/sandbox-ui/hooks';
function App() {
  const [sessionId, select] = useState('first');
  const [admitted, onAdmission] = useState(false);
  const [delivery, setDelivery] = useState(null);
  const { messages, partMap, send, connected, reconnecting, error, errorCode, isStreaming } = useSessionStream({ apiUrl: location.origin, token: 'example', sessionId });
  const staleHistory = messages.some(m => m.id === 'first-history');
  const text = messages.flatMap(m => partMap[m.id] ?? []).map(p => p.type === 'tool' ? p.tool + ' ' + p.state.status : p.text).join(' | ');
  const state = { sessionId, connected, reconnecting, errorCode, error, isStreaming, admitted, delivery, staleHistory, text };
  return <>
    <button onClick={() => send('Test').then(() => onAdmission(true))}>Send</button>
    <button onClick={() => send('Check links', { turnId: 'check-links-1' }).then(
      () => setDelivery('accepted'), err => setDelivery(err.code ?? 'failed')
    )}>Check links</button>
    <button onClick={() => select('second')}>Switch chat</button>
    <button onClick={() => select('running')}>Open the running chat</button>
    <output>{JSON.stringify(state)}</output>
  </>;
}
function Tab({ sessionId }) {
  useSessionStream({ apiUrl: location.origin, token: 'example', sessionId });
  return null;
}
const tabs = Number(new URLSearchParams(location.search).get('tabs'));
createRoot(document.getElementById('root')).render(tabs
  ? Array.from({ length: tabs }, (_, n) => <Tab key={n} sessionId={'tab-' + n}/>)
  : <App/>);`)
  let peer
  const attempts = new Map()
  const posted = []
  let accept = true
  let resolveSend
  let resolveHistory
  const requestedHistory = new Promise(resolve => { resolveHistory = resolve })
  let holdSecond = true
  const requestedSend = new Promise(resolve => { resolveSend = resolve })
  let resolveSecond
  const requestedSecond = new Promise(resolve => { resolveSecond = resolve })
  // A turn that began before the page opened: its question is in the history, its work is in the replay.
  const question = { info: { id: 'question', role: 'user' }, parts: [{ type: 'text', text: 'Audit the links' }] }
  const answer = { info: { id: 'running-turn', role: 'assistant' }, parts: [{ type: 'text', text: 'No link is broken' }] }
  let finished = false
  const frame = (type, properties, extra) => `event: ${type}\ndata: ${JSON.stringify({ type, properties, ...extra })}\n\n`
  const part = (fields, partText) =>
    frame('message.part.updated', { part: { messageID: 'running-turn', ...fields } }, partText && { partText })
  let replay = [
    part({ id: 'thought', type: 'reasoning', text: 'Read the' }, 'full'),
    part({ id: 'thought', type: 'reasoning', text: ' sitemap' }, 'suffix'),
    part({ id: 'crawl', type: 'tool', tool: 'bash', state: { status: 'completed' } }),
  ].join('')
  const server = await createServer({ configFile: false, root, logLevel: 'error', plugins: [{ name: 'session-peer', configureServer(vite) {
    vite.middlewares.use('/agents', (req, res) => {
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname !== '/events') {
        res.setHeader('content-type', 'application/json')
        if (req.method === 'GET' && url.pathname === '/sessions/first/messages' && resolveHistory) {
          resolveHistory(() => res.end(JSON.stringify([{ info: { id: 'first-history', role: 'user' }, parts: [] }])))
          resolveHistory = null
          return
        }
        if (req.method === 'POST' && url.pathname === '/sessions/first/messages') {
          req.resume()
          resolveSend(() => res.end(JSON.stringify({ info: { id: 'first-turn' } })))
          return
        }
        if (req.method === 'POST' && url.pathname === '/sessions/second/messages') {
          let body = ''
          req.setEncoding('utf8')
          req.on('data', chunk => { body += chunk })
          req.on('end', () => {
            posted.push(JSON.parse(body))
            res.end(JSON.stringify(posted.length === 1 ? {} : {
              processing: true, userMessageId: 'second-user', parts: [],
              info: { id: 'second-turn', role: 'assistant', timestamp: new Date().toISOString() },
            }))
          })
          return
        }
        if (url.pathname === '/sessions/running') {
          return res.end(JSON.stringify(finished ? {} : { activeExecutionId: 'running-turn', reconnectable: true }))
        }
        if (url.pathname === '/sessions/running/messages') {
          return res.end(JSON.stringify(finished ? [question, answer] : [question]))
        }
        return res.end(url.pathname.endsWith('/messages') ? '[]' : '{}')
      }
      const attach = () => {
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        res.write(': connected\n\n')
        peer = res
        if (url.searchParams.get('sessionId') !== 'running') return
        res.write(url.searchParams.get('replayExecutionIds') === 'running-turn'
          ? replay
          : part({ id: 'crawl', type: 'tool', tool: 'bash', state: { status: 'running' } }))
      }
      const chat = url.searchParams.get('sessionId')
      attempts.set(chat, [...(attempts.get(chat) ?? []), Date.now()])
      if (holdSecond && url.searchParams.get('sessionId') === 'second') { resolveSecond(attach); return }
      if (accept) attach()
      else { res.writeHead(503); res.end() }
    })
  } }] })
  const browser = await chromium.launch()
  try {
    await server.listen(0)
    const page = await browser.newPage()
    await page.clock.install()
    await page.goto(server.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' })
    const wait = expected => page.waitForFunction(fields => {
      const text = document.querySelector('output')?.textContent
      if (!text) return false
      const state = JSON.parse(text)
      return Object.entries(fields).every(([key, value]) => state[key] === value)
    }, expected, { timeout: 12_000 })
    await wait({ connected: true, reconnecting: false })
    accept = false
    peer.end()
    await wait({ connected: false, reconnecting: true, errorCode: 'SESSION_STREAM_CLOSED' })
    await wait({ connected: false, reconnecting: true, errorCode: 'HTTP_503' })
    accept = true
    await wait({ connected: true, reconnecting: false, error: null, errorCode: null })
    await page.getByRole('button', { name: 'Send' }).click()
    const admitFirst = await requestedSend
    peer.end()
    await wait({ reconnecting: true })
    const changing = page.waitForRequest(request => request.url().includes('sessionId=second'), { timeout: 10_000 })
    await page.getByRole('button', { name: 'Switch chat' }).click()
    await changing
    await wait({ sessionId: 'second', connected: false, reconnecting: false, error: null, errorCode: null, isStreaming: false })
    holdSecond = false
    const attachSecond = await requestedSecond
    attachSecond()
    await wait({ connected: true, reconnecting: false, errorCode: null })
    const sendHistory = await requestedHistory
    sendHistory()
    admitFirst()
    await wait({ admitted: true, isStreaming: false })
    const retry = page.waitForRequest(request => request.url().includes('sessionId=second'), { timeout: 10_000 })
    peer.end()
    const cursor = new URL((await retry).url()).searchParams
    assert.equal(cursor.get('executionId'), null, 'another chat’s admission must not select this reconnect cursor')
    assert.equal(cursor.get('replayExecutionIds'), null)
    await wait({ connected: true, staleHistory: false })

    // Ask twice under the same key. The first 200 lost its receipt.
    const check = page.getByRole('button', { name: 'Check links' })
    await check.click()
    await wait({ delivery: 'ADMISSION_UNCONFIRMED', isStreaming: false, text: '' })
    assert.equal(posted.length, 1)
    assert.equal(posted[0].turnId, 'check-links-1')
    await check.click()
    await wait({ delivery: 'accepted', error: null, text: 'Check links' })
    assert.deepEqual(posted, [posted[0], posted[0]])

    await page.getByRole('button', { name: 'Open the running chat' }).click()
    await wait({ isStreaming: true, text: 'Audit the links | Read the sitemap | bash completed' })

    // A quiet turn keeps its connection for as long as its runtime sends a sign of life. A server that has
    // sent none is not measured by one. A runtime from before December 2026 sends an event every 30 s.
    const quiet = peer
    const minutes = async (count, everySeconds, sign) => {
      for (let passed = 0; passed < count * 60; passed += everySeconds) {
        await page.clock.fastForward(everySeconds * 1000)
        if (sign) quiet.write(sign)
        await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 100)))
      }
      await wait({ connected: true, reconnecting: false, errorCode: null })
      assert.equal(peer, quiet, `a quiet connection was cut: ${sign ?? 'no sign of life'}`)
    }
    await minutes(5, 60)
    await minutes(5, 30, frame('heartbeat', { timestamp: 0 }))
    await minutes(10, 15, ': heartbeat\n\n')

    // The network dies without closing the connection: no bytes and no end. What the turn wrote meanwhile
    // arrives over the next connection, and what was shown before stays there once.
    replay += part({ id: 'verdict', type: 'text', text: 'Two links are broken' })
    await page.clock.fastForward(50_000)
    await wait({ reconnecting: true, errorCode: 'SESSION_STREAM_SILENT', isStreaming: true })
    await wait({ connected: true, reconnecting: false, errorCode: null,
      text: 'Audit the links | Read the sitemap | bash completed | Two links are broken' })
    assert.notEqual(peer, quiet)
    finished = true
    peer.write(frame('session.idle', { executionId: 'running-turn' }))
    await wait({ isStreaming: false, text: 'Audit the links | No link is broken' })

    // An outage refuses many chats at the same moment. They come back spread out, and later each time.
    await page.close()
    accept = false
    attempts.clear()
    const outage = await browser.newPage()
    await outage.goto(`${server.resolvedUrls.local[0]}?tabs=20`, { waitUntil: 'domcontentloaded' })
    for (let tries = 0; tries < 200; tries++) {
      if (attempts.size === 20 && [...attempts.values()].every(times => times.length >= 4)) break
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    const waits = step => [...attempts.values()].map(times => times[step + 1] - times[step])
    const spread = waits(0)
    assert.equal(spread.length, 20)
    assert.ok(Math.max(...spread) - Math.min(...spread) > 500, `first waits ${spread}`)
    const mean = step => waits(step).reduce((sum, wait) => sum + wait, 0) / 20
    assert.ok(mean(0) < mean(1) && mean(1) < mean(2), `mean waits ${[mean(0), mean(1), mean(2)]}`)
  } finally {
    peer?.end()
    await browser.close()
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
}
