/** Actual installed viewer over HTTP: account changes and revoked retained resources lose authority. */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, writeFile, rm, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { createRequire } from 'node:module'
import { build } from 'vite'
import { chromium } from 'playwright'

const consumer = process.env.RUNTIME_VIEWER_CONSUMER
assert.ok(consumer, 'Use the fresh installed shared-package consumer')
const require = createRequire(resolve(consumer, 'package.json'))
const assets = dirname(require.resolve('@tangle-network/sandbox-ui/workspace-viewer.js'))
const evidence = process.env.RUNTIME_AUTHORITY_EVIDENCE
const installed = JSON.parse(await readFile(resolve(consumer, 'node_modules/@tangle-network/sandbox-ui/package.json'), 'utf8'))
const documentEntry = installed.exports['./hooks/use-document'] ? '@tangle-network/sandbox-ui/hooks/use-document' : '@tangle-network/sandbox-ui/hooks'

export async function openHost({ workflow = false, agentFiles = false } = {}) {
  const scratch = await mkdtemp(resolve(consumer, '.authority-host-'))
  const entry = resolve(scratch, 'host.js')
  await writeFile(entry, `import React,{useState} from 'react';import{createRoot}from'react-dom/client';import{LiveRun}from'@tangle-network/sandbox-ui/run/live';import{useDocument}from'${documentEntry}';
const transport=account=>({fetch:(url,init)=>fetch(url,{...init,headers:{...init?.headers,'X-Account':account}}),openEventSource:url=>new EventSource(url+'?account='+account)});const A=transport('A'),B=transport('B');
function Probe({transport}){const doc=useDocument('/probe',250,true,transport.fetch);return React.createElement('output',{'aria-label':'Document authority'},doc.data?.owner??doc.error??'Loading document')}
function Host(){const[t,set]=useState(A);return React.createElement(React.Fragment,null,React.createElement('button',{onClick:()=>set(B)},'Switch account'),React.createElement(Probe,{transport:t}),React.createElement(LiveRun,{api:'/api',transport:t,linkSteps:${workflow}}))}createRoot(document.getElementById('host')).render(React.createElement(Host));`)
  const module = await build({ configFile: false, logLevel: 'silent', define: { 'process.env.NODE_ENV': JSON.stringify('production') }, build: { write: false, lib: { entry, formats: ['es'], fileName: () => 'host.js' }, rollupOptions: { output: { chunkFileNames: 'host/[name]-[hash].js' } } } })
  const chunks = new Map((Array.isArray(module) ? module : [module]).flatMap(result => result.output).map(item => [item.fileName, item.type === 'chunk' ? item.code : item.source]))
  const requests = [], clients = new Set()
  let inventoryStatus = 200, fileStatus = 200, delayedProbe, delayedEvents, delayedAProbe, aReads = 0, sawARefresh, previewLimit
  const aRefresh = new Promise(resolve => { sawARefresh = resolve })
  const content = agentFiles ? await readFile(resolve(assets, '..', 'LICENSE'), 'utf8') : 'Private A retained bytes\n'
  const manifest = JSON.stringify(installed, null, 2)
  const entries = [{
    path: agentFiles ? 'LICENSE' : 'private.txt',
    sha256: createHash('sha256').update(content).digest('hex'),
    byteLength: Buffer.byteLength(content),
  }]
  const asset = await readFile(resolve(assets, 'styles.css'))
  const digest = createHash('sha256').update(asset).digest('hex')
  const stylesheet = { path: 'styles.css', artifactId: 'styles', artifact: { sha256: 'sha256:' + digest, byteLength: asset.byteLength } }
  const manifestHash = createHash('sha256').update(manifest).digest('hex')
  const baselineRef = `sha256:${digest}#package.json:sha256:${manifestHash}`
  if (agentFiles) entries.push({
    path: 'package.json', sha256: manifestHash, byteLength: Buffer.byteLength(manifest),
    before: { sha256: createHash('sha256').update('').digest('hex'), byteLength: 0, source: { kind: 'git-diff', ref: baselineRef } },
  })
  const summary = [installed.description, ...Object.keys(installed.exports)].join('\n')
  const report = JSON.stringify({ summary, baselineRef, package: installed }, null, 2)
  const request = 'Review the package and its public exports.'
  const intake = { json: { request, baselineRef } }
  const handoff = { kind: 'notice', provenance: 'delegated-input',
    text: 'Request from intake\n' + JSON.stringify({ from: { node: 'intake', result: intake }, evidence: { intake } }, null, 2) }
  let review
  const checkRun = account => {
    const id = 'check-' + account
    const checks = review?.checks ?? (agentFiles ? [] : [{ nodeId: id, pass: true, status: 'done', outputs: { files: [stylesheet], status: 'retained' } }])
    const workers = [{ id, label: 'Review build', runtime: agentFiles ? 'cli' : 'graph-check', status: 'done' }]
    const routes = agentFiles ? [{ id, from: 'entry', to: workers[0].label, sources: [] }] : undefined
    const supervisors = [review ?? { id: 'run-' + account, status: 'succeeded', workers, routes }]
    const snapshots = [{ root: account, generatedAt: Date.now(), completeness: 'complete', diagnostics: [], supervisors }]
    return 'event: snapshot\ndata: ' + JSON.stringify({ sequence: 1, reset: true, snapshots, checks }) + '\n\nevent: end\ndata: {}\n\n'
  }
  const frame = account => workflow ? checkRun(account) : `event: snapshot\ndata: ${JSON.stringify({ sequence: 1, observedAt: Date.now(), reset: true, snapshots: [{ root: account, generatedAt: Date.now(), completeness: 'complete', diagnostics: [], supervisors: [{ id: `run-${account}`, status: 'running', task: `Private ${account} task`, startedAt: new Date().toISOString(), workers: [{ id: `worker-${account}`, label: `${account} worker`, status: 'running', startedAt: new Date().toISOString() }] }] }] })}\n\nevent: end\ndata: {}\n\n`
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost'), path = url.pathname, account = req.headers['x-account'] ?? url.searchParams.get('account')
    const json = (data, status = 200, etag) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); if (etag) res.setHeader('ETag', etag); res.end(status === 304 ? undefined : JSON.stringify(data)) }
    requests.push({ path, account, etag: req.headers['if-none-match'] })
    if (path === '/api/artifacts/styles') {
      if (account !== 'A') return json({}, 403)
      const output = Buffer.from(asset)
      if (fileStatus !== 200) output[0] ^= 1
      return res.end(output)
    }
    if (path === '/probe') {
      if (account === 'B') { delayedProbe = res; return }
      if (aReads++) { res.writeHead(200, { 'content-type': 'application/json', ETag: '"probe-A"' }); res.flushHeaders(); delayedAProbe = res; sawARefresh(); return }
      return json({ owner: 'Private A document' }, 200, '"probe-A"')
    }
    if (path === '/api/events') {
      res.setHeader('content-type', 'text/event-stream'); res.flushHeaders()
      if (account === 'A') return res.end(frame('A'))
      clients.add(res); delayedEvents = res; res.on('close', () => clients.delete(res)); return
    }
    if (path.endsWith('/stream')) {
      res.setHeader('content-type', 'text/event-stream')
      if (agentFiles && account === 'A') {
        const at = new Date().toISOString()
        const events = [
          { seq: 0, at, event: handoff },
          { seq: 1, at, event: { kind: 'tool-call', toolCallId: 'inspect', toolName: 'inspect_package', args: { ref: baselineRef } } },
          { seq: 2, at, event: { kind: 'tool-result', toolCallId: 'inspect', toolName: 'inspect_package', result: report } },
          { seq: 3, at, event: { kind: 'text', text: installed.name + '\n\n```json\n' + report + '\n```' } },
          { seq: 4, at, event: { kind: 'notice', provenance: 'recorded-result', text: report } },
        ]
        res.write('event: rows\ndata: ' + JSON.stringify({ alive: false, events }) + '\n\n')
      }
      return res.end('event: end\ndata: {}\n\n')
    }
    if (path.startsWith('/api/agents/')) {
      const status = account === 'A' ? path.endsWith('/file') ? fileStatus : inventoryStatus : 403
      const etag = path.endsWith('/file') ? '"file-A"' : previewLimit ? '"limited-A"' : '"inventory-A"'
      if (status !== 200) return json({ reason: `Resource refused: ${status}` }, status)
      if (req.headers['if-none-match'] === etag) return json(null, 304, etag)
      const entry = entries.find(item => item.path === url.searchParams.get('path'))
      const file = entry && { ...entry, content: entry.path === 'package.json' ? manifest : content }
      if (file?.before) file.before = { ...file.before, content: '' }
      const files = previewLimit ? { scope: 'workspace', complete: false, entries: [], reason: previewLimit } : { scope: 'workspace', complete: true, entries }
      return json({ coverage: { status: 'complete', source: 'actual-http' }, context: agentFiles ? [{ event: handoff }] : [], files, file }, 200, etag)
    }
    if (path === '/styles.css') { res.setHeader('content-type', 'text/css'); return res.end(await readFile(resolve(assets, 'styles.css'))) }
    const chunk = chunks.get(path.slice(1)); if (chunk !== undefined) { res.setHeader('content-type', path.endsWith('.css') ? 'text/css' : 'text/javascript'); return res.end(chunk) }
    const layout = workflow ? '<style>#host {height:100dvh; display:flex; flex-direction:column} body {margin:0}</style>' : ''
    res.setHeader('content-type', 'text/html')
    res.end(`<!doctype html><html class="dark" data-theme="dark">
      <link rel="stylesheet" href="/styles.css">${layout}
      <div id="host"></div><script type="module" src="/host.js"></script></html>`)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  if (evidence) await mkdir(evidence, { recursive: true })
  const browser = await chromium.launch({ headless: true }), context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...(evidence ? { recordVideo: { dir: evidence, size: { width: 1280, height: 900 } } } : {}) })
  await context.addInitScript(() => {
    window.authorityUrls = { created: [], revoked: [] }
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL)
    URL.createObjectURL = value => { const url = create(value); window.authorityUrls.created.push(url); return url }
    URL.revokeObjectURL = url => { window.authorityUrls.revoked.push(url); return revoke(url) }
  })
  const page = await context.newPage()
  await page.goto(`http://127.0.0.1:${server.address().port}`)
  if (!workflow) {
    await page.getByRole('button', { name: /^A worker,/ }).click()
    await page.getByRole('button', { name: 'Close conversation', exact: true }).click()
    await page.getByRole('region', { name: 'Retained files', exact: true }).getByText(content.trim(), { exact: true }).waitFor()
    await page.getByText('Provenance', { exact: true }).click()
    await page.getByRole('link', { name: 'Download', exact: true }).waitFor()
  }
  return {
    page, requests, content, aRefresh, baselineRef, report, request, handoff, stylesheet,
    review: run => { review = run },
    limitPreview: reason => { previewLimit = reason },
    refuse: (target, status) => { if (target === 'file') fileStatus = status; else inventoryStatus = status },
    releaseB: () => { delayedProbe.writeHead(403, { 'content-type': 'application/json' }); delayedProbe.end('{"reason":"B refused"}'); delayedEvents.end(frame('B')); delayedAProbe?.end('{"owner":"Late private A document"}') },
    capture: async name => { if (evidence) { await mkdir(evidence, { recursive: true }); await page.screenshot({ path: `${evidence}/${name}.png`, fullPage: true }) } },
    close: async () => { await browser.close(); for (const client of clients) client.end(); delayedProbe?.end(); await new Promise(resolve => server.close(resolve)); await rm(scratch, { recursive: true, force: true }) },
  }
}
