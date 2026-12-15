// Selector vs description on a real Android phone: for each target, tap it once with the best selector written
// from the page source (no Manina), reset, then once by description (one maninaLocate call, then the same W3C
// tap maninaTap does, so the box can be drawn); judge both by the next screen.
//
//   MANINA_API_KEY=... node examples/benefit-check.mjs examples/targets-emulator.mjs [out-dir]
//
// Needs Appium with the UiAutomator2 driver on 127.0.0.1:4723 (APPIUM_PORT to change it), one phone on adb,
// and `npm run build` first. The test pages in examples/pages are served to the phone through `adb reverse`.
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PNG } from 'pngjs'
import jpeg from 'jpeg-js'
import { remote } from 'webdriverio'
import { registerManina } from 'wdio-manina-service'

const here = dirname(fileURLToPath(import.meta.url))
const targetsFile = resolve(process.argv[2] || join(here, 'targets-emulator.mjs'))
const out = resolve(process.argv[3] || 'benefit')
mkdirSync(out, { recursive: true })
const { targets, capabilities = {}, setup, teardown, redact } = await import(pathToFileURL(targetsFile).href)

// Serve examples/pages on the phone's localhost:23517.
// The test pages report each tap to /hit?h=<what>, so a tap is judged the same way in every browser.
const PORT = 23517
const hits = []
const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    if (url.pathname === '/hit') { hits.push(url.searchParams.get('h')); return res.writeHead(204).end() }
    try {
        const file = join(here, 'pages', new URL(req.url, 'http://x').pathname.replace(/^\/+/, '') || 'index.html')
        const body = readFileSync(file)
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(body)
    } catch { res.writeHead(404).end() }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const adb = (...a) => execFileSync('adb', [...(process.env.ANDROID_SERIAL ? ['-s', process.env.ANDROID_SERIAL] : []), ...a], { encoding: 'utf8' })
adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`)

const driver = await remote({
    hostname: '127.0.0.1', port: Number(process.env.APPIUM_PORT || 4723), logLevel: 'warn', waitforTimeout: 2000,
    capabilities: {
        platformName: 'Android', 'appium:automationName': 'UiAutomator2', 'appium:noReset': true, 'appium:newCommandTimeout': 600,
        ...(process.env.ANDROID_SERIAL ? { 'appium:udid': process.env.ANDROID_SERIAL } : {}), ...capabilities,
    },
})
registerManina(driver)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const page = (name) => `http://127.0.0.1:${PORT}/${name}`
const ctx = { driver, page, sleep, adb, hits, source: () => driver.getPageSource() }

/** Save the screen as a 360 px wide JPEG, with a red box drawn on it when given (in screenshot pixels). */
async function save(file, box) {
    const png = PNG.sync.read(Buffer.from(await driver.takeScreenshot(), 'base64'))
    // Black out what the targets file names as private on this screen (account names, network names).
    for (const [x1, y1, x2, y2] of redact ? redact(await driver.getPageSource()) : []) {
        for (let y = Math.max(0, y1); y < Math.min(png.height, y2); y++) {
            for (let x = Math.max(0, x1); x < Math.min(png.width, x2); x++) png.data.fill(0, (y * png.width + x) * 4, (y * png.width + x) * 4 + 3)
        }
    }
    if (box) {
        const t = Math.max(4, Math.round(png.width / 180))
        const [x1, y1, x2, y2] = box.map(Math.round)
        for (let y = Math.max(0, y1 - t); y < Math.min(png.height, y2 + t); y++) {
            for (let x = Math.max(0, x1 - t); x < Math.min(png.width, x2 + t); x++) {
                if (x >= x1 && x < x2 && y >= y1 && y < y2) continue
                const i = (y * png.width + x) * 4
                png.data[i] = 230; png.data[i + 1] = 30; png.data[i + 2] = 30
            }
        }
    }
    const w = 360, h = Math.round(png.height * w / png.width), o = Buffer.alloc(w * h * 4)
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const s = (Math.floor(y * png.height / h) * png.width + Math.floor(x * png.width / w)) * 4
            o.set(png.data.subarray(s, s + 3), (y * w + x) * 4); o[(y * w + x) * 4 + 3] = 255
        }
    }
    writeFileSync(join(out, file), jpeg.encode({ data: o, width: w, height: h }, 80).data)
}

