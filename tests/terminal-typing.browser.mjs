// Types into TerminalView in Chromium against a real shell behind a slow link:
//   node tests/terminal-typing.browser.mjs <output directory>
// It checks that a key is drawn before the box answers, and that what stays on
// screen is only what the box sent: passwords, corrections, full-screen programs.
// Then it opens a terminal dialed ahead, one that was not and one on its own
// host, and drops a connection in the middle of a line.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const output = resolve(process.argv[2] ?? 'test-results/terminal-typing')
/** Each way, so a round trip is about twice this. */
const LINK_MS = 60
/** What the proxies between a browser and a box take to accept a connection. */
const HANDSHAKE_MS = 600
const host = createRequire(resolve('package.json'))
const { build } = await import(pathToFileURL(host.resolve('vite')))
const { chromium } = host('playwright')
const { WebSocketServer } = createRequire(host.resolve('storybook/package.json'))('ws')

const PTY = String.raw`
import base64, fcntl, json, os, pty, select, struct, sys, termios
child, fd = pty.fork()
if child == 0:
    os.environ.update(TERM="xterm-256color", PS1="box$ ")
    os.execvp("bash", ["bash", "--norc", "--noprofile", "-i"])
pending = b""
while True:
    ready, _, _ = select.select([fd, 0], [], [])
    if fd in ready:
        try: data = os.read(fd, 65536)
        except OSError: break
        if not data: break
        sys.stdout.write(base64.b64encode(data).decode() + "\n"); sys.stdout.flush()
    if 0 in ready:
        data = os.read(0, 65536)
        if not data: break
        *lines, pending = (pending + data).split(b"\n")
        for line in lines:
            frame = json.loads(line)
            if frame.get("data"): os.write(fd, frame["data"].encode())
            if frame.get("cols"): fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", frame["rows"], frame["cols"], 0, 0))
`

