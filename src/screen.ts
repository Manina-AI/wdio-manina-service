// The phone side: screenshots through the driver, the scale from screenshot pixels to the coordinates W3C
// actions take, and the gestures themselves. Everything here goes through standard WebDriver/Appium
// commands, so it works the same on a local Appium server and on a cloud device farm.
import { shrink, type Shot } from './image.js'
import type { Point } from './api.js'

/** The subset of a WebdriverIO browser this service uses. */
export interface Driver {
    takeScreenshot(): Promise<string>
    getWindowRect?(): Promise<{ width: number, height: number }>
    getWindowSize?(): Promise<{ width: number, height: number }>
    performActions(actions: object[]): Promise<void>
    releaseActions?(): Promise<void>
    execute(script: unknown, ...args: unknown[]): Promise<unknown>
    back?(): Promise<void>
    activateApp?(appId: string): Promise<void>
    pause?(ms: number): Promise<unknown>
    isMobile?: boolean
    isAndroid?: boolean
    isIOS?: boolean
    isNativeContext?: boolean
}

export interface Capture {
    shot: Shot
    /** factor from the sent image's pixels to action coordinates */
    scale: number
    viewport: { width: number, height: number }
    ms: number
}

const finger = (d: Driver) => ({ type: 'pointer', id: 'manina-finger', parameters: { pointerType: d.isMobile === false ? 'mouse' : 'touch' } })

export class Screen {
    private viewport?: { width: number, height: number }
    private shape = ''

    constructor(private d: Driver, private fixedViewport?: { width: number, height: number }) {}

    /** The action coordinate space: points on iOS, pixels on Android, CSS pixels in a web context. */
    async size(sourceWidth: number, height: number): Promise<{ width: number, height: number }> {
        if (this.fixedViewport) return this.fixedViewport
        const web = this.d.isNativeContext === false || this.d.isMobile === false
        // The window only changes size with rotation, which also changes the screenshot's shape.
        const shape = `${web}:${sourceWidth}x${height}`
        if (this.viewport && this.shape === shape) return this.viewport
        let vp: { width: number, height: number } | undefined
        if (web) {
            vp = await this.d.execute('return { width: window.innerWidth, height: window.innerHeight }')
                .catch(() => undefined) as typeof vp
        }
        if (!vp?.width) vp = await this.d.getWindowRect?.().catch(() => undefined)
        if (!vp?.width) vp = await this.d.getWindowSize?.().catch(() => undefined)
        this.viewport = vp?.width ? { width: vp.width, height: vp.height } : { width: sourceWidth, height }
        this.shape = shape
        return this.viewport
    }

    async capture(): Promise<Capture> {
        const t0 = Date.now()
        const raw = await this.d.takeScreenshot()
        const ms = Date.now() - t0
        const shot = shrink(raw)
        const sourceHeight = Math.round(shot.height * shot.sourceWidth / shot.width)
        const viewport = await this.size(shot.sourceWidth, sourceHeight)
        return { shot, scale: viewport.width / shot.width, viewport, ms }
    }

    async tap(p: Point): Promise<void> {
        await this.d.performActions([{
            ...finger(this.d),
            actions: [
                { type: 'pointerMove', duration: 0, x: p.x, y: p.y },
                { type: 'pointerDown', button: 0 },
                { type: 'pause', duration: 80 },
                { type: 'pointerUp', button: 0 },
            ],
        }])
        await this.d.releaseActions?.().catch(() => {})
    }

    /** Press at `from`, move to `to` over `ms`. A drag holds still first so the app sees a long press. */
    async stroke(from: Point, to: Point, ms: number, hold = 0): Promise<void> {
        const actions: object[] = [
            { type: 'pointerMove', duration: 0, x: Math.round(from.x), y: Math.round(from.y) },
            { type: 'pointerDown', button: 0 },
        ]
        if (hold) actions.push({ type: 'pause', duration: hold })
        actions.push({ type: 'pointerMove', duration: ms, x: Math.round(to.x), y: Math.round(to.y) }, { type: 'pointerUp', button: 0 })
        await this.d.performActions([{ ...finger(this.d), actions }])
        await this.d.releaseActions?.().catch(() => {})
    }

    /** Type text, or press one W3C key ('' Enter and so on). */
    async keys(value: string): Promise<void> {
        const actions = [...value].flatMap((c) => [{ type: 'keyDown', value: c }, { type: 'keyUp', value: c }])
        await this.d.performActions([{ type: 'key', id: 'manina-keys', actions }])
        await this.d.releaseActions?.().catch(() => {})
    }
}
