import { afterEach, describe, expect, it, vi } from 'vitest'
import { ManinaApiError, ManinaClient, SignedOutError } from '../src/index.js'
import { changed, imageSize, shrink } from '../src/image.js'
import { fakeApi, png } from './fake.js'

afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers() })

describe('ManinaClient', () => {
    it('needs an API key', async () => {
        vi.stubEnv('MANINA_API_KEY', '')
        await expect(new ManinaClient().locate({ image: 'x', text: 'y' })).rejects.toBeInstanceOf(SignedOutError)
    })

    it('reads MANINA_API_KEY and MANINA_LLM, and sends a Bearer key', async () => {
        vi.stubEnv('MANINA_API_KEY', 'hsk_live_env')
        vi.stubEnv('MANINA_LLM', 'https://sg.llm.manina.ai/')
        const seen: { url: string, init: RequestInit }[] = []
        const fetch = (async (url: string, init: RequestInit) => { seen.push({ url, init }); return new Response('{"on_screen":false,"point":{"x":0,"y":0}}') }) as typeof globalThis.fetch
        await new ManinaClient({ fetch }).locate({ image: 'x', text: 'y' })
        expect(seen[0].url).toBe('https://sg.llm.manina.ai/v1/locate')
        expect((seen[0].init.headers as Record<string, string>).Authorization).toBe('Bearer hsk_live_env')
    })

    it('retries 503 (busy, never billed) up to 3 times', async () => {
        vi.useFakeTimers()
        const api = fakeApi({ '/v1/locate': [503, 503, { on_screen: true, point: { x: 1, y: 2 } }] })
        const p = new ManinaClient({ apiKey: 'k', fetch: api.fetch }).locate({ image: 'x', text: 'y' })
        await vi.runAllTimersAsync()
        expect((await p).point).toEqual({ x: 1, y: 2 })
        expect(api.bodies).toHaveLength(3)
    })

    it('explains errors with the status', async () => {
        const api = fakeApi({ '/v1/act': [402], '/v1/locate': [401] })
        const c = new ManinaClient({ apiKey: 'k', fetch: api.fetch })
        const e = await c.act({ image: 'x', goal: 'g' }).catch((e) => e)
        expect(e).toBeInstanceOf(ManinaApiError)
        expect(e.status).toBe(402)
        expect(e.message).toContain('out of credit')
        await expect(c.locate({ image: 'x', text: 'y' })).rejects.toThrow(/401: the API key is invalid/)
    })
})

describe('images', () => {
    it('reads PNG and JPEG sizes', () => {
        expect(imageSize(png(30, 20))).toEqual({ width: 30, height: 20 })
        const small = shrink(png(1080, 2400))
        expect(imageSize(small.image)).toEqual({ width: 540, height: 1200 })
    })

    it('shrinks wide screenshots to 540 px and leaves small ones alone', () => {
        expect(shrink(png(1170, 2532))).toMatchObject({ width: 540, height: 1169, sourceWidth: 1170 })
        const s = png(400, 800)
        expect(shrink(s)).toMatchObject({ image: s, width: 400, sourceWidth: 400 })
    })

    it('tells whether the screen changed', () => {
        const a = shrink(png(600, 1000, 200))
        expect(changed(a, shrink(png(600, 1000, 200)))).toBe(false)
        expect(changed(a, shrink(png(600, 1000, 20)))).toBe(true)
        expect(changed(a, undefined)).toBeUndefined()
    })
})
