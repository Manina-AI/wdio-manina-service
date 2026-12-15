# wdio-manina-service

English | [简体中文](README.zh-CN.md)

**[Try Manina-4B in browser → manina.ai/llm](https://manina.ai/llm?utm_source=github&utm_medium=readme&utm_content=wdio-manina-service)**

Find and tap iOS and Android elements in WebdriverIO + Appium tests by describing them in plain language:

```js
await driver.maninaTap('blue Login button')
await $('manina=Search field at the top').setValue('coffee')
```

No IDs, no XPath, no accessibility labels. The service takes a screenshot with `driver.takeScreenshot()`, asks the [Manina](https://manina.ai/llm?ref=gh-wdio-service) phone-use model where the element is, and taps it with W3C actions. It keeps working when a redesign renames IDs, on screens with no element tree (games, Flutter and Unity canvases, WebViews, maps, camera views), and with the same description on iOS and Android.

- **Runs in your test process.** Nothing is installed on the Appium server, so it works on cloud device farms where you cannot add Appium plugins, and on any local Appium.
- 100~300 ms per locate on the server; $0.30 per 1,000 calls, errors free.
- Works with any Appium driver that can take a screenshot and perform W3C actions (XCUITest, UiAutomator2, Espresso), WebdriverIO 8, 9 and 10.

**Try the model in your browser:** [Manina Playground](https://manina.ai/llm?ref=gh-wdio-service), no install needed.

## Quickstart: locate an element in 5 lines

Get an API key at [manina.ai/llm](https://manina.ai/llm?utm_source=github&utm_medium=readme&utm_content=wdio-manina-service), then send a screenshot and a plain-language target to `POST /v1/locate`:

```js
import { readFileSync } from 'node:fs'
const r = await fetch('https://llm.manina.ai/v1/locate', { method: 'POST',
  headers: { Authorization: 'Bearer hsk_live_...', 'Content-Type': 'application/json' },
  body: JSON.stringify({ image: readFileSync('screenshot.png', 'base64'), text: 'blue Login button' }) }).then((res) => res.json())
console.log(r.on_screen ? r.point : 'not on screen') // { x: 1203, y: 330 }
```

`point` is the tap point in the pixels of the screenshot you sent; don't tap when `on_screen` is `false`. $0.0003 per answered call, errors free, $0.10 signup credit. Full reference: [Locate API](https://manina.ai/docs/api-locate).

## Quick start

1. Install

   ```sh
   npm install --save-dev wdio-manina-service
   ```

2. Get an API key at [manina.ai/account/api-keys](https://manina.ai/account/api-keys) (API keys use prepaid credit) and set it

   ```sh
   export MANINA_API_KEY=hsk_live_...
   ```

3. Add the service to `wdio.conf.js`

   ```js
   export const config = {
       // ...
       services: [['manina', { apiKey: process.env.MANINA_API_KEY }]],
   }
   ```

4. Use it in your tests

   ```js
   await driver.maninaTap('Allow button in the permission dialog')
   await $('manina=Search field at the top').setValue('coffee')
   await $('manina=first result in the list').click()

   const hit = await driver.maninaLocate('cart icon')
   if (hit.onScreen) console.log(hit.x, hit.y, hit.rect)

   const r = await driver.maninaAct('Turn on Wi-Fi in Settings', { apps: { Settings: 'com.android.settings' } })
   console.log(r.done, r.reason, r.steps.length)
   ```

TypeScript: add `"wdio-manina-service"` to `compilerOptions.types` in `tsconfig.json` to get the typed `driver.maninaTap`, `maninaLocate` and `maninaAct`.

## API

| Call | Returns | Meaning |
| --- | --- | --- |
| `driver.maninaTap(description, { timeout?, minPresent? })` | `LocateResult` | Locate and tap the center. Throws `ElementNotFoundError` when it is not on screen. |
| `driver.maninaLocate(description, { timeout?, minPresent? })` | `LocateResult` | Locate without tapping. `timeout` (ms) keeps looking until it shows up. |
| `driver.maninaAct(goal, { plan?, apps?, maxSteps? })` | `ActResult` | Work toward a goal step by step until the model says it is done. |
| `$('manina=description')`, `$$('manina=...')`, `custom$('manina', description)` | element | A WebdriverIO element. `click`, `setValue`, `addValue`, `getLocation`, `getSize`, `isDisplayed`, `isExisting`, `getText` (returns the description) work on it. |

`LocateResult` is `{ onScreen, x, y, rect: { x, y, width, height }, presentProb, confidence, id, ms }`, with `x`, `y` and `rect` in the coordinates the driver taps in (see below). `id` is the call's id for [`POST /v1/report`](https://manina.ai/docs/api-report).

If the element is not on screen, `$('manina=...')` returns an element that does not exist (`isExisting()` is `false`, `$$` returns `[]`), and commands on it wait up to `waitforTimeout` for it to appear, as with any other selector.

### `maninaAct`

`maninaAct(goal)` calls [`POST /v1/act`](https://manina.ai/docs/api-act) in a loop: screenshot, next step, do it, repeat. On the first call the server drafts a numbered plan; pass `plan: ['Open Settings', 'Tap Wi-Fi']` to use your own. It returns `{ done, reason, answer, steps, plan, memo }`, where `reason` is one of:

| `reason` | Meaning |
| --- | --- |
| `done` | The model says the goal is complete. `answer` holds its answer for questions such as "what is the battery level". |
| `unsure` | A step was below the confidence bar from the API docs (`op_prob` < 0.75, or a pop-up step below 0.85), or could not run. It was handed back to you, not guessed. |
| `needs-app` | The model wanted to open an app that is not in `apps`. Map app names to ids: `apps: { Settings: 'com.android.settings' }` (iOS: bundle ids). |
| `stuck` | The screen did not change after 3 steps in a row, or 5 pop-up steps in a row. |
| `max-steps` | It took `maxSteps` steps (default 30) without finishing. |

Taps, typing, keys, swipes, drags, Back and Home are done with W3C actions and the `mobile:` commands every Appium driver has (`mobile: pressKey` on Android, `mobile: pressButton` on iOS). Don't give it goals that pay, send or delete without a person checking.

## Coordinates and pixel ratio

The screenshot is shrunk to a 540 px wide JPEG before upload (30 to 115 KB instead of 1 to 2 MB), and the answer is scaled back to the coordinates W3C actions take, read from the driver's window size:

- iOS: points. A 1170 px screenshot of a 390 pt wide iPhone is scaled by 390 / 540, so the 3x pixel ratio is handled.
- Android: pixels.
- A web context (Safari, Chrome or a WebView in a web context): CSS pixels from `window.innerWidth`.

The window size is read once per screen shape, so rotating the device is fine. If your setup reports an unusual window size, pass `viewport: { width, height }`.

## Settings

| Option | Environment | Default | Meaning |
| --- | --- | --- | --- |
| `apiKey` | `MANINA_API_KEY` | unset | API key. Calls fail with a clear message without one; tests that don't use Manina are not affected. |
| `minPresent` | `MANINA_MIN_PRESENT` | `0.5` | Threshold for "on screen". Raise it (0.6 to 0.7) where a wrong tap is costly. |
| `llm` | `MANINA_LLM` | `https://llm.manina.ai` | API base URL (`https://us.llm.manina.ai` or `https://sg.llm.manina.ai` pin a region). |
| `timeout` | | `0` | How long `maninaTap` waits for the element, in ms. |
| `interval` | | `500` | Pause between looks while waiting, in ms. |
| `apps` | | `{}` | App names `maninaAct` may open, mapped to app ids. |
| `maxSteps` | | `30` | Most steps one `maninaAct` takes before it returns `max-steps`. |
| `viewport` | | from the driver | Override the action coordinate space. |

API errors throw `ManinaApiError` with the HTTP status and a plain reason (401 bad key, 402 out of credit, 503 busy; 503 is retried 3 times and never billed).

## Standalone mode

Without the WDIO test runner, register the commands on a `remote()` session yourself:

```js
import { remote } from 'webdriverio'
import { registerManina } from 'wdio-manina-service'

const driver = await remote({ capabilities: { platformName: 'Android', 'appium:automationName': 'UiAutomator2' } })
registerManina(driver, { apiKey: process.env.MANINA_API_KEY })
await driver.maninaTap('Settings app icon')
```

CommonJS works too: `const { registerManina } = require('wdio-manina-service')`.

## Writing good descriptions

- Name what you see: `'blue Continue button'`, `'Settings gear icon top right'`.
- When two controls share a label, add a landmark: `'Home icon in the bottom navigation bar'`.
- Any language works: `'登录按钮'`.

## Checked on Android

Android 16 emulator (1080 x 2400), Appium 3 with UiAutomator2, WebdriverIO 10, the built package, 2026-12-15:

- `$('manina=Notifications')` in Settings landed on the same row as the native element (box corner 198, 1260 vs the native element's 210, 1265), and `click()` opened the Notifications page.
- `$('manina=Battery')`, a row below the fold, reported `isExisting() === false`.
- `maninaTap('Cancel button')` closed a keyboard tutorial sheet that covered the search field; `$('manina=Search settings text field at the top').setValue('wifi')` typed into it.
- `maninaAct('Open Settings and open the Display & touch page')` from the Home screen took 4 steps (open Settings, wait, tap Display & touch, done) and ended on that page.

Selector vs description, 16 targets on the same emulator ([test report](docs/test-report.md)): Manina tapped the right thing on 16; selectors were right on the 7 labelled native targets and could not reach the 9 web-page and canvas targets (Chrome exposes the page as a single node). On our Android 13 test phone (17 targets, [test report](docs/test-report.md#real-phone)): Manina was right on 16 and wrong on 1, a link that wraps onto two lines, where the text selector was wrong too; selectors were right on 9 (3 only by position) and could not reach the 7 canvas targets. Model time median 146 ms per locate; the round trip from our machine in Asia had a median of 1.5 s.

The unit tests run every command against a fake Appium server and a mocked API, on WebdriverIO 8, 9 and 10.

## How it works

1. `maninaTap` / `$('manina=...')` takes a screenshot through your session.
2. The screenshot and description go to Manina's locate API, which returns the element's box in screenshot pixels and whether it is on screen.
3. The service converts pixels to the driver's tap coordinates and taps with a W3C touch action.

WebdriverIO runs a custom locator strategy's function inside the page, which a native app does not have. The service registers the `manina` strategy and answers it from the locate API in your test process instead, so `custom$` and `$('manina=...')` work in native apps. Every other selector and command goes straight to your driver.

## FAQ

### How do I find an element in WebdriverIO without an ID, XPath or accessibility label?

Add this service and describe the element: `await driver.maninaTap('blue Login button')` or `$('manina=blue Login button')`. The service sends a screenshot to a vision model and taps the returned position, so it does not need the element tree.

### Does it work on cloud device farms?

Yes. Everything runs in your test process and only uses standard WebDriver commands (screenshot, window size, W3C actions), so it does not need anything on the Appium server. Your test process needs to reach `llm.manina.ai`.

### How is it different from the Appium plugin?

[appium-manina-plugin](https://github.com/Manina-AI/appium-manina-plugin) runs inside the Appium server and works from any client language. This service runs in your WebdriverIO process, so it needs no server access. Use whichever fits your setup.

### How is it different from image template matching?

Template matching needs a reference image and breaks when size, theme or language change. Here you write a sentence, the same one on iOS and Android, and the model also reports whether the element is on screen at all.

### What does it cost, and what leaves the machine?

$0.30 per 1,000 calls, failed calls are free, and API keys use prepaid credit. Each call uploads one screenshot, shrunk to 540 px wide. Where an ID or accessibility label exists and is stable, keep using it: it is faster and free.

## Links

- Model, Playground and pricing: [manina.ai/llm](https://manina.ai/llm?ref=gh-wdio-service)
- Locate API reference: [manina.ai/docs/api-locate](https://manina.ai/docs/api-locate)
- Act API reference: [manina.ai/docs/api-act](https://manina.ai/docs/api-act)
- Appium server plugin: [appium-manina-plugin](https://github.com/Manina-AI/appium-manina-plugin)
- Report a bad locate: pass the call's id to [`POST /v1/report`](https://manina.ai/docs/api-report)

MIT License.