/** Wait until the screen stops changing (two equal screenshots in a row, at most about 5 s), so neither method
 * looks at a screen that is still loading. */
async function settle() {
    let prev
    for (let i = 0; i < 12; i++) {
        const shot = await driver.takeScreenshot()
        if (shot === prev) return
        prev = shot
        await sleep(400)
    }
}

// Finished rows are kept in rows.jsonl, so a run that stops (a driver crash, a lost device) resumes where it was.
const rowsFile = join(out, 'rows.jsonl')
await setup?.(ctx)
const done = existsSync(rowsFile) ? readFileSync(rowsFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
try {
for (const t of targets) {
    if (done.some((r) => r.id === t.id)) continue
    const row = { id: t.id, name: t.name, kind: t.kind }
    // Before: the selector.
    await t.open(ctx)
    await settle()
    hits.length = 0
    if (!t.selector) {
        row.selector = 'impossible'
        row.selectorNote = t.why
    } else {
        const el = await driver.$(t.selector)
        if (await el.isExisting()) {
            await el.click()
            await sleep(t.settle ?? 1200)
            await settle()
            row.selector = (await t.check(ctx)) ? 'right' : 'wrong'
        } else {
            row.selector = 'impossible'
            row.selectorNote = 'not found'
        }
    }
    // After: the description.
    await t.open(ctx)
    await settle()
    hits.length = 0
    const scale = (await driver.getWindowRect()).width / PNG.sync.read(Buffer.from(await driver.takeScreenshot(), 'base64')).width
    const t0 = Date.now()
    const hit = await driver.maninaLocate(t.description)
    const wall = Date.now() - t0
    row.calls = 1
    const box = [hit.rect.x, hit.rect.y, hit.rect.x + hit.rect.width, hit.rect.y + hit.rect.height].map((v) => v / scale)
    await save(`${t.id}-before.jpg`, box)
    if (hit.onScreen) {
        await driver.performActions([{ type: 'pointer', id: 'finger', parameters: { pointerType: 'touch' }, actions: [
            { type: 'pointerMove', duration: 0, x: hit.x, y: hit.y }, { type: 'pointerDown', button: 0 },
            { type: 'pause', duration: 80 }, { type: 'pointerUp', button: 0 }] }])
        await driver.releaseActions()
        await sleep(t.settle ?? 1200)
        await settle()
        row.manina = (await t.check(ctx)) ? 'right' : 'wrong'
    } else {
        row.manina = 'not found'
    }
    await save(`${t.id}-after.jpg`)
    row.ms = { wall, locate: hit.ms.locate, server: hit.ms.server }
    row.description = t.description
    row.selectorUsed = t.selector
    if (t.positional) row.positional = true // the selector picks the element by its position only
    console.log(JSON.stringify(row))
    appendFileSync(rowsFile, JSON.stringify(row) + '\n')
    done.push(row)
    await t.close?.(ctx)
}
} finally {
    await teardown?.(ctx)
    await driver.deleteSession().catch(() => {})
    server.close()
}

const results = targets.map((t) => done.find((r) => r.id === t.id)).filter(Boolean)
if (results.length < targets.length) { console.log(`${results.length} of ${targets.length} done; run again to finish`); process.exit(1) }
const ms = results.map((r) => r.ms)
const calls = results.reduce((n, r) => n + r.calls, 0)
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
const stat = (k) => ({ median: q(ms.map((m) => m[k]), 0.5), p90: q(ms.map((m) => m[k]), 0.9) })
const summary = {
    targets: results.length,
    selector: Object.fromEntries(['right', 'wrong', 'impossible'].map((k) => [k, results.filter((r) => r.selector === k).length])),
    manina: Object.fromEntries(['right', 'wrong', 'not found'].map((k) => [k, results.filter((r) => r.manina === k).length])),
    latencyMs: { wholeLocate: stat('wall'), locateRoundTrip: stat('locate'), server: stat('server') },
    calls,
    costUsd: +(calls * 0.0003).toFixed(4),
}
writeFileSync(join(out, 'results.json'), JSON.stringify({ summary, results }, null, 2))
console.log(JSON.stringify(summary, null, 2))
