// Targets for our Android 13 test phone (MIUI 14, Chinese UI, 1080 x 2400): the stock browser with our test pages,
// a canvas game page, and Settings. Web and game taps are judged by what the page reports to /hit.
export const capabilities = {
    'appium:skipServerInstallation': true, // the matching UiAutomator2 server is already on the phone
    'appium:skipDeviceInitialization': true,
}

// Keep the phone in portrait for the run (the browser follows the sensor), then give auto-rotate back.
export const setup = ({ adb }) => { adb('shell', 'settings put system accelerometer_rotation 0'); adb('shell', 'settings put system user_rotation 0') }
export const teardown = ({ adb }) => { adb('shell', 'settings put system accelerometer_rotation 1') }

// Black out account numbers and the values shown at the right of Settings rows (network names and the like).
export const redact = (xml) => [...xml.matchAll(/<[^>]*?(?:text="\d{6,}"|resource-id="[^"]*text_right")[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)]
    .map((m) => m.slice(1, 5).map(Number))

const hit = (h) => async ({ hits, sleep }) => {
    for (let i = 0; i < 8; i++) { if (hits.includes(h)) return true; await sleep(250) }
    return false
}
const web = (file) => async ({ driver, page, sleep }) => {
    await driver.execute('mobile: deepLink', { url: `${page(file)}?r=${Date.now()}`, package: 'com.android.browser', waitForLaunch: false })
    await sleep(3000)
}
const settings = async ({ driver, sleep }) => {
    await driver.terminateApp('com.android.settings')
    await driver.activateApp('com.android.settings')
    await sleep(1500)
}
// Settings opened the row's page: its title shows and the main list's search bar is gone.
const opened = (title) => async ({ source, sleep }) => {
    for (let i = 0; i < 6; i++) { const x = await source(); if (x.includes(`text="${title}"`) && !x.includes('搜索系统设置项')) return true; await sleep(400) }
    return false
}
const canvasWhy = 'drawn on a canvas: no element exists for it'

export const targets = [
    { id: 'terms-link', name: 'Test page: "Terms of Service" link inside a sentence', kind: 'web link in text', open: web('links.html'),
        selector: 'android=new UiSelector().text("Terms of Service")', description: 'Terms of Service link', check: hit('terms') },
    { id: 'privacy-link', name: 'Test page: "Privacy Policy" link inside a sentence', kind: 'web link in text', open: web('links.html'),
        selector: 'android=new UiSelector().text("Privacy Policy")', description: 'Privacy Policy link', check: hit('privacy') },
    { id: 'continue-button', name: 'Test page: Continue button', kind: 'web, labelled', open: web('links.html'),
        selector: 'android=new UiSelector().text("Continue")', description: 'blue Continue button', check: hit('continued') },
    ...[['heart', 2], ['share', 3], ['trash', 4]].map(([icon, n]) => ({
        id: `icon-${icon}`, name: `Test page: ${icon} icon in the toolbar (no label)`, kind: 'web icon-only', open: web('icons.html'),
        selector: `(//android.webkit.WebView//android.view.View[@clickable="true"])[${n}]`, positional: true,
        description: { heart: 'heart icon in the top bar', share: 'share icon in the top bar', trash: 'trash can icon in the top bar' }[icon],
        check: hit(`pressed-${icon}`),
    })),
    { id: 'canvas-purple', name: 'Canvas page: purple fruit', kind: 'canvas', open: web('canvas.html'), selector: null, why: canvasWhy,
        description: 'purple fruit', check: hit('fruit-purple') },
    { id: 'canvas-green', name: 'Canvas page: green fruit', kind: 'canvas', open: web('canvas.html'), selector: null, why: canvasWhy,
        description: 'green fruit', check: hit('fruit-green') },
    { id: 'canvas-bar', name: 'Canvas chart: tallest bar (Wed)', kind: 'canvas chart', open: web('canvas.html'), selector: null, why: canvasWhy,
        description: 'the tallest bar in the Visits per day chart', check: hit('bar-Wed-90') },
    { id: 'game-pause', name: 'Canvas game: pause icon in the HUD', kind: 'canvas game icon', open: web('game.html'), selector: null, why: canvasWhy,
        description: 'pause button at the top right of the game', check: hit('game-pause') },
    { id: 'game-settings', name: 'Canvas game: gear icon in the HUD', kind: 'canvas game icon', open: web('game.html'), selector: null, why: canvasWhy,
        description: 'gear icon at the top right of the game', check: hit('game-settings') },
    { id: 'game-coin', name: 'Canvas game: gold coin', kind: 'canvas game', open: web('game.html'), selector: null, why: canvasWhy,
        description: 'gold coin', check: hit('game-coin') },
    { id: 'game-play', name: 'Canvas game: PLAY button', kind: 'canvas game', open: web('game.html'), selector: null, why: canvasWhy,
        description: 'PLAY button', check: hit('game-play') },
    ...[['wallpaper', '壁纸与个性化'], ['lock-screen', '锁屏'], ['notifications', '通知与状态栏'], ['home-screen', '桌面']].map(([id, text]) => ({
        id: `settings-${id}`, name: `Settings: ${text} row`, kind: 'native, labelled', open: settings,
        selector: `android=new UiSelector().text("${text}")`, description: text, check: opened(text),
    })),
]