await mkdir(output, { recursive: true })
const root = await mkdtemp(resolve('node_modules/.terminal-typing-'))
await writeFile(join(root, 'index.html'), '<!doctype html><style>body{margin:0;background:#111}#app{height:100vh}</style><div id="app"></div><script type="module" src="./page.jsx"></script>')
await writeFile(join(root, 'page.jsx'), `
import { createRoot } from 'react-dom/client'
import { Terminal } from '@xterm/xterm'
import { TerminalView, dialTerminal } from '${resolve('src/terminal/index.ts')}'
const open = Terminal.prototype.open
Terminal.prototype.open = function (box) { window.term = this; return open.call(this, box) }
const root = createRoot(document.getElementById('app'))
const box = { apiUrl: location.origin, token: 'local' }
const host = (path) => async () => ({ apiUrl: location.origin + path, token: 'local', expiresAt: Date.now() + (window.lasts ?? 900_000) })
window.show = (id, path) => root.render(<TerminalView key={id} {...box} connectionId={id} isActive direct={path && host(path)} />)
window.dial = (id, path) => dialTerminal({ ...box, connectionId: id, direct: path && host(path) })
show('typing')
`)
await build({ configFile: false, root, logLevel: 'warn', build: { outDir: 'dist' } })

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost')
  try {
    const body = await readFile(join(root, 'dist', pathname === '/' ? 'index.html' : pathname))
    res.setHeader('Content-Type', pathname.endsWith('.js') ? 'text/javascript' : pathname.endsWith('.css') ? 'text/css' : 'text/html')
    res.end(body)
  } catch { res.writeHead(404).end() }
})
// As the box does it: a shell starts on the upgrade that asks for one, or on the
// first frame, which must be `init`; a later `init` changes nothing. The shell
// outlives its connection, and the next one is sent all it ever wrote. `/host` is
// the way in without the proxies, but not to a shell opened through them, and
// nothing answers at `/gone`.
const shells = []
const connections = []
const running = new Map()
const sockets = new WebSocketServer({
  server,
  verifyClient: ({ req }, accept) => {
    const [, first] = req.url.split('/')
    setTimeout(() => accept(first !== 'gone', 503), first === 'terminals' ? HANDSHAKE_MS : 0)
  },
  handleProtocols: () => 'tangle.terminal.v1',
}).on('connection', (socket, request) => {
  const { pathname, searchParams } = new URL(request.url, 'http://localhost')
  connections.push(pathname)
  const id = pathname.split('/').at(-2)
  let shell
  const later = (act) => setTimeout(() => socket.readyState === 1 && act(), LINK_MS)
  const send = (line) => later(() => socket.send(Buffer.from(line, 'base64')))
  const start = () => {
    const known = running.get(id)
    if (known?.proxied && pathname.startsWith('/host/')) {
      return later(() => socket.send(JSON.stringify({ type: 'error', message: 'not yours' })))
    }
    shell = known?.shell ?? spawn('python3', ['-c', PTY], { stdio: ['pipe', 'pipe', 'inherit'] })
    later(() => socket.send(JSON.stringify({ type: 'ready', restored: Boolean(known) })))
    if (known) {
      known.history.forEach(send)
      known.send = send
      return
    }
    shells.push(pathname)
    const mine = { shell, history: [], send, proxied: pathname.startsWith('/terminals/') }
    running.set(id, mine)
    let rest = ''
    shell.stdout.on('data', (data) => {
      const lines = (rest + data).split('\n')
      rest = lines.pop()
      for (const line of lines) {
        mine.history.push(line)
        mine.send(line)
      }
    })
  }
  if (searchParams.has('defaultShell')) start()
  socket.on('message', (raw) => {
    const { type, data, cols, rows } = JSON.parse(raw)
    later(() => {
      if (!shell && type !== 'init') return socket.close(1008, 'init required')
      if (!shell) start()
      else if (type === 'init') return
      shell?.stdin.write(`${JSON.stringify({ data, cols, rows })}\n`)
    })
  })
})
const drop = () => sockets.clients.forEach((socket) => socket.terminate())
await new Promise((done) => server.listen(0, '127.0.0.1', done))

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 900, height: 480 }, recordVideo: { dir: output, size: { width: 900, height: 480 } } })
const page = await context.newPage()
page.on('pageerror', (error) => console.error(error))
await page.goto(`http://127.0.0.1:${server.address().port}`)
await page.evaluate(() => {
  const layer = () => document.querySelector('.xterm-local-echo')
  window.line = () => term.buffer.active.getLine(term.buffer.active.baseY + term.buffer.active.cursorY)?.translateToString(true).trimEnd() ?? ''
  window.screenText = () => Array.from({ length: term.rows }, (_, row) => term.buffer.active.getLine(term.buffer.active.baseY + row)?.translateToString(true) ?? '').join('\n').trimEnd()
  window.drawn = ''
  window.keys = []
  addEventListener('keydown', () => {
    const at = performance.now(), before = layer()?.textContent ?? ''
    const key = { box: line(), shown: null }
    keys.push(key)
    requestAnimationFrame(function look() {
      if ((layer()?.textContent ?? '') !== before || line() !== key.box) key.shown = performance.now() - at
      else if (performance.now() - at < 2000) requestAnimationFrame(look)
    })
  }, true)
  requestAnimationFrame(function sample() { drawn += layer()?.textContent ?? ''; requestAnimationFrame(sample) })
})
const pause = (ms) => page.waitForTimeout(ms)
const settled = async (check) => {
  await page.waitForFunction(check, undefined, { timeout: 15_000 }).catch(async () => {
    await page.screenshot({ path: join(output, 'stuck.png') })
    assert.fail(`never held: ${check}\n${await page.evaluate(() => screenText())}`)
  })
  await pause(LINK_MS * 4)
}
const type = (text) => page.keyboard.type(text, { delay: 70 })
const boxLine = () => page.evaluate(() => line())
const results = {}

