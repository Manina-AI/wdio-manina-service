// wdio-manina-service: find and tap elements in WebdriverIO + Appium tests by describing them in plain language.
//   services: [['manina', { apiKey: process.env.MANINA_API_KEY }]]
//   await driver.maninaTap('blue Login button')
//   await $('manina=Search field at the top').setValue('coffee')
import ManinaService from './service.js'
import type { ActOptions, ActResult, LocateOptions, LocateResult, ManinaOptions } from './manina.js'

export { registerManina, STRATEGY } from './service.js'
export { Manina, ElementNotFoundError } from './manina.js'
export { ManinaClient, ManinaApiError, SignedOutError } from './api.js'
export type { ActOptions, ActResult, ActReason, ActStep, LocateOptions, LocateResult, ManinaOptions, Rect } from './manina.js'
export type { LocateResponse, ActResponse } from './api.js'
export { ManinaService }
export default ManinaService

declare global {
    namespace WebdriverIO {
        interface Browser {
            /** Locate an element by description and tap its center. Throws ElementNotFoundError when it is not on screen. */
            maninaTap(description: string, options?: LocateOptions): Promise<LocateResult>
            /** Locate an element by description: { onScreen, x, y, rect, ... } in the driver's tap coordinates. */
            maninaLocate(description: string, options?: LocateOptions): Promise<LocateResult>
            /** Work toward a goal step by step (POST /v1/act) until the model says it is done. */
            maninaAct(goal: string, options?: ActOptions): Promise<ActResult>
        }
        interface ServiceOption extends ManinaOptions {}
    }
}
