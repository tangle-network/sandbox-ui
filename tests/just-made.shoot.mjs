// Pictures and, with a third argument, the frames of a short video of one new
// workflow in a list of fifteen. Usage: node just-made.shoot.mjs <folder> <name> [video]
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const [folder, name, video] = process.argv.slice(2)
const story = 'http://127.0.0.1:6107/iframe.html?id=dashboard-justmade--list&viewMode=story&globals=sandboxTheme:light'
const browser = await chromium.launch({ headless: true })
for (const width of [1440, 390]) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
  await page.goto(story)
  await page.getByRole('link', { name: 'count-orders' }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.getByRole('button', { name: 'New workflow' }).click()
  await page.mouse.move(0, 0)
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${folder}/${name}-${width}.png`, fullPage: true })
  const names = await page.getByRole('listitem').getByRole('link').allTextContents()
  console.log(name, width, 'first row:', names[0], '| rows shown:', await page.getByRole('listitem').count(), '| new one shown:', names.includes('welcome-letter'))
  await page.close()
}
if (video) {
  await mkdir(`${folder}/frames`)
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto(story)
  await page.getByRole('link', { name: 'count-orders' }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  const lines = []
  const film = async (seconds) => {
    const file = `${String(lines.length).padStart(3, '0')}.png`
    await page.screenshot({ path: `${folder}/frames/${file}` })
    lines.push(`file '${file}'\nduration ${seconds}`)
  }
  await film(1.5)
  await page.getByRole('button', { name: 'New workflow' }).hover()
  await film(0.8)
  await page.getByRole('button', { name: 'New workflow' }).click()
  await film(2.5)
  await page.getByRole('link', { name: 'welcome-letter' }).hover()
  await film(2)
  // The list's last picture needs a second line, or its length is ignored.
  lines.push(lines.at(-1).split('\n')[0])
  await writeFile(`${folder}/frames/frames.txt`, `${lines.join('\n')}\n`)
}
await browser.close()
