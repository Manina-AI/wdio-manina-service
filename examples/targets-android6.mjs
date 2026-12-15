// Targets for our Android 6 test phone (MIUI 9, 1080 x 1920, Chrome 68): the test pages in Chrome, Settings, and
// the open-source 2048 game. Same shape as targets-emulator.mjs.

export const capabilities = {
    'appium:skipServerInstallation': true, // installed once by hand: this phone asks on screen for every USB install
    'appium:skipDeviceInitialization': true,
}

const has = (re) => async ({ source, sleep }) => {
    for (let i = 0; i < 6; i++) { if (re.test(await source())) return true; await sleep(500) }
    return false
}
// Chrome's URL bar, read as one element (a full page-source dump of a canvas page is very slow on this Chrome).
const urlBar = async ({ driver }) => {
    const el = await driver.$('id=com.android.chrome:id/url_bar')
    return (await el.isExisting()) ? el.getText() : ''
}
// The test pages write the result into the URL hash.
const url = (hash) => async (ctx) => {
    for (let i = 0; i < 6; i++) { if ((await urlBar(ctx)).includes('#' + hash)) return true; await ctx.sleep(500) }
    return false
}
const web = (file) => async (ctx) => {
    const r = String(Date.now())
    await ctx.driver.execute('mobile: deepLink', { url: `${ctx.page(file)}?r=${r}`, package: 'com.android.chrome', waitForLaunch: false })
    for (let i = 0; i < 20 && !(await urlBar(ctx)).includes(r); i++) await ctx.sleep(500)
    await ctx.sleep(1000)
}
const settings = async ({ driver, sleep }) => {
    await driver.terminateApp('com.android.settings')
    await driver.activateApp('com.android.settings')
    await sleep(2000)
}
const game = async ({ driver, sleep }) => {
    await driver.terminateApp('org.secuso.privacyfriendly2048')
    await driver.activateApp('org.secuso.privacyfriendly2048')
    await sleep(2000)
    // Back to the 5x5 board size, which the next-arrow target changes.
    for (let i = 0; i < 6; i++) {
        const size = await driver.$('android=new UiSelector().textMatches("\\\\d+x\\\\d+")')
        if (!(await size.isExisting()) || (await size.getText()) === '5x5') break
        await driver.$('id=org.secuso.privacyfriendly2048:id/btn_prev').click()
        await sleep(400)
    }
}
const back = async ({ driver, sleep }) => { await driver.back(); await sleep(500) }
const canvasWhy = 'drawn on a canvas: no element exists for it'
const title = (t) => has(new RegExp(`text="${t}"[^>]*action_bar_title`))

export const targets = [
    { id: 'terms-link', name: 'Test page: "Terms of Service" link inside a sentence', kind: 'web link in text', open: web('links.html'),
        selector: 'android=new UiSelector().text("Terms of Service")', description: 'Terms of Service link', check: url('terms') },
    { id: 'privacy-link', name: 'Test page: "Privacy Policy" link inside a sentence (wraps over two lines)', kind: 'web link in text', open: web('links.html'),
        selector: 'android=new UiSelector().text("Privacy Policy")', description: 'Privacy Policy link', check: url('privacy') },
    { id: 'continue-button', name: 'Test page: Continue button', kind: 'web, labelled', open: web('links.html'),
        selector: 'android=new UiSelector().text("Continue")', description: 'blue Continue button', check: url('continued') },
    ...[['heart', 2], ['share', 3], ['trash', 4]].map(([icon, n]) => ({
        id: `icon-${icon}`, name: `Test page: ${icon} icon in the toolbar (no label)`, kind: 'web icon-only', open: web('icons.html'),
        selector: `(//android.webkit.WebView//android.view.View[@clickable="true"])[${n}]`, positional: true,
        description: { heart: 'heart icon in the top bar', share: 'share icon in the top bar', trash: 'trash can icon in the top bar' }[icon],
        check: url(`pressed-${icon}`),
    })),
    { id: 'canvas-purple', name: 'Canvas page: purple fruit', kind: 'canvas', open: web('canvas.html'), selector: null, why: canvasWhy,
        description: 'purple fruit', check: url('fruit-purple') },
    { id: 'canvas-green', name: 'Canvas page: green fruit', kind: 'canvas', open: web('canvas.html'), selector: null, why: canvasWhy,
        description: 'green fruit', check: url('fruit-green') },
    { id: 'canvas-bar', name: 'Canvas chart: Wed bar', kind: 'canvas chart', open: web('canvas.html'), selector: null, why: canvasWhy,
        description: 'the tallest bar in the Visits per day chart', check: url('bar-Wed-90') },
    { id: 'settings-wlan', name: 'Settings: WLAN row', kind: 'native, labelled', open: settings,
        selector: 'android=new UiSelector().text("WLAN")', description: 'WLAN', check: title('WLAN') },
    { id: 'settings-bluetooth', name: 'Settings: Bluetooth row', kind: 'native, labelled', open: settings,
        selector: 'android=new UiSelector().text("Bluetooth")', description: 'Bluetooth', check: title('Bluetooth') },
    { id: 'settings-display', name: 'Settings: Display row', kind: 'native, labelled', open: settings,
        selector: 'android=new UiSelector().text("Display")', description: 'Display', check: title('Display') },
    { id: 'settings-my-device', name: 'Settings: My device row', kind: 'native, labelled', open: settings,
        selector: 'android=new UiSelector().text("My device")', description: 'My device', check: has(/MIUI version|Android version/) },
    { id: 'game-new', name: '2048: Start New Game button', kind: 'native, labelled', open: game,
        selector: 'id=org.secuso.privacyfriendly2048:id/button_newGame', description: 'Start New Game button',
        check: async (ctx) => !(await has(/button_newGame/)(ctx)), close: back },
    { id: 'game-next-size', name: '2048: right arrow next to the board size (no label, has an id)', kind: 'native icon, id only', open: game,
        selector: 'id=org.secuso.privacyfriendly2048:id/btn_next', description: 'right arrow next to the board preview', check: has(/text="6x6"/) },
    { id: 'game-menu', name: '2048: navigation drawer button', kind: 'native icon, labelled', open: game,
        selector: '~Open navigation drawer', description: 'menu button at the top left', check: has(/Close navigation drawer|text="(Settings|Help|About|Statistics)"/), close: back },
]
