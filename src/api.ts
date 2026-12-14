// The Manina HTTP API: POST /v1/locate and POST /v1/act. Bearer API key, JSON in and out.
// 503 (busy) is never billed and says Retry-After: 1; a few quick retries ride out a short spike.
import { VERSION } from './version.js'

export const DEFAULT_LLM = 'https://llm.manina.ai'

export class SignedOutError extends Error {
    constructor() {
        super('Manina: no API key. Set MANINA_API_KEY or pass services: [[\'manina\', { apiKey }]]. '
            + 'Get one at https://manina.ai/account/api-keys')
        this.name = 'SignedOutError'
    }
}

const WHY: Record<number, string> = {
    400: 'the request was refused',
    401: 'the API key is invalid',
    402: 'out of credit: top up at https://manina.ai/account',
    413: 'the screenshot is too large',
    429: 'too many requests, slow down',
    503: 'Manina is busy, try again',
}

export class ManinaApiError extends Error {
    status: number
    constructor(path: string, status: number, detail = '') {
        const why = WHY[status]
        super(`Manina ${path} failed (${status}${why ? ': ' + why : ''})${detail ? ' ' + detail : ''}`)
        this.name = 'ManinaApiError'
        this.status = status
    }
}

export interface Point { x: number, y: number }
export type Box = [number, number, number, number]

/** The raw /v1/locate answer, in the pixels of the image that was sent. */
export interface LocateResponse {
    id?: string
    point: Point
    box?: Box
    on_screen: boolean
    present_prob?: number
    confidence?: number
    latency_ms?: number
}

/** The raw /v1/act answer, in the pixels of the image that was sent. */
export interface ActResponse {
    id?: string
    op: string
    op_prob?: number
    step?: string
    step_prob?: number | null
    step_text?: string
    box?: Box | null
    point?: Point | null
    to_point?: Point | null
    present_prob?: number | null
    confidence?: number | null
    text?: string
    app?: string
    key?: string
    answer?: string
    note?: string
    memo?: string
    plan?: string
    planned?: string
    latency_ms?: number
}

export interface ClientOptions {
    apiKey?: string
    llm?: string
    fetch?: typeof fetch
}

export class ManinaClient {
    private apiKey?: string
    private llm: string
    private fetchImpl: typeof fetch

    constructor({ apiKey, llm, fetch: fetchImpl }: ClientOptions = {}) {
        this.apiKey = apiKey || process.env.MANINA_API_KEY || undefined
        this.llm = (llm || process.env.MANINA_LLM || DEFAULT_LLM).replace(/\/+$/, '')
        this.fetchImpl = fetchImpl || fetch
    }

    locate(body: { image: string, text: string, min_present?: number }): Promise<LocateResponse> {
        return this.post('/v1/locate', body) as Promise<LocateResponse>
    }

    act(body: { image: string, goal: string, plan?: string, history?: string, memo?: string, want_plan?: boolean }): Promise<ActResponse> {
        return this.post('/v1/act', body) as Promise<ActResponse>
    }

    private async post(path: string, body: object): Promise<unknown> {
        if (!this.apiKey) throw new SignedOutError()
        for (let attempt = 0; ; attempt++) {
            const res = await this.fetchImpl(this.llm + path, {
                method: 'POST',
                headers: {
                    Authorization: 'Bearer ' + this.apiKey,
                    'Content-Type': 'application/json',
                    'User-Agent': 'wdio-manina-service/' + VERSION,
                },
                body: JSON.stringify(body),
            })
            if (res.status === 503 && attempt < 3) {
                await new Promise((r) => setTimeout(r, 1000))
                continue
            }
            const text = await res.text()
            if (!res.ok) throw new ManinaApiError(path, res.status, text.slice(0, 200))
            return JSON.parse(text)
        }
    }
}
