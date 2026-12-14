// Locate, tap and act on the current screen of one WebdriverIO session.
import { ManinaClient, type ActResponse, type Point } from './api.js'
import { changed, type Shot } from './image.js'
import { Screen, type Driver } from './screen.js'

export interface ManinaOptions {
    /** API key; defaults to MANINA_API_KEY. */
    apiKey?: string
    /** API base URL; defaults to MANINA_LLM or https://llm.manina.ai. */
    llm?: string
    /** Threshold for "on screen" (0 to 1); defaults to MANINA_MIN_PRESENT or 0.5. */
    minPresent?: number
    /** How long maninaTap waits for the element to appear, in ms. Default 0: look once. */
    timeout?: number
    /** Pause between looks while waiting, in ms. Default 500. */
    interval?: number
    /** Override the action coordinate space; normally read from the driver. */
    viewport?: { width: number, height: number }
    /** App names the act model may open, mapped to an app id (Android package or iOS bundle id). */
    apps?: Record<string, string>
    /** Most steps one maninaAct may take before it returns. Default 30. */
    maxSteps?: number
    /** fetch implementation (tests). */
    fetch?: typeof fetch
}

export interface LocateOptions {
    minPresent?: number
    /** Wait up to this many ms for the element to appear. */
    timeout?: number
}

export interface Rect { x: number, y: number, width: number, height: number }

/** One locate, in the driver's action coordinates (points on iOS, pixels on Android). */
export interface LocateResult {
    description: string
    onScreen: boolean
    /** center of the element */
    x: number
    y: number
    rect: Rect
    presentProb: number | null
    confidence: number | null
    /** the call's id, for POST /v1/report */
    id: string | null
    ms: { screenshot: number, locate: number, server: number | null }
}

export interface ActOptions {
    /** Your own numbered plan (string or one step per array item). Default: the server drafts one. */
    plan?: string | string[]
    maxSteps?: number
    apps?: Record<string, string>
}

export interface ActStep {
    op: string
    step?: string
    stepText?: string
    opProb: number | null
    point?: Point
    text?: string
    id: string | null
}

export type ActReason = 'done' | 'max-steps' | 'unsure' | 'needs-app' | 'stuck'

export interface ActResult {
    /** true when the model said the goal is complete */
    done: boolean
    /** why it stopped: done; max-steps; unsure (a step below the confidence bar, handed back to you);
     * needs-app (OPEN of an app not in `apps`); stuck (pop-ups or no screen change several times in a row) */
    reason: ActReason
    /** the model's answer on DONE, for questions like "what is the battery level" */
    answer?: string
    steps: ActStep[]
    plan?: string
    memo?: string
}

export class ElementNotFoundError extends Error {
    constructor(description: string, hit?: LocateResult) {
        super(`Manina did not find "${description}" on screen` + (hit ? ` (present ${hit.presentProb}, confidence ${hit.confidence}).` : '.'))
        this.name = 'ElementNotFoundError'
    }
}

