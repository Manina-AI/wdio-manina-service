// Wires Manina into a WebdriverIO session: three browser commands (maninaTap, maninaLocate, maninaAct) and
// the `manina` selector strategy, for $('manina=blue Login button') and custom$('manina', ...).
//
// WebdriverIO runs a custom strategy's function inside the page with `execute`, which a native app does not
// have. So the service intercepts `execute` for its own strategy function and answers from the locate API
// instead; the found element gets an id of the form "manina-<uuid>", and the element commands below
// (click, setValue, getLocation, ...) answer for those ids without asking the driver.
import { randomUUID } from 'node:crypto'
import { Manina, type LocateResult, type ManinaOptions } from './manina.js'

export const STRATEGY = 'manina'
const ELEMENT_KEY = 'element-6066-11e4-a52e-4f735466cecf'
const PREFIX = 'manina-'

type Fn = (...args: any[]) => any
type Browser = WebdriverIO.Browser & Record<string, any>

/** Placeholder run by custom$: the service intercepts it, so it never runs in a page. */
function maninaStrategy(description: string) {
    return description
}

/** Add Manina's commands and the `manina` strategy to a browser. Called by the service's `before` hook;
 * call it yourself in WebdriverIO standalone mode: `registerManina(browser, { apiKey })`. */
export function registerManina(browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser, options: ManinaOptions = {}): void {
    const multi = browser as WebdriverIO.MultiRemoteBrowser & { isMultiremote?: boolean, isMultiRemote?: boolean }
    if (multi.isMultiRemote || multi.isMultiremote) { // v10 spelling, then v8/v9
        for (const name of multi.instances) registerManina(multi.getInstance(name)!, options)
        return
    }
    const b = browser as Browser
    if (b.__manina) return
    const m = new Manina(b as never, options)
    const found = new Map<string, LocateResult>()
    Object.defineProperty(b, '__manina', { value: m, enumerable: false })

    b.addCommand('maninaLocate', (description: string, opts?: object) => m.locate(description, opts))
    b.addCommand('maninaTap', (description: string, opts?: object) => m.tap(description, opts))
    b.addCommand('maninaAct', (goal: string, opts?: object) => m.act(goal, opts))

    try { b.addLocatorStrategy(STRATEGY, maninaStrategy as never) } catch { /* already added */ }

    b.overwriteCommand('execute', async function (this: unknown, orig: Fn, script: unknown, ...args: unknown[]) {
        if (script !== maninaStrategy) return orig(script, ...args)
        const hit = await m.locate(String(args[0]))
        if (!hit.onScreen) return null
        const id = PREFIX + randomUUID()
        found.set(id, hit)
        return { [ELEMENT_KEY]: id }
    } as never)

    const manina = (selector: unknown) => typeof selector === 'string' && selector.startsWith(STRATEGY + '=')
        ? selector.slice(STRATEGY.length + 1) : undefined
    b.overwriteCommand('$', function (this: Browser, orig: Fn, selector: unknown, ...rest: unknown[]) {
        const d = manina(selector)
        return d === undefined ? orig(selector, ...rest) : this.custom$(STRATEGY, d)
    } as never)
    b.overwriteCommand('$$', function (this: Browser, orig: Fn, selector: unknown, ...rest: unknown[]) {
        const d = manina(selector)
        return d === undefined ? orig(selector, ...rest) : this.custom$$(STRATEGY, d)
    } as never)

    // Element commands on manina elements; any other element goes straight to the driver.
    const own = (el: { elementId?: string }) => el.elementId?.startsWith(PREFIX) ? found.get(el.elementId) : undefined
    const elementCommand = (name: string, fn: (hit: LocateResult, ...args: any[]) => unknown) =>
        b.overwriteCommand(name as never, async function (this: { elementId?: string }, orig: Fn, ...args: unknown[]) {
            const hit = own(this)
            return hit ? fn(hit, ...args) : orig(...args)
        } as never, { attachToElement: true } as never)

    const type = async (hit: LocateResult, value: unknown) => {
        await m.screen.tap(hit)
        await m.screen.keys(Array.isArray(value) ? value.join('') : String(value))
    }
    elementCommand('click', (hit) => m.screen.tap(hit))
    elementCommand('setValue', type)
    elementCommand('addValue', type)
    elementCommand('getLocation', (hit, prop?: 'x' | 'y') => prop ? hit.rect[prop] : { x: hit.rect.x, y: hit.rect.y })
    elementCommand('getSize', (hit, prop?: 'width' | 'height') => prop ? hit.rect[prop] : { width: hit.rect.width, height: hit.rect.height })
    elementCommand('getText', (hit) => hit.description)
    elementCommand('isDisplayed', () => true)
    elementCommand('isExisting', () => true)
    elementCommand('isClickable', () => true)
    elementCommand('isEnabled', () => true)
}

/** WebdriverIO service: services: [['manina', { apiKey }]]. */
export default class ManinaService {
    constructor(private options: ManinaOptions = {}) {}

    before(_capabilities: unknown, _specs: string[], browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser): void {
        registerManina(browser, this.options)
    }
}