await settled(() => line().startsWith('box$'))
await page.locator('.xterm').click()

// The box has not echoed anything yet, so the first keys wait for it.
await type('echo first')
await pause(LINK_MS * 4)
assert.equal(await boxLine(), 'box$ echo first')
await page.keyboard.press('Enter')
await settled(() => screenText().includes('\nfirst') && line() === 'box$')
await type('echo again')
await page.keyboard.press('Enter')
await settled(() => screenText().includes('\nagain') && line() === 'box$')

// At a prompt that echoed on earlier lines, a key is drawn at once.
await page.evaluate(() => { keys.length = 0 })
await type('echo second')
await page.screenshot({ path: join(output, 'ahead.png') })
await pause(LINK_MS * 4)
await page.screenshot({ path: join(output, 'confirmed.png') })
const shown = (await page.evaluate(() => keys.map((key) => key.shown))).sort((a, b) => a - b)
results.keyToDrawnMs = { n: shown.length, p50: shown[Math.floor(shown.length / 2)], max: shown.at(-1), roundTrip: LINK_MS * 2 }
assert.ok(results.keyToDrawnMs.p50 < LINK_MS, `keys are drawn before the box could answer: ${shown}`)

// Corrections and bursts end as the box has them, with nothing left on top.
for (let count = 0; count < 6; count += 1) await page.keyboard.press('Backspace', { delay: 20 })
await page.keyboard.type('the quick brown fox jumps over the lazy dog')
await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.type('XY')
await pause(LINK_MS * 6)
assert.equal(await boxLine(), 'box$ echo the quick brown fox jumps over the lazy dXYog')
assert.equal(await page.locator('.xterm-local-echo').textContent(), '')

// Ctrl+L clears the screen and keeps the unsent line unsent.
await page.keyboard.press('Control+l')
await settled(() => !screenText().includes('first'))
assert.equal(await page.evaluate(() => screenText()), 'box$ echo the quick brown fox jumps over the lazy dXYog')
await page.keyboard.press('Control+u'); await page.keyboard.press('Control+k')
await pause(LINK_MS * 4)

// A hidden prompt never shows what is typed, even typed ahead of it.
await type(`read -s -p 'Password: ' word; echo "[$word]"`)
await page.evaluate(() => { drawn = '' })
await page.keyboard.press('Enter')
await settled(() => line() === 'Password:')
await page.evaluate(() => { drawn = '' })
await type('hunter2')
await pause(LINK_MS * 4)
assert.equal(await page.evaluate(() => drawn), '', 'a password is never drawn')
await page.keyboard.press('Enter')
await settled(() => screenText().includes('[hunter2]'))

// Nor when another viewer's command asks for it at a line half typed here.
await type('ab')
await pause(LINK_MS * 4)
running.get('typing').shell.stdin.write(`${JSON.stringify({ data: `\x15read -s -p 'Passphrase: ' c; echo "[$c]"\r` })}\n`)
await settled(() => line() === 'Passphrase:')
await page.evaluate(() => { drawn = '' })
await type('hunter4')
await pause(LINK_MS * 4)
assert.equal(await page.evaluate(() => drawn), '', 'a secret another viewer is asked for is never drawn')
await page.keyboard.press('Enter')
await settled(() => screenText().includes('[hunter4]'))

// Nor when the words that ask for it asked for something else just before.
await type(`read -p 'Token: ' a; read -s -p 'Token: ' b; echo "[$a $b]"`)
await page.keyboard.press('Enter')
await settled(() => line() === 'Token:')
await type('open')
await page.keyboard.press('Enter')
await settled(() => line() === 'Token:' && !line().includes('open'))
await page.evaluate(() => { drawn = '' })
await type('hunter3')
await pause(LINK_MS * 4)
assert.equal(await page.evaluate(() => drawn), '', 'a secret is not drawn because its words echoed before')
await page.keyboard.press('Enter')
await settled(() => screenText().includes('[open hunter3]'))

