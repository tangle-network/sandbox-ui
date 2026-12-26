// Types into TerminalView in Chromium against a real shell behind a slow link:
//   node tests/terminal-typing.browser.mjs <output directory>
// It checks that a key is drawn before the box answers, and that what stays on
// screen is only what the box sent: passwords, corrections, full-screen programs.
// Then it opens a terminal dialed ahead, one that was not and one on its own
// host, also when that host is slow or never answers, and drops a connection in
// the middle of a line.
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
await writeFile(join(root, 'index.html'), '<!doctype html><style>body{margin:0;background:#111}#app{height:100vh}.h-full{height:100%}.w-full{width:100%}[role=status],[role=alert]{color:#bbb;font:13px sans-serif;text-align:center;padding-top:20px}</style><div id="app"></div><script type="module" src="./page.jsx"></script>')
await writeFile(join(root, 'page.jsx'), `
import { createRoot } from 'react-dom/client'
import { Terminal } from '@xterm/xterm'
import { TerminalView, dialTerminal } from '${resolve('src/terminal/index.ts')}'
const open = Terminal.prototype.open
Terminal.prototype.open = function (box) { window.term = this; return open.call(this, box) }
const Socket = window.WebSocket
const clock = performance.now.bind(performance)
let ahead = 0
performance.now = () => clock() + ahead
/** A host that did not answer is left alone for a minute: this is that minute. */
window.aMinuteLater = () => { ahead += 61_000 }
window.opened = []
window.WebSocket = class extends Socket { constructor(...of) { super(...of); opened.push(this) } }
const root = createRoot(document.getElementById('app'))
const box = { apiUrl: location.origin, token: 'local' }
const host = (path) => async () => ({ apiUrl: new URLSearchParams(location.search).get('hosts') + path, token: 'local', expiresAt: Date.now() + (window.lasts ?? 900_000) })
window.show = (id, path) => root.render(<TerminalView key={id} {...box} connectionId={id} isActive direct={path && host(path)} />)
window.dial = (id, path) => dialTerminal({ ...box, connectionId: id, direct: path && host(path) })
show('typing')
`)
await build({ configFile: false, root, logLevel: 'warn', build: { outDir: 'dist' } })

