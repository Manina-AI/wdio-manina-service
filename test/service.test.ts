import { afterEach, describe, expect, it } from 'vitest'
import { ElementNotFoundError } from '../src/index.js'
import { ANDROID, IPHONE, fakeApi, hit, miss, session } from './fake.js'

const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf'
let open: Awaited<ReturnType<typeof session>>[] = []
async function start(...args: Parameters<typeof session>) {
    const s = await session(...args)
    open.push(s)
    return s
}
afterEach(async () => {
    for (const s of open) { await s.browser.deleteSession().catch(() => {}); await s.d.close() }
    open = []
})

const move = (actions: any[]) => actions[0][0].actions[0]

describe('maninaLocate', () => {
    it('sends a 540 px JPEG and scales back to Android pixels', async () => {
        const api = fakeApi({ '/v1/locate': [hit(270, 600)] })
        const { browser } = await start(ANDROID, { fetch: api.fetch })
        const r = await browser.maninaLocate('blue Login button')
        expect(r).toMatchObject({ onScreen: true, x: 540, y: 1200, rect: { x: 520, y: 1190, width: 40, height: 20 }, id: 'loc_1' })
        const body = api.bodies[0].body
        expect(body.text).toBe('blue Login button')
        expect(body.min_present).toBe(0.5)
        expect(Buffer.from(body.image, 'base64').subarray(0, 2).toString('hex')).toBe('ffd8') // JPEG
    })

    it('scales to iOS points (3x pixel ratio)', async () => {
        const api = fakeApi({ '/v1/locate': [hit(270, 600)] })
        const { browser } = await start(IPHONE, { fetch: api.fetch })
        const r = await browser.maninaLocate('cart icon')
        // 1170 px screenshot sent at 540 px; window 390 pt wide: 270 * 390 / 540 = 195
        expect(r.x).toBe(195)
        expect(r.y).toBe(433)
    })

    it('waits up to timeout for the element', async () => {
        const api = fakeApi({ '/v1/locate': [miss, miss, hit(100, 100)] })
        const { browser } = await start(ANDROID, { fetch: api.fetch })
        const r = await browser.maninaLocate('Allow button', { timeout: 5000 })
        expect(r.onScreen).toBe(true)
        expect(api.bodies).toHaveLength(3)
    })
})

describe('maninaTap', () => {
    it('taps the center with a W3C touch action', async () => {
        const api = fakeApi({ '/v1/locate': [hit(270, 600)] })
        const { browser, actions } = await start(IPHONE, { fetch: api.fetch })
        await browser.maninaTap('Login')
        const a = actions()
        expect(a).toHaveLength(1)
        expect(a[0][0].parameters.pointerType).toBe('touch')
        expect(move(a)).toMatchObject({ type: 'pointerMove', x: 195, y: 433 })
    })

    it('throws ElementNotFoundError and does not tap when it is not on screen', async () => {
        const api = fakeApi({ '/v1/locate': [miss] })
        const { browser, actions } = await start(ANDROID, { fetch: api.fetch })
        await expect(browser.maninaTap('Login')).rejects.toBeInstanceOf(ElementNotFoundError)
        expect(actions()).toHaveLength(0)
    })

    it('passes minPresent through', async () => {
        const api = fakeApi({ '/v1/locate': [hit(10, 10)] })
        const { browser } = await start(ANDROID, { fetch: api.fetch, minPresent: 0.7 })
        await browser.maninaTap('Pay button')
        expect(api.bodies[0].body.min_present).toBe(0.7)
    })
})

describe('manina selector strategy', () => {
    it("$('manina=...') returns an element whose click taps the point", async () => {
        const api = fakeApi({ '/v1/locate': [hit(270, 600)] })
        const { browser, actions } = await start(ANDROID, { fetch: api.fetch })
        const el = await browser.$('manina=blue Login button')
        expect(el.elementId).toMatch(/^manina-/)
        expect(await el.getText()).toBe('blue Login button')
        expect(await el.getLocation()).toEqual({ x: 520, y: 1190 })
        expect(await el.getSize()).toEqual({ width: 40, height: 20 })
        expect(await el.isDisplayed()).toBe(true)
        await el.click()
        expect(move(actions())).toMatchObject({ x: 540, y: 1200 })
    })

    it('chains: $(...).click() without awaiting the element', async () => {
        const api = fakeApi({ '/v1/locate': [hit(270, 600)] })
        const { browser, actions } = await start(ANDROID, { fetch: api.fetch })
        await browser.$('manina=blue Login button').click()
        expect(move(actions())).toMatchObject({ x: 540, y: 1200 })
    })

    it('custom$ works too', async () => {
        const api = fakeApi({ '/v1/locate': [hit(100, 50)] })
        const { browser } = await start(ANDROID, { fetch: api.fetch })
        const el = await browser.custom$('manina', 'Settings gear icon')
        expect(await el.getLocation('x')).toBe(180)
    })

    it('setValue taps, then types with key actions', async () => {
        const api = fakeApi({ '/v1/locate': [hit(100, 50)] })
        const { browser, actions } = await start(ANDROID, { fetch: api.fetch })
        await browser.$('manina=Search field').setValue('hi')
        const a = actions()
        expect(move(a)).toMatchObject({ x: 200, y: 100 })
        expect(a[1][0].actions).toEqual([{ type: 'keyDown', value: 'h' }, { type: 'keyUp', value: 'h' }, { type: 'keyDown', value: 'i' }, { type: 'keyUp', value: 'i' }])
    })

    it('$$ returns one element or none', async () => {
        const api = fakeApi({ '/v1/locate': [hit(1, 1), miss] })
        const { browser } = await start(ANDROID, { fetch: api.fetch })
        expect(await browser.$$('manina=Login')).toHaveLength(1)
        expect(await browser.$$('manina=Logout')).toHaveLength(0)
    })

    it('an absent element does not exist, and click fails after the wait', async () => {
        const api = fakeApi({ '/v1/locate': Array(50).fill(miss) })
        const { browser, actions } = await start(ANDROID, { fetch: api.fetch })
        const el = await browser.$('manina=Logout')
        expect(await el.isExisting()).toBe(false)
        await expect(el.click()).rejects.toThrow()
        expect(actions()).toHaveLength(0)
    })

    it('other selectors and execute go to the driver', async () => {
        const api = fakeApi({})
        const { browser, d } = await start(ANDROID, { fetch: api.fetch })
        const el = await browser.$('~login')
        expect(el.elementId).toBe('native-1')
        expect(await browser.execute('return 1')).toBe('page')
        expect(api.bodies).toHaveLength(0)
        expect(d.calls.some((c) => c.path.startsWith('/element') && c.body.using === 'accessibility id')).toBe(true)
    })
})