// A program that owns the screen: text it echoes itself, keys it does not.
await page.keyboard.type(`python3 -c "
import os,tty,sys
tty.setcbreak(0); os.write(1,b'\\x1b[?1049h\\x1b[H\\x1b[2JMENU\\r\\n> ')
while True:
  k=os.read(0,1)
  if k==b'q': break
  os.write(1, k.upper())
os.write(1,b'\\x1b[?1049l')
"`)
await page.keyboard.press('Enter')
await settled(() => term.buffer.active.type === 'alternate' && line() === '>')
await page.evaluate(() => { drawn = '' })
await type('abc')
await pause(LINK_MS * 4)
assert.equal(await boxLine(), '> ABC')
assert.equal(await page.evaluate(() => drawn), '', 'a key the program answers its own way is not guessed')
await page.keyboard.press('q')
await settled(() => term.buffer.active.type === 'normal' && line() === 'box$')

// A program that repaints the whole screen for each key.
await page.keyboard.type(`python3 -c "
import os,tty,sys
tty.setcbreak(0); os.write(1,b'\\x1b[?1049h'); n=0
while True:
  c,r=os.get_terminal_size()
  os.write(1,(chr(27)+'[H'+(chr(13)+chr(10)).join(chr(27)+'[3%dm'%(i%8)+('row %d %d '%(i,n)*c)[:c-1] for i in range(r))).encode())
  if os.read(0,1)==b'q': break
  n+=1
os.write(1,b'\\x1b[?1049l')
"`)
await page.keyboard.press('Enter')
await settled(() => /row 0 0/.test(screenText()))
const repaints = await page.evaluate(async () => {
  const taken = []
  const once = (event, n) => new Promise((done) => {
    const look = term[event](() => {
      if (!screenText().includes(`row 0 ${n} `)) return
      look.dispose()
      if (event === 'onWriteParsed') return done(performance.now())
      const channel = new MessageChannel()
      channel.port1.onmessage = () => done(performance.now())
      channel.port2.postMessage(0)
    })
  })
  for (let n = 1; n <= 30; n += 1) {
    const parsed = once('onWriteParsed', n)
    const painted = once('onRender', n)
    term.input('x')
    const from = await parsed
    taken.push((await painted) - from)
    await new Promise((next) => setTimeout(next, 40))
  }
  return taken.sort((a, b) => a - b)
})
results.repaintMs = { renderer: await page.evaluate(() => (document.querySelector('.xterm-rows') ? 'dom' : 'webgl')), p50: repaints[15], p95: repaints[28], max: repaints[29] }
await page.keyboard.press('q')
await settled(() => term.buffer.active.type === 'normal' && line() === 'box$')

// A bare line feed moves down and keeps its column, as in any terminal.
await page.keyboard.type(`stty -opost; printf 'ab\\ncd\\r\\n'; stty opost`)
await page.keyboard.press('Enter')
await settled(() => /(^|\n)ab *\n  cd/.test(screenText()))

// A terminal dialed ahead shows its prompt without the wait for a handshake, at
// the right size, and starts no shell before it is shown.
const promptIn = (id) => page.evaluate(async (id) => {
  const from = performance.now()
  window.term = undefined
  show(id)
  while (!window.term || !line().startsWith('box$')) await new Promise(requestAnimationFrame)
  return performance.now() - from
}, id)
await page.evaluate(() => dial('ahead'))
await pause(HANDSHAKE_MS + LINK_MS * 4)
assert.deepEqual(shells, ['/terminals/typing/ws'], 'a dial alone starts no shell')
results.newTerminalPromptMs = { dialedAhead: await promptIn('ahead'), notDialed: await promptIn('cold') }
assert.deepEqual(connections, ['typing', 'ahead', 'cold'].map((id) => `/terminals/${id}/ws`), 'the view takes the connection already open')
assert.ok(results.newTerminalPromptMs.notDialed > HANDSHAKE_MS)
await promptIn('typing')
await page.evaluate(() => { window.cancel = dial('unused') })
await page.evaluate(() => cancel())
await promptIn('unused')
await type('stty size')
await page.keyboard.press('Enter')
await settled(() => screenText().includes(`\n${term.rows} ${term.cols}`))

