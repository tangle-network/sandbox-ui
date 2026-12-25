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
  const { messages, partMap, send, connected, reconnecting, error, errorCode, isStreaming } = useSessionStream({ apiUrl: location.origin, token: 'example', sessionId });
  const staleHistory = messages.some(m => m.id === 'first-history');
  const text = messages.flatMap(m => partMap[m.id] ?? []).map(p => p.type === 'tool' ? p.tool + ' ' + p.state.status : p.text).join(' | ');
  const state = { sessionId, connected, reconnecting, errorCode, error, isStreaming, admitted, staleHistory, text };
  return <>
    <button onClick={() => send('Test').then(() => onAdmission(true))}>Send</button>
    <button onClick={() => select('second')}>Switch chat</button>
    <button onClick={() => select('running')}>Open the running chat</button>
    <output>{JSON.stringify(state)}</output>
  </>;
}
createRoot(document.getElementById('root')).render(<App/>);`)
  let peer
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

    await page.getByRole('button', { name: 'Open the running chat' }).click()
    await wait({ isStreaming: true, text: 'Audit the links | Read the sitemap | bash completed' })

    // The network dies without closing the connection: no bytes and no end. What the turn wrote meanwhile
    // arrives over the next connection. A quiet turn whose heartbeats arrive keeps the connection it has.
    const quiet = peer
    for (let beat = 0; beat < 5; beat++) {
      await page.clock.fastForward(15_000)
      quiet.write(': heartbeat\n\n')
      await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 50)))
    }
    assert.equal(peer, quiet, 'heartbeats keep a quiet connection')
    replay += part({ id: 'verdict', type: 'text', text: 'Two links are broken' })
    await page.clock.fastForward(50_000)
    await wait({ reconnecting: true, errorCode: 'SESSION_STREAM_SILENT', isStreaming: true })
    await wait({ connected: true, reconnecting: false, errorCode: null,
      text: 'Audit the links | Read the sitemap | bash completed | Two links are broken' })
    assert.notEqual(peer, quiet)
    finished = true
    peer.write(frame('session.idle', { executionId: 'running-turn' }))
    await wait({ isStreaming: false, text: 'Audit the links | No link is broken' })
  } finally {
    peer?.end()
    await browser.close()
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
}