/** While its host updates, a box refuses every dial and holds a create before it says why. */
let updating = false
/** The box is not reached: the proxies answer for it, and name no reason. */
let unreached = false
/** A create is refused for good, by this status and code. */
let refusal
let creates = 0
const CREATE_HELD_MS = 4000
const posted = []
/** The box takes no WebSocket: a terminal is created, streamed and typed into over HTTP. */
let httpOnly = false
/** How many inputs were turned away, and the one before was. */
let turnedAway = 0
let turnAway = false
/** A box from before 25 December 2026: it knows no keys, and answers no input. */
let older = false
/** How many inputs get lost on the way over a connection that stays open. */
let swallow = 0
/** A key is typed once, whichever way and however often it comes. */
const typeOnce = (mine, { data, idempotencyKey, after, cols, rows }) => {
  if (idempotencyKey && mine.keys.has(idempotencyKey)) return true
  if (after && !mine.keys.has(after)) return false
  if (idempotencyKey) mine.keys.add(idempotencyKey)
  mine.shell.stdin.write(`${JSON.stringify({ data, cols, rows })}\n`)
  return true
}
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost')
  if (updating && pathname === '/terminals') {
    creates += 1
    if (refusal) return res.writeHead(refusal.status).end(JSON.stringify(refusal))
    if (unreached) return res.writeHead(creates === 1 ? 502 : 503).end()
    await new Promise((held) => setTimeout(held, CREATE_HELD_MS))
    res.writeHead(503, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({ status: 'error', code: 'HOST_AGENT_RESTARTING' }))
  }
  if (httpOnly && pathname === '/terminals') {
    startShell('over-http', () => {})
    return res.end(JSON.stringify({ sessionId: 'over-http' }))
  }
  if (httpOnly && pathname === '/terminals/over-http/stream') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    const mine = running.get('over-http')
    mine.send = (line) => res.write(`data: ${JSON.stringify({ type: 'data.stdout', properties: { text: Buffer.from(line, 'base64').toString() } })}\n\n`)
    mine.history.forEach(mine.send)
    return
  }
  if (httpOnly && pathname === '/terminals/over-http/input') {
    let body = ''
    for await (const part of req) body += part
    turnAway = !turnAway
    if (turnAway) {
      turnedAway += 1
      return res.writeHead(turnedAway % 2 ? 429 : 503, { 'Retry-After': '0.05' }).end('{}')
    }
    typeOnce(running.get('over-http'), JSON.parse(body))
    return res.end('{}')
  }
  if (req.method !== 'GET' && req.method !== 'POST') return res.end('{}')
  if (req.method === 'POST') {
    posted.push(pathname)
    let body = ''
    for await (const part of req) body += part
    await new Promise((sent) => setTimeout(sent, HANDSHAKE_MS))
    running.get(pathname.split('/').at(-2))?.shell.stdin.write(`${body}\n`)
    return res.end('{}')
  }
  try {
    const body = await readFile(join(root, 'dist', pathname === '/' ? 'index.html' : pathname))
    res.setHeader('Content-Type', pathname.endsWith('.js') ? 'text/javascript' : pathname.endsWith('.css') ? 'text/css' : 'text/html')
    res.end(body)
  } catch { res.writeHead(404).end() }
})
// As the box does it: a shell starts on the upgrade that asks for one, or on the
// first frame, which must be `init`; a later `init` changes nothing. The shell
// outlives its connection, and the next one is sent all it ever wrote. `/host` is
// the way in without the proxies, but not to a shell opened through them. Nothing
// is there at `/gone`, a host that is updating takes a connection at `/silent` and
// never answers it, and one at `/slow` answers after the proxies do.
const shells = []
/** What the link adds at most to one answer, in ms. */
let uneven = 0
const connections = []
/** The terminals whose page said that their host had not answered. */
const silent = []
const running = new Map()
const startShell = (id, send, proxied = true) => {
  const shell = spawn('python3', ['-c', PTY], { stdio: ['pipe', 'pipe', 'inherit'] })
  // Everyone attached is sent what it writes.
  const outs = new Set([send])
  const mine = { shell, history: [], outs, send: (line) => outs.forEach((out) => out(line)), proxied, keys: new Set() }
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
  return mine
}
const sockets = new WebSocketServer({
  server,
  verifyClient: ({ req }, accept) => {
    const [, first] = req.url.split('/')
    if (first === 'silent') return
    setTimeout(() => accept(first !== 'gone' && !updating && !httpOnly, 503), first === 'terminals' ? HANDSHAKE_MS : first === 'slow' ? 1500 : 0)
  },
  handleProtocols: () => 'tangle.terminal.v1',
}).on('connection', (socket, request) => {
  const { pathname, searchParams } = new URL(request.url, 'http://localhost')
  connections.push(pathname)
  if (searchParams.has('hostSilent')) silent.push(pathname)
  const id = pathname.split('/').at(-2)
  let mine
  // In order, as a connection delivers: two timers due together may swap.
  let last = Promise.resolve()
  const later = (act) => {
    const arrived = new Promise((next) => setTimeout(next, LINK_MS + Math.random() * uneven))
    last = last.then(() => arrived).then(() => socket.readyState === 1 && !socket.stalled && act())
  }
  const send = (line) => later(() => socket.send(Buffer.from(line, 'base64')))
  const start = () => {
    const known = running.get(id)
    if (known?.proxied && pathname.startsWith('/host/')) {
      return later(() => socket.send(JSON.stringify({ type: 'error', message: 'not yours' })))
    }
    mine = known ?? startShell(id, send, pathname.startsWith('/terminals/'))
    later(() => socket.send(JSON.stringify({ type: 'ready', restored: Boolean(known), ...(older ? {} : { receipts: true }) })))
    if (!known) return void shells.push(pathname)
    known.history.forEach(send)
    known.outs.add(send)
    socket.on('close', () => known.outs.delete(send))
  }
  if (searchParams.has('defaultShell')) start()
  socket.on('message', (raw) => {
    const { type, ...frame } = JSON.parse(raw)
    if (type === 'input' && swallow > 0) return void (swallow -= 1)
    later(() => {
      if (!mine && type !== 'init') return socket.close(1008, 'init required')
      if (!mine) start()
      else if (type === 'init') return
      // Its shell belongs to another address: this one was refused.
      if (!mine) return
      const { idempotencyKey } = frame
      if (older) assert.deepEqual([idempotencyKey, frame.after], [undefined, undefined])
      if (!typeOnce(mine, frame)) return later(() => socket.send(JSON.stringify({ type: 'resend' })))
      if (idempotencyKey) later(() => socket.send(JSON.stringify({ type: 'received', idempotencyKey })))
    })
  })
})
const drop = () => sockets.clients.forEach((socket) => socket.terminate())
// The hosts have an address of their own: a browser opens one WebSocket at a time
// to each, so one that never answers would hold up the proxies here.
const hosts = createServer().on('upgrade', (...of) => server.emit('upgrade', ...of))
for (const one of [server, hosts]) await new Promise((done) => one.listen(0, '127.0.0.1', done))

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 900, height: 480 }, recordVideo: { dir: output, size: { width: 900, height: 480 } } })
const page = await context.newPage()
page.on('pageerror', (error) => console.error(error))
await page.goto(`http://127.0.0.1:${server.address().port}/?hosts=http://127.0.0.1:${hosts.address().port}`)
await page.evaluate(() => {
  const layer = () => document.querySelector('.xterm-local-echo')
  window.line = () => term.buffer.active.getLine(term.buffer.active.baseY + term.buffer.active.cursorY)?.translateToString(true).trimEnd() ?? ''
  window.screenText = () => Array.from({ length: term.rows }, (_, row) => term.buffer.active.getLine(term.buffer.active.baseY + row)?.translateToString(true) ?? '').join('\n').trimEnd()
  window.drawn = ''
  window.keys = []
  addEventListener('keydown', () => {
    if (!window.term) return
    const at = performance.now(), before = layer()?.textContent ?? ''
    const key = { box: line(), shown: null }
    keys.push(key)
    requestAnimationFrame(function look() {
      if (!window.term) return
      if ((layer()?.textContent ?? '') !== before || line() !== key.box) key.shown = performance.now() - at
      else if (performance.now() - at < 2000) requestAnimationFrame(look)
    })
  }, true)
  window.seen = new Map()
  // The line as last painted: the buffer can be a frame ahead of the screen.
  let painted = '', startsAt = 0, shownLine = '', since = 0, frames = 0
  const first = term
  // The whole line at the cursor, over every row it wraps to.
  const whole = () => {
    const { active } = term.buffer, at = active.baseY + active.cursorY
    startsAt = at
    while (active.getLine(startsAt)?.isWrapped) startsAt -= 1
    return Array.from({ length: at - startsAt + 1 }, (_, row) => active.getLine(startsAt + row)?.translateToString(false) ?? '').join('').trimEnd()
  }
  window.wholeLine = whole
  first.onRender(() => { if (term === first) painted = whole() })
  requestAnimationFrame(async function sample() {
    await new Promise((after) => setTimeout(after))
    requestAnimationFrame(sample)
    const ahead = layer()
    drawn += ahead?.textContent ?? ''
    const cells = [...painted]
    for (const { style, textContent } of ahead?.children ?? []) {
      const row = Math.round(parseFloat(style.top) / parseFloat(style.height)) + term.buffer.active.viewportY - startsAt
      const col = Math.round(parseFloat(style.left) / parseFloat(style.width)) + row * term.cols
      while (cells.length < col) cells.push(' ')
      cells[col] = textContent
    }
    const now = cells.join('').trimEnd()
    if (now !== shownLine) [since, frames] = [performance.now(), 0]
    shownLine = now
    // One frame can last 80 ms on a loaded machine; nothing stood still until a third shows it.
    if (++frames >= 3) seen.set(now, Math.max(seen.get(now) ?? 0, performance.now() - since))
  })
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
/** Lines at the prompt that none of these keys makes, on screen for longer than a
 *  shell takes to redraw a line in two writes. */
const wrongLines = async (keys, act) => {
  const may = ['']
  for (const key of keys) may.push(key === '\b' ? may.at(-1).slice(0, -1) : may.at(-1) + key)
  await page.evaluate(() => { seen.clear() })
  await act()
  const made = (line) => may.some((text) => `box$ ${text}`.trimEnd() === line)
  const lines = await page.evaluate(() => [...seen])
  return lines.filter(([line, ms]) => line.startsWith('box$') && ms > 40 && !made(line))
}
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

// Letters and deletes faster than the box answers, over a link that answers
// unevenly: no line is drawn that the keys do not make.
await page.keyboard.press('Control+u'); await page.keyboard.press('Control+k')
await pause(LINK_MS * 4)
for (let turn = 0; turn < 6; turn += 1) {
  const keys = [...'echo abxx\b\bcdqqq\b\b\bef12\b3']
  uneven = 80
  const wrong = await wrongLines(keys, async () => {
    for (const key of keys) await page.keyboard.press(key === '\b' ? 'Backspace' : key === ' ' ? 'Space' : key, { delay: 5 + turn * 17 })
    await pause(LINK_MS * 8)
  })
  uneven = 0
  assert.deepEqual(wrong, [], 'only what the keys make is drawn')
  assert.equal(await boxLine(), 'box$ echo abcdef13')
  await page.keyboard.press('Control+u')
  await pause(LINK_MS * 4)
}
await page.keyboard.type('echo the quick brown fox jumps over the lazy dXYog')
await pause(LINK_MS * 4)

// A command longer than the terminal is wide goes on in the next row, and so do
// the letters drawn ahead, there and back over the edge.
await page.keyboard.press('Control+u'); await page.keyboard.press('Control+k'); await page.keyboard.press('Control+l')
await pause(LINK_MS * 4)
const cols = await page.evaluate(() => term.cols)
const long = `echo ${'over the edge '.repeat(20)}`.slice(0, cols + 6)
await page.keyboard.type(long.slice(0, cols - 16))
await pause(LINK_MS * 6)
const overEdge = async (keys) => {
  await page.evaluate(() => { keys.length = 0 })
  const wrong = await wrongLines([...long.slice(0, cols - 16), ...keys], async () => {
    for (const key of keys) await page.keyboard.press(key === '\b' ? 'Backspace' : key === ' ' ? 'Space' : key, { delay: 70 })
    await pause(LINK_MS * 6)
  })
  assert.deepEqual(wrong, [], 'only what the keys make is drawn over the edge')
  return (await page.evaluate(() => keys.map((key) => key.shown))).map(Math.round)
}
const edge = await overEdge([...long.slice(cols - 16), ...'\b'.repeat(12), ...long.slice(cols - 6)])
await page.screenshot({ path: join(output, 'over-the-edge.png') })
results.overTheEdgeMs = { max: Math.max(...edge), waited: edge.filter((ms) => ms >= LINK_MS * 2).length, of: edge.length }
assert.ok(results.overTheEdgeMs.waited <= 1, `letters at the edge wait for the box: ${edge}`)
assert.equal(await page.evaluate(() => wholeLine()), `box$ ${long}`)
assert.equal(await page.locator('.xterm-local-echo').textContent(), '')

// On the last row there is no row to draw in until the box scrolls: those letters
// wait for one round trip, and none is lost or drawn elsewhere.
await page.keyboard.press('Control+u'); await page.keyboard.type('seq 60')
await page.keyboard.press('Enter')
await settled(() => /\n60\n/.test(screenText()) && line() === 'box$')
await page.keyboard.type(long.slice(0, cols - 16))
await pause(LINK_MS * 6)
const last = await overEdge([...long.slice(cols - 16)])
results.overTheLastRowMs = { max: Math.max(...last), waited: last.filter((ms) => ms >= LINK_MS * 2).length, of: last.length }
assert.equal(await page.evaluate(() => wholeLine()), `box$ ${long}`)
await page.keyboard.press('Control+u'); await page.keyboard.press('Control+l')
await pause(LINK_MS * 4)
await page.keyboard.type('echo the quick brown fox jumps over the lazy dXYog')
await pause(LINK_MS * 4)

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

// Nor does a line that wraps go on over a new prompt that ends under the column
// typing stood at, whether its command comes key by key or whole.
const send = (data) => running.get('typing').shell.stdin.write(`${JSON.stringify({ data })}\n`)
for (const [prompt, whole] of [['Password', false], ['Passphrase', true], ['Password', true], ['Passphrase', false]]) {
  await page.keyboard.type('b'.repeat(cols - 'box$ '.length + prompt.length + 2), { delay: 12 })
  await pause(LINK_MS * 5)
  const command = `\x15read -s -p '${prompt}: ' d; echo "[$d]"\r`
  for (const part of whole ? [command] : command) {
    send(part)
    await pause(10)
  }
  await page.waitForFunction((asked) => line() === asked, `${prompt}:`)
  await pause(LINK_MS * 4)
  await page.evaluate(() => { drawn = '' })
  await type('hunter5')
  await pause(LINK_MS * 4)
  assert.equal(await page.evaluate(() => drawn), '', 'a drawn-ahead line does not go on over a new prompt')
  await page.keyboard.press('Enter')
  await settled(() => line() === 'box$')
  await page.keyboard.press('Control+l')
  await pause(LINK_MS * 4)
}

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

// Behind another tab a terminal has no size. Shown again, it still follows what
// its program prints.
await type('seq 200; sleep 2; seq 201 400')
await page.keyboard.press('Enter')
await settled(() => screenText().includes('\n200'))
await page.evaluate(() => { document.getElementById('app').style.display = 'none' })
await pause(300)
await page.evaluate(() => { document.getElementById('app').style.display = '' })
await settled(() => term.buffer.active.baseY > 300)
await pause(300)
assert.equal(await page.evaluate(() => term.buffer.active.baseY - term.buffer.active.viewportY), 0, 'it is at the end of its output')
await settled(() => line() === 'box$')

// A terminal on its own host skips the proxies; one whose host is gone does not wait.
const promptAt = (id, path) => page.evaluate(async ([id, path]) => {
  const from = performance.now()
  window.term = undefined
  show(id, path)
  while (!window.term || !line().startsWith('box$')) {
    if (performance.now() - from > 20_000) throw new Error('no prompt in 20 s at ' + path)
    await new Promise(requestAnimationFrame)
  }
  return performance.now() - from
}, [id, path])
results.newTerminalPromptMs.onItsHost = await promptAt('near', '/host')
assert.ok(results.newTerminalPromptMs.onItsHost < results.newTerminalPromptMs.notDialed)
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
assert.deepEqual(posted, [], 'input goes one way only')
await pause(600)
assert.equal(await boxLine(), 'box$ echo kept typed')
await page.keyboard.press('Enter')
await settled(() => screenText().includes('\nkept typed') && line() === 'box$')

// The same when the browser closes the connection, which takes a round trip.
await type('echo hel')
await pause(LINK_MS * 4)
await page.evaluate(() => { for (const socket of opened) socket.close() })
await type('lo world')
await settled(() => line() === 'box$ echo hello world')
await pause(HANDSHAKE_MS + LINK_MS * 4)
assert.equal(await boxLine(), 'box$ echo hello world')
assert.deepEqual(posted, [], 'input goes one way only')
await page.keyboard.press('Enter')
await settled(() => screenText().includes('\nhello world') && line() === 'box$')

// A connection that stops carrying anything and stays open. Nothing says so but
// the box's silence: the line goes again over a new one, and arrives once.
await type('echo sta')
await pause(LINK_MS * 4)
const stall = () => sockets.clients.forEach((socket) => { socket.stalled = true })
stall()
const stalledAt = Date.now()
await type('lled')
await page.keyboard.press('Enter')
await settled(() => /\nstalled *\nbox\$$/.test(screenText()))
results.stalledLineArrivedMs = Date.now() - stalledAt
assert.ok(results.stalledLineArrivedMs < 8000, `arrived after ${results.stalledLineArrivedMs} ms`)
assert.equal((await page.evaluate(() => screenText())).split('\nstalled').length, 2, 'the line ran once')

// 2,000 characters at a person's speed, then as one paste, through a connection
// that drops, one that stalls, one that loses eight keys and goes on, and a box
// that takes none for a while. The shell
// must have exactly what was typed: nothing missing, nothing twice, in order.
const LETTERS = 'abcdefghijklmnopqrstuvwxyz ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789 .,;:(){}[]=+-_'
const text = (salt) => Array.from({ length: 25 }, (_, row) => `${Array.from({ length: 79 }, (_, col) => LETTERS[(row * 31 + col * 7 + salt * 13 + ((row * col) % 11)) % LETTERS.length]).join('')}\n`).join('')
const arrived = async (name, expected) => {
  const file = join(output, name)
  await page.keyboard.press('Control+d')
  await settled(() => line() === 'box$')
  const got = await readFile(file, 'utf8')
  const at = [...expected].findIndex((letter, index) => letter !== got[index])
  assert.equal(got, expected, `${got.length} of ${expected.length} characters, the first difference at ${at}`)
}
const into = async (name) => {
  await page.keyboard.type(`cat > '${join(output, name)}'`)
  await page.keyboard.press('Enter')
  await pause(LINK_MS * 6)
}
await into('typed.txt')
const typed = text(1)
const trouble = new Map([
  [300, drop],
  [700, () => { updating = true; drop(); setTimeout(() => { updating = false }, 3000) }],
  [1000, () => { swallow = 8 }],
  [1200, stall],
  [1600, () => page.evaluate(() => { for (const socket of opened) socket.close() })],
])
const dialsBefore = connections.length
for (let at = 0; at < typed.length; at += 1) {
  await trouble.get(at)?.()
  await page.keyboard.type(typed[at], { delay: 45 })
}
await arrived('typed.txt', typed)
await into('pasted.txt')
const pasted = text(2)
await page.evaluate((all) => { for (let at = 0; at < all.length; at += 400) term.paste(all.slice(at, at + 400)) }, pasted)
drop()
await arrived('pasted.txt', pasted)
results.exactly = { typed: typed.length, pasted: pasted.length, connections: connections.length - dialsBefore }
assert.ok(results.exactly.connections >= 5)
assert.equal(await page.getByRole('alert').count(), 0, 'nothing was lost, and nothing says so')

// An older box is typed into as before: at once, with no answer to wait for.
older = true
await page.evaluate(() => { window.term = undefined; show('older') })
await settled(() => window.term && line() === 'box$')
const olderDials = connections.length
await type('echo from-before')
await page.keyboard.press('Enter')
await settled(() => screenText().includes('\nfrom-before') && line() === 'box$')
await pause(6000)
assert.equal(connections.length, olderDials, 'silence from an older box is no fault')
older = false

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

// A host that is slow loses to the proxies, and is used again for the next one.
const once = async (id) => {
  await type('echo $((40+2))-' + id)
  await page.keyboard.press('Enter')
  await settled(() => line() === 'box$')
  await pause(1500)
  assert.equal((await page.evaluate(() => screenText())).split(`\n42-${id}`).length, 2, 'typed and shown once')
  assert.equal(shells.filter((path) => path.includes(`/${id}/`)).length, 1, 'one shell')
  assert.equal([...sockets.clients].filter(({ readyState }) => readyState === 1).length, 1, 'one connection is left')
}
results.newTerminalPromptMs.hostSlow = await promptAt('slow', '/slow')
await once('slow')
assert.deepEqual(connections.slice(-2), ['/terminals/slow/ws', '/slow/terminals/slow/ws'])
await promptAt('next', '/host')
assert.equal(connections.at(-1), '/host/terminals/next/ws')

// A host that takes the connection and never answers, dialed ahead and not. (25
// December 2026: a new terminal waited 7 s for one, while its host was updating.)
await page.evaluate(() => { dial('ahead-of-silence', '/silent') })
await pause(300)
results.newTerminalPromptMs.hostSilentAhead = await promptAt('ahead-of-silence', '/silent')
await page.screenshot({ path: join(output, 'host-silent.png') })
await once('ahead-of-silence')
await page.evaluate(() => aMinuteLater())
results.newTerminalPromptMs.hostSilent = await promptAt('silence', '/silent')
await once('silence')
for (const ms of [results.newTerminalPromptMs.hostSilentAhead, results.newTerminalPromptMs.hostSilent])
  assert.ok(ms < 2500, `a prompt after ${ms} ms`)
assert.deepEqual(silent, ['slow', 'ahead-of-silence', 'silence'].map((id) => `/terminals/${id}/ws`), 'each is counted once')
await page.evaluate(() => aMinuteLater())

results.newTerminalPromptMs.hostGone = await promptAt('far', '/gone')
assert.deepEqual(connections.slice(-1), ['/terminals/far/ws'])

// A terminal opened while its host updates says so, and opens by itself after.
updating = true
await page.evaluate(() => { window.term = undefined; show('updating') })
const says = (text) => page.getByRole('status').filter({ hasText: text }).waitFor({ timeout: 8000 })
const asked = Date.now()
await says('Still connecting. The sandbox may be restarting.')
results.slowOpenSaidMs = Date.now() - asked
assert.ok(results.slowOpenSaidMs < 5000, `said after ${results.slowOpenSaidMs} ms`)
await says('host is updating')
await page.screenshot({ path: join(output, 'host-updating.png') })
await pause(5000)
updating = false
const back = Date.now()
await settled(() => window.term && line() === 'box$')
results.openedAfterUpdateMs = Date.now() - back
assert.ok(results.openedAfterUpdateMs < CREATE_HELD_MS + 5000, `opened after ${results.openedAfterUpdateMs} ms`)
assert.equal(await page.getByRole('status').count(), 0)

// A box the proxies cannot reach for a while is dialed again until it answers,
// and takes once what was typed meanwhile. (24 December 2026: 502, then 503,
// then nothing more was asked, and the box was back within 25 s.)
updating = true
unreached = true
creates = 0
await page.evaluate(() => { window.term = undefined; show('unreached') })
await says('Connecting. The sandbox is not answering yet.')
await page.screenshot({ path: join(output, 'not-answering.png') })
await page.keyboard.type('echo typed-$((40+2))')
await page.keyboard.press('Enter')
await pause(25_000)
await says('Connecting. The sandbox is not answering yet.')
updating = unreached = false
await settled(() => window.term && screenText().includes('typed-42') && line() === 'box$')
assert.equal((await page.evaluate(() => screenText())).split('typed-42').length, 2, 'typed once')
assert.equal(await page.getByRole('status').count(), 0)

// A box that goes away during the update is not waited for.
updating = true
creates = 0
await page.evaluate(() => { window.term = undefined; show('removed') })
await says('host is updating')
refusal = { status: 404 }
await page.getByText('The terminal could not find this sandbox.').waitFor({ timeout: CREATE_HELD_MS + 10_000 })
await page.getByRole('button', { name: 'Retry connection' }).waitFor()
assert.ok(creates >= 2, 'the box was asked again')

// Too many requests: asked again once the wait it names is over, not before.
refusal = { status: 429, retryAfter: 8 }
creates = 0
await page.evaluate(() => { window.term = undefined; show('busy') })
await says('opens by itself in a moment')
await pause(5000)
assert.equal(creates, 1, 'asked again before the wait was over')
refusal = undefined
updating = false
await settled(() => window.term && line() === 'box$')
updating = true

// What waiting cannot change is said at once, and not asked again. A box that is
// not found is asked for twice more: a controller that restarts says that too.
for (const [answer, words] of [
  [{ status: 403 }, 'Your access to this sandbox ended. Reload the page.'],
  [{ status: 404, code: 'SANDBOX_NOT_FOUND' }, 'The terminal could not find this sandbox.'],
  [{ status: 503, code: 'HOST_LOST' }, 'The machine that ran this sandbox stopped answering.'],
]) {
  refusal = answer
  creates = 0
  await page.evaluate((id) => { window.term = undefined; show(id) }, `final-${answer.status}`)
  if (answer.status === 404) {
    await pause(1500)
    await says('Connecting to terminal…')
  }
  await page.getByText(words).waitFor({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Retry connection' }).waitFor()
  await pause(4000)
  if (answer.status === 404) assert.ok(creates >= 3 && creates <= 5, `asked ${creates} times`)
  else assert.equal(creates, 1, `asked again after ${JSON.stringify(answer)}`)
}

// A network without WebSockets, and a box that turns every other input away.
// Each batch waits for the one before, and none is dropped or typed twice.
refusal = undefined
updating = false
httpOnly = true
await page.evaluate(() => { window.term = undefined; show('http') })
await settled(() => window.term && line() === 'box$')
await page.locator('.xterm').click()
await into('over-http.txt')
const slowly = text(3).slice(0, 480)
await page.keyboard.type(slowly, { delay: 45 })
await pause(2000)
await arrived('over-http.txt', slowly)
assert.ok(turnedAway > 20, `${turnedAway} were turned away`)
results.overHttp = { typed: slowly.length, turnedAway }
httpOnly = false

await context.close()
await browser.close()
for (const { shell } of running.values()) shell.kill()
server.close()
hosts.close()
server.closeAllConnections()
for (const file of await readdir(output)) if (file.endsWith('.webm')) await rename(join(output, file), join(output, 'typing.webm'))
console.log(JSON.stringify(results))
process.exit(0)