// A terminal on its own host skips the proxies; one whose host is gone does not wait.
const promptAt = (id, path) => page.evaluate(async ([id, path]) => {
  const from = performance.now()
  window.term = undefined
  show(id, path)
  while (!window.term || !line().startsWith('box$')) await new Promise(requestAnimationFrame)
  return performance.now() - from
}, [id, path])
results.newTerminalPromptMs.onItsHost = await promptAt('near', '/host')
assert.ok(results.newTerminalPromptMs.onItsHost < HANDSHAKE_MS)
assert.equal(connections.at(-1), '/host/terminals/near/ws')

// Connections lost in the middle of a line. What is typed meanwhile arrives
// once, the screen stays, and a question a program asked long ago is not
// answered again into the line.
await type(String.raw`python3 -c "import os,tty,termios; m=termios.tcgetattr(0); tty.setcbreak(0); os.write(1,b'\x1b[6n\x1b[c\x1b]10;?\x07'); import time; time.sleep(0.6); os.read(0,999); termios.tcsetattr(0,0,m)"`)
await page.keyboard.press('Enter')
await settled(() => line() === 'box$')
await type('echo kept')
await pause(LINK_MS * 4)
const lost = connections.length
const from = Date.now()
drop()
await type(' typed')
await page.screenshot({ path: join(output, 'reconnecting.png') })
await settled(() => line() === 'box$ echo kept typed')
results.reconnectedMs = Date.now() - from
assert.deepEqual(connections.slice(lost), ['/host/terminals/near/ws'])
await pause(600)
assert.equal(await boxLine(), 'box$ echo kept typed')
await page.keyboard.press('Enter')
await settled(() => screenText().includes('\nkept typed') && line() === 'box$')

// Before its token expires a connection is replaced, and nothing shows it.
await page.evaluate(() => { window.lasts = 302_500 })
await promptAt('renewed', '/host')
await page.evaluate(() => { window.lasts = undefined; window.resets = 0; term.parser.registerEscHandler({ final: 'c' }, () => { resets += 1; return false }) })
await type('echo long')
const firstSocket = [...sockets.clients].at(-1)
for (let waited = 0; firstSocket.readyState === 1 && waited < 100; waited += 1) await pause(100)
assert.notEqual(firstSocket.readyState, 1, 'the connection was replaced')
assert.deepEqual(connections.slice(-2), ['/host/terminals/renewed/ws', '/host/terminals/renewed/ws'])
await type(' lived')
await pause(LINK_MS * 4)
assert.equal(await boxLine(), 'box$ echo long lived')
assert.equal(await page.evaluate(() => resets), 0)
await page.keyboard.press('Enter')
await settled(() => screenText().includes('\nlong lived') && line() === 'box$')

// A shell its host does not open for this address opens through the proxies.
await promptAt('cold', '/host')
assert.deepEqual(connections.slice(-2), ['/host/terminals/cold/ws', '/terminals/cold/ws'])

results.newTerminalPromptMs.hostGone = await promptAt('far', '/gone')
assert.deepEqual(connections.slice(-1), ['/terminals/far/ws'])

await context.close()
await browser.close()
for (const { shell } of running.values()) shell.kill()
server.close()
server.closeAllConnections()
for (const file of await readdir(output)) if (file.endsWith('.webm')) await rename(join(output, file), join(output, 'typing.webm'))
console.log(JSON.stringify(results))
process.exit(0)
