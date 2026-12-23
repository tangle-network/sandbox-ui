// A program's copy key reaches the person's clipboard, and only on their key:
//   node tests/terminal-copy.browser.mjs
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const host = createRequire(resolve('package.json'))
const { build } = await import(pathToFileURL(host.resolve('vite')))
const { chromium } = host('playwright')
const { WebSocketServer } = createRequire(host.resolve('storybook/package.json'))('ws')

const root = await mkdtemp(resolve('node_modules/.terminal-copy-'))
await writeFile(join(root, 'index.html'), '<!doctype html><div id="app" style="height:90vh"></div><script type="module" src="./page.jsx"></script>')
await writeFile(join(root, 'page.jsx'), `
import { createRoot } from 'react-dom/client'
import TerminalView from '${resolve('src/terminal/terminal-view.tsx')}'
createRoot(document.getElementById('app')).render(<TerminalView apiUrl={location.origin} token="local" connectionId="copy" isActive />)
`)
await build({ configFile: false, root, logLevel: 'warn', build: { outDir: 'dist' } })

const copy = (text) => `\x1b]52;c;${Buffer.from(text).toString('base64')}\x07`
const link = 'https://vendor.example/oauth/authorize?code=true&name=é'
const received = []
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost')
  try {
    const body = await readFile(join(root, 'dist', pathname === '/' ? 'index.html' : pathname))
    res.setHeader('Content-Type', pathname.endsWith('.js') ? 'text/javascript' : 'text/html')
    res.end(body)
  } catch { res.writeHead(404).end() }
})
new WebSocketServer({ server }).on('connection', (socket) => {
  socket.send(JSON.stringify({ type: 'ready' }))
  // Replayed scrollback: nobody pressed anything for this one.
  socket.send(Buffer.from(`${copy('replayed')}ready\r\n`))
  socket.on('message', (raw) => {
    const { data } = JSON.parse(raw)
    if (!data) return
    received.push(data)
    if (data === 'c') socket.send(Buffer.from(`${copy(link)}\x1b]52;c;?\x07copied\r\n`))
  })
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const browser = await chromium.launch()
const origin = `http://127.0.0.1:${server.address().port}`
const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
const page = await context.newPage()
const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
await page.goto(origin)
await page.locator('.xterm').waitFor()
await page.waitForTimeout(1500)
await page.evaluate(() => navigator.clipboard.writeText('mine'))
await page.reload()
// Playwright runs every call into the page as the person's own gesture, so
// nothing asks the page anything while the replay arrives.
await new Promise((done) => setTimeout(done, 7000))
assert.equal(await clipboard(), 'mine', 'replayed output leaves the clipboard alone')
await page.locator('.xterm').click()
await page.keyboard.press('c')
for (let tries = 0; tries < 50 && (await clipboard()) === 'mine'; tries += 1) await page.waitForTimeout(100)
assert.equal(await clipboard(), link)
assert.deepEqual(received, ['c'], 'a clipboard read gets no answer')
console.log('terminal copy: replay ignored, key copied, read refused')
await browser.close()
server.close()
server.closeAllConnections()
await rm(root, { recursive: true, force: true })
process.exit(0)