describe('maninaAct', () => {
    const tap = (step: string, extra = {}) => ({ id: 'act_1', op: 'TAP', op_prob: 0.95, step, point: { x: 270, y: 600 }, box: [260, 590, 280, 610], present_prob: 0.98, confidence: 0.9, plan: '1. Tap Wi-Fi', ...extra })

    it('loops until DONE, with a drafted plan and history', async () => {
        const api = fakeApi({ '/v1/act': [tap('step 1'), { id: 'act_2', op: 'DONE', op_prob: 0.97, step: 'done', answer: 'On' }] })
        const { browser, actions } = await start(ANDROID, { fetch: api.fetch })
        const r = await browser.maninaAct('Is Wi-Fi on?')
        expect(r).toMatchObject({ done: true, reason: 'done', answer: 'On', plan: '1. Tap Wi-Fi' })
        expect(r.steps.map((s) => s.op)).toEqual(['TAP', 'DONE'])
        expect(move(actions())).toMatchObject({ x: 540, y: 1200 })
        const [first, second] = api.bodies.map((b) => b.body)
        expect(first.want_plan).toBe(true)
        expect(first.history).toBeUndefined()
        expect(second.plan).toBe('1. Tap Wi-Fi')
        expect(second.history).toBe('{"action":"tap","x":500,"y":500} -> screen did NOT change')
    })

    it('uses your plan and reports a screen change', async () => {
        const api = fakeApi({ '/v1/act': [tap('step 1'), () => ({ op: 'DONE', op_prob: 0.9, step: 'done' })] })
        const s = await start(ANDROID, { fetch: api.fetch })
        s.d.calls.length = 0
        const p = s.browser.maninaAct('Open Wi-Fi', { plan: ['Open Settings', 'Tap Wi-Fi'] })
        // change the screen after the first look
        const timer = setInterval(() => { if (s.d.calls.some((c) => c.path === '/actions')) { s.d.shade = 30; clearInterval(timer) } }, 5)
        const r = await p
        clearInterval(timer)
        expect(r.done).toBe(true)
        expect(api.bodies[0].body.plan).toBe('1. Open Settings\n2. Tap Wi-Fi')
        expect(api.bodies[0].body.want_plan).toBeUndefined()
        expect(api.bodies[1].body.history).toMatch(/-> screen changed$/)
    })

    it('hands a low-confidence step back instead of guessing', async () => {
        const api = fakeApi({ '/v1/act': [tap('step 1', { op_prob: 0.5 })] })
        const { browser, actions } = await start(ANDROID, { fetch: api.fetch })
        const r = await browser.maninaAct('Delete everything')
        expect(r).toMatchObject({ done: false, reason: 'unsure' })
        expect(actions()).toHaveLength(0)
    })

    it('opens apps from the apps map, and stops with needs-app otherwise', async () => {
        const open = { op: 'OPEN', op_prob: 0.95, step: 'step 1', app: 'Settings' }
        const api = fakeApi({ '/v1/act': [open, { op: 'DONE', op_prob: 0.9, step: 'done' }, open] })
        const { browser, d } = await start(ANDROID, { fetch: api.fetch })
        expect((await browser.maninaAct('Open Settings', { apps: { settings: 'com.android.settings' } })).done).toBe(true)
        const activate = d.calls.find((c) => c.path === '/appium/device/activate_app' || c.body?.script === 'mobile: activateApp')
        expect(JSON.stringify(activate?.body)).toContain('com.android.settings')
        expect((await browser.maninaAct('Open Settings')).reason).toBe('needs-app')
    })

    it('stops at maxSteps', async () => {
        const api = fakeApi({ '/v1/act': [{ op: 'WAIT', op_prob: 0.9, step: 'step 1' }, { op: 'WAIT', op_prob: 0.9, step: 'step 1' }] })
        const { browser } = await start(ANDROID, { fetch: api.fetch, maxSteps: 1 })
        const r = await browser.maninaAct('Wait')
        expect(r).toMatchObject({ done: false, reason: 'max-steps' })
    }, 10000)

    it('presses Home on Android with mobile: pressKey', async () => {
        const api = fakeApi({ '/v1/act': [{ op: 'HOME', op_prob: 0.9, step: 'step 1' }, { op: 'DONE', op_prob: 0.9, step: 'done' }] })
        const { browser, d } = await start(ANDROID, { fetch: api.fetch })
        await browser.maninaAct('Go home')
        expect(d.calls.find((c) => c.path === '/execute/sync')?.body).toEqual({ script: 'mobile: pressKey', args: [{ keycode: 3 }] })
    })
})
