// Screenshot the command exit status story from storybook-static; print each file as base64 between markers.
import { spawn } from 'node:child_process'
import { readFileSync, readdirSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const tag = process.argv[2]
const port = 20000 + Math.floor(Math.random() * 20000)
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '--directory', 'storybook-static'], { stdio: 'ignore' })
const base = `http://127.0.0.1:${port}`
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/index.json')).ok) break } catch {} await new Promise(r => setTimeout(r, 200)) }
const index = await (await fetch(base + '/index.json')).json()
const id = Object.keys(index.entries).find(key => key.startsWith('run-command-exit-status--'))
console.log('STORY', id)
const url = `${base}/iframe.html?id=${id}&viewMode=story`
const out = 'proof-out'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const emit = (file) => { console.log(`BEGIN-FILE ${file}`); console.log(readFileSync(`${out}/${file}`).toString('base64')); console.log(`END-FILE ${file}`) }

for (const [width, height] of [[1440, 900], [390, 1300]]) {
  const video = width === 1440
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width === 390 ? 2 : 1, locale: 'en-US', timezoneId: 'UTC', colorScheme: 'light',
    ...(video ? { recordVideo: { dir: `${out}/video`, size: { width, height } } } : {}) })
  const page = await context.newPage()
  await page.goto(url)
  const log = page.getByRole('log', { name: 'Conversation' })
  await log.getByText('second exited 0', { exact: false }).waitFor({ timeout: 30_000 })
  await page.waitForTimeout(800)
  // Open every collapsed tool row so its result is on screen.
  for (const toggle of await log.locator('[aria-expanded="false"]').all()) { await toggle.click(); await page.waitForTimeout(500) }
  await page.waitForTimeout(800)
  const name = `${tag}-conversation-${width}.png`
  await page.screenshot({ path: `${out}/${name}`, fullPage: true })
  console.log(`TEXT ${name} ` + JSON.stringify(await log.innerText()))
  const labels = await page.locator('.wr-open-call').evaluateAll(els => els.map(el => el.getAttribute('aria-label')))
  console.log(`INSPECT-LABELS ${width} ` + JSON.stringify(labels))
  emit(name)
  // Inspect each call in turn: the failed one, then the succeeded one.
  for (const [index, label] of [[0, 'failed'], [1, 'succeeded']]) {
    await page.locator('.wr-open-call').nth(index).click()
    await page.waitForTimeout(1200)
    const inspect = `${tag}-inspect-${label}-${width}.png`
    await page.screenshot({ path: `${out}/${inspect}`, fullPage: true })
    console.log(`TEXT ${inspect} ` + JSON.stringify(await page.getByRole('region', { name: 'Tool call' }).innerText().catch(e => String(e))))
    emit(inspect)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(1200)
  }
  await context.close()
  if (video) {
    const [file] = readdirSync(`${out}/video`)
    const named = `${tag}-conversation-1440.webm`
    const { renameSync } = await import('node:fs')
    renameSync(`${out}/video/${file}`, `${out}/${named}`)
    emit(named)
  }
}
await browser.close()
server.kill()