const KEYS: Record<string, string> = {
    enter: '', return: '', go: '', search: '', done: '',
    backspace: '', delete: '', tab: '', escape: '', esc: '', space: ' ',
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const env = (name: string) => process.env[name] || undefined

export class Manina {
    readonly client: ManinaClient
    readonly screen: Screen
    readonly opts: ManinaOptions
    private minPresent: number

    constructor(private d: Driver, opts: ManinaOptions = {}) {
        this.opts = opts
        this.client = new ManinaClient(opts)
        this.screen = new Screen(d, opts.viewport)
        this.minPresent = Number(opts.minPresent ?? env('MANINA_MIN_PRESENT') ?? 0.5)
    }

    /** Look once. */
    async look(description: string, minPresent = this.minPresent): Promise<LocateResult> {
        const cap = await this.screen.capture()
        const t1 = Date.now()
        const out = await this.client.locate({ image: cap.shot.image, text: description, min_present: minPresent })
        const locateMs = Date.now() - t1
        const p = out.point ?? { x: 0, y: 0 }
        const box = Array.isArray(out.box) ? out.box : [p.x, p.y, p.x + 1, p.y + 1]
        const s = (v: number) => Math.round(v * cap.scale)
        return {
            description,
            onScreen: Boolean(out.on_screen),
            x: s(p.x),
            y: s(p.y),
            rect: { x: s(box[0]), y: s(box[1]), width: Math.max(1, s(box[2] - box[0])), height: Math.max(1, s(box[3] - box[1])) },
            presentProb: out.present_prob ?? null,
            confidence: out.confidence ?? null,
            id: out.id ?? null,
            ms: { screenshot: cap.ms, locate: locateMs, server: out.latency_ms ?? null },
        }
    }

    /** Look until the element is on screen or `timeout` ms pass; returns the last look. */
    async locate(description: string, { minPresent, timeout = 0 }: LocateOptions = {}): Promise<LocateResult> {
        const deadline = Date.now() + timeout
        for (;;) {
            const hit = await this.look(description, minPresent)
            if (hit.onScreen || Date.now() >= deadline) return hit
            await sleep(this.opts.interval ?? 500)
        }
    }

    /** Locate and tap the center. Throws ElementNotFoundError when it is not on screen. */
    async tap(description: string, opts: LocateOptions = {}): Promise<LocateResult> {
        const hit = await this.locate(description, { timeout: this.opts.timeout ?? 0, ...opts })
        if (!hit.onScreen) throw new ElementNotFoundError(description, hit)
        await this.screen.tap(hit)
        return hit
    }

    /** Work toward a goal step by step with POST /v1/act until the model says it is done. */
    async act(goal: string, opts: ActOptions = {}): Promise<ActResult> {
        const maxSteps = opts.maxSteps ?? this.opts.maxSteps ?? 30
        const apps = { ...this.opts.apps, ...opts.apps }
        let plan = Array.isArray(opts.plan) ? opts.plan.map((s, i) => `${i + 1}. ${s}`).join('\n') : opts.plan
        let memo: string | undefined
        const history: string[] = []
        const steps: ActStep[] = []
        let other = 0
        let still = 0
        let pending: { line: string, before: Shot } | undefined
        const result = (done: boolean, reason: ActReason, answer?: string): ActResult => ({ done, reason, answer, steps, plan, memo })

        for (let n = 0; n < maxSteps; n++) {
            const cap = await this.screen.capture()
            if (pending) {
                const c = changed(pending.before, cap.shot)
                history.push(`${pending.line} -> ${c === undefined ? 'unknown' : c ? 'screen changed' : 'screen did NOT change'}`)
                still = c === false ? still + 1 : 0
                pending = undefined
                if (still >= 3) return result(false, 'stuck')
            }
            const out: ActResponse = await this.client.act({
                image: cap.shot.image,
                goal,
                ...(plan ? { plan } : { want_plan: true }),
                ...(history.length ? { history: history.slice(-5).join('\n') } : {}),
                ...(memo ? { memo } : {}),
            })
            plan = out.plan || out.planned || plan
            if (out.memo || out.note) memo = out.memo || out.note
            const s = (p?: Point | null) => p ? { x: Math.round(p.x * cap.scale), y: Math.round(p.y * cap.scale) } : undefined
            const point = s(out.point)
            const opProb = out.op_prob ?? null
            steps.push({ op: out.op, step: out.step, stepText: out.step_text, opProb, point, text: out.text ?? out.app ?? out.key, id: out.id ?? null })

            if (out.op === 'DONE') return result(true, 'done', out.answer)
            // Confidence gate from the API docs: below it, hand the step back instead of guessing.
            const sure = (opProb ?? 0) >= 0.75 && (out.op !== 'TAP' || (out.present_prob ?? 0) >= 0.5)
            const offPlan = out.step === 'other'
            if (!sure || (offPlan && ((opProb ?? 0) < 0.85 || (out.confidence ?? 0) < 0.6))) return result(false, 'unsure')
            other = offPlan ? other + 1 : 0
            if (other > 4) return result(false, 'stuck')

            const norm = (p?: Point | null) => p ? { x: Math.round(p.x / cap.shot.width * 1000), y: Math.round(p.y / cap.shot.height * 1000) } : undefined
            const line = await this.perform(out, point, s(out.to_point), cap.viewport, apps, norm(out.point))
            if (line === null) return result(false, 'needs-app')
            if (line === undefined) return result(false, 'unsure')
            pending = { line, before: cap.shot }
            if (out.op !== 'WAIT') await sleep(600) // let the screen settle before the next look
        }
        return result(false, 'max-steps')
    }

    /** Run one act step. Returns its history line, null when it needs an app it can't open, undefined when it can't run it. */
    private async perform(out: ActResponse, point: Point | undefined, to: Point | undefined,
        vp: { width: number, height: number }, apps: Record<string, string>, norm?: Point): Promise<string | null | undefined> {
        const d = this.d
        const sc = this.screen
        switch (out.op) {
        case 'TAP':
            if (!point) return undefined
            await sc.tap(point)
            return JSON.stringify({ action: 'tap', x: norm!.x, y: norm!.y })
        case 'TYPE':
            if (point) await sc.tap(point)
            if (!out.text) return undefined
            await sc.keys(out.text)
            return JSON.stringify({ action: 'type', text: out.text })
        case 'KEY': {
            const key = KEYS[(out.key || 'enter').toLowerCase()] ?? (out.key?.length === 1 ? out.key : undefined)
            if (!key) return undefined
            await sc.keys(key)
            return JSON.stringify({ action: 'key' })
        }
        case 'SWIPE_UP': case 'SWIPE_DOWN': case 'SWIPE_LEFT': case 'SWIPE_RIGHT': {
            const dir = out.op.slice(6).toLowerCase() as 'up' | 'down' | 'left' | 'right'
            // The finger moves the named way: SWIPE_UP goes bottom to top. Without a start box, a long
            // stroke across the middle of the screen.
            const clamp = (v: number, max: number) => Math.min(max - 1, Math.max(1, v))
            const [ux, uy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir]
            const len = uy ? vp.height * 0.35 : vp.width * 0.6
            const from = point ?? { x: vp.width * (0.5 - ux * 0.3), y: vp.height * (0.5 - uy * 0.2) }
            await sc.stroke(from, { x: clamp(from.x + ux * len, vp.width), y: clamp(from.y + uy * len, vp.height) }, 300)
            return JSON.stringify({ action: 'swipe', direction: dir })
        }
        case 'DRAG': case 'FLICK':
            if (!point || !to) return undefined
            await sc.stroke(point, to, out.op === 'DRAG' ? 800 : 150, out.op === 'DRAG' ? 400 : 0)
            return JSON.stringify({ action: 'swipe', direction: Math.abs(to.x - point.x) > Math.abs(to.y - point.y) ? (to.x > point.x ? 'right' : 'left') : (to.y > point.y ? 'down' : 'up') })
        case 'BACK':
            if (d.isIOS && d.isNativeContext !== false) await sc.stroke({ x: 2, y: vp.height / 2 }, { x: vp.width * 0.7, y: vp.height / 2 }, 250)
            else await d.back?.()
            return JSON.stringify({ action: 'back' })
        case 'HOME':
            if (d.isIOS) await d.execute('mobile: pressButton', { name: 'home' })
            else await d.execute('mobile: pressKey', { keycode: 3 })
            return JSON.stringify({ action: 'home' })
        case 'OPEN': {
            const name = out.app || ''
            const id = apps[name] ?? Object.entries(apps).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1]
            if (!id || !d.activateApp) return null
            await d.activateApp(id)
            return JSON.stringify({ action: 'open', app: name })
        }
        case 'WAIT':
            await sleep(1500)
            return JSON.stringify({ action: 'wait' })
        case 'NOTE':
            return JSON.stringify({ action: 'wait' })
        default:
            return undefined
        }
    }
}
