// A fake Appium server (just the WebDriver endpoints the service uses) and a fake Manina API.
import { randomUUID } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import { PNG } from 'pngjs'
import { remote } from 'webdriverio'
import { registerManina, type ManinaOptions } from '../src/index.js'

export interface Phone {
    platform: 'Android' | 'iOS'
    shot: { width: number, height: number }
    window: { width: number, height: number }
}

export const ANDROID: Phone = { platform: 'Android', shot: { width: 1080, height: 2400 }, window: { width: 1080, height: 2400 } }
export const IPHONE: Phone = { platform: 'iOS', shot: { width: 1170, height: 2532 }, window: { width: 390, height: 844 } }

export function png(width: number, height: number, shade = 200): string {
    const p = new PNG({ width, height })
    p.data.fill(shade)
    return PNG.sync.write(p).toString('base64')
}

export interface Driver {
    url: string
    port: number
    phone: Phone
    calls: { method: string, path: string, body: any }[]
    /** what the next screenshots return (shade of grey); change it to make the screen "change" */
    shade: number
    close(): Promise<void>
}

export async function fakeAppium(phone: Phone): Promise<Driver> {
    const shots = new Map<number, string>()
    const sessionId = randomUUID() // unique: WebdriverIO 9 refuses commands for an id it has seen deleted
    const d: Driver = { url: '', port: 0, phone, calls: [], shade: 200, close: async () => {} }
    const server: Server = createServer((req, res) => {
        let raw = ''
        req.on('data', (c) => { raw += c })
        req.on('end', () => {
            const body = raw ? JSON.parse(raw) : undefined
            const path = (req.url || '').replace(/^\/session\/[^/]+/, '')
            d.calls.push({ method: req.method!, path, body })
            const send = (value: unknown) => { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ value })) }
            if (req.method === 'POST' && req.url === '/session') {
                return send({ sessionId, capabilities: { platformName: phone.platform, 'appium:automationName': phone.platform === 'iOS' ? 'XCUITest' : 'UiAutomator2' } })
            }
            if (path === '/screenshot') {
                if (!shots.has(d.shade)) shots.set(d.shade, png(phone.shot.width, phone.shot.height, d.shade))
                return send(shots.get(d.shade))
            }
            if (path === '/window/rect') return send({ x: 0, y: 0, ...phone.window })
            if (path === '/elements' && req.method === 'POST') return send([{ 'element-6066-11e4-a52e-4f735466cecf': 'native-1' }])
            if (path === '/element' && req.method === 'POST') return send({ 'element-6066-11e4-a52e-4f735466cecf': 'native-1' })
            if (path === '/execute/sync') return send(body?.script === 'mobile: pressKey' ? null : 'page')
            send(null)
        })
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()))
    d.port = (server.address() as { port: number }).port
    d.close = () => new Promise((r) => { server.closeAllConnections(); server.close(() => r()) })
    return d
}

export interface Api {
    fetch: typeof fetch
    bodies: { path: string, body: any }[]
}

/** A fake Manina API: each reply is an object (200), a number (that status), or a function of the body. */
export function fakeApi(replies: Record<string, (unknown | ((body: any) => unknown))[]>): Api {
    const api: Api = {
        bodies: [],
        fetch: (async (url: string, init: RequestInit) => {
            const path = new URL(url).pathname
            const body = JSON.parse(String(init.body))
            api.bodies.push({ path, body })
            let r = replies[path]?.length ? replies[path].shift() : 500
            if (typeof r === 'function') r = r(body)
            if (typeof r === 'number') return new Response('{"error":"x"}', { status: r })
            return new Response(JSON.stringify(r), { status: 200 })
        }) as typeof fetch,
    }
    return api
}

export async function session(phone: Phone, opts: ManinaOptions = {}) {
    const d = await fakeAppium(phone)
    const browser = await remote({
        hostname: '127.0.0.1', port: d.port, path: '/', logLevel: 'silent', waitforTimeout: 600, waitforInterval: 200,
        capabilities: { platformName: phone.platform, 'appium:automationName': phone.platform === 'iOS' ? 'XCUITest' : 'UiAutomator2' } as never,
    })
    registerManina(browser, { apiKey: 'hsk_test_x', interval: 10, ...opts })
    return { d, browser, actions: () => d.calls.filter((c) => c.path === '/actions' && c.method === 'POST').map((c) => c.body.actions) }
}

export const hit = (x: number, y: number, extra: object = {}) => ({ id: 'loc_1', on_screen: true, point: { x, y }, box: [x - 10, y - 5, x + 10, y + 5], present_prob: 0.99, confidence: 0.9, latency_ms: 120, ...extra })
export const miss = { id: 'loc_2', on_screen: false, point: { x: 1, y: 1 }, box: [0, 0, 2, 2], present_prob: 0.1, confidence: 0.1 }
