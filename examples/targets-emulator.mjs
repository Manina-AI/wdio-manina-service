// Targets for an Android 16 emulator (Google APIs image, 1080 x 2400): Chrome with the test pages, Settings, Clock.
// Each target: open() brings the screen to its start, selector is the best selector-only locator written from
// the page source (null when there is no node for it), description is what maninaTap gets, check() judges the
// next screen.

// Poll for up to 3 s: Chrome exposes a page's accessibility tree a moment after it draws.
const has = (re) => async ({ source, sleep }) => {
    for (let i = 0; i < 6; i++) { if (re.test(await source())) return true; await sleep(500) }
    return false
}
// Open a test page (a fresh load each time) and wait until Chrome shows its URL.
const web = (file, ready) => async (ctx) => {
    await ctx.driver.execute('mobile: deepLink', { url: `${ctx.page(file)}?r=${Date.now()}`, package: 'com.android.chrome' })
    await ctx.sleep(1500)
    for (let i = 0; i < 16 && !ready.test(await ctx.source()); i++) await ctx.sleep(500)
}
const links = web('links.html', /links\.html\?r=/)
const icons = web('icons.html', /icons\.html\?r=/)
const canvas = web('canvas.html', /canvas\.html\?r=/)
// The test pages write the result into the URL hash, which Chrome's URL bar shows in the page source even when
// Chrome exposes no nodes for the page itself.
const url = (hash) => has(new RegExp(`#${hash}"`))
const settings = async ({ driver, sleep }) => {
    await driver.terminateApp('com.google.android.settings.intelligence').catch(() => {})
    await driver.terminateApp('com.android.settings')
    await driver.activateApp('com.android.settings')
    await sleep(2000)
}
const clock = async ({ driver, sleep }) => {
    await driver.terminateApp('com.google.android.deskclock')
    await driver.activateApp('com.google.android.deskclock')
    await sleep(1500)
    const tab = await driver.$('id=com.google.android.deskclock:id/tab_menu_clock')
    if (!(await tab.isExisting())) { await driver.back(); await sleep(500) } // a menu left open
    await tab.click()
    await sleep(800)
}
// The city search opens the keyboard, which on this image may show a stylus tutorial sheet over the page.
const cityPage = async ({ driver, source, sleep }) => {
    await driver.back() // closes the sheet or the keyboard
    await sleep(800)
    return /Search for a city/.test(await source())
}
const back = async ({ driver, sleep }) => { await driver.back(); await sleep(500) }
const noNode = 'no node: the page exposes no element for it'

export const targets = [
    { id: 'terms-link', name: 'Test page: "Terms of Service" link inside a sentence', kind: 'web link in text', open: links,
        selector: '~Terms of Service', description: 'Terms of Service link', check: url('terms') },
    { id: 'privacy-link', name: 'Test page: "Privacy Policy" link inside a sentence', kind: 'web link in text', open: links,
        selector: '~Privacy Policy', description: 'Privacy Policy link', check: url('privacy') },
    { id: 'continue-button', name: 'Test page: Continue button', kind: 'web, labelled', open: links,
        selector: 'android=new UiSelector().text("Continue")', description: 'blue Continue button', check: url('continued') },
    ...['heart', 'share', 'trash'].map((icon) => ({
        id: `icon-${icon}`, name: `Test page: ${icon} icon in the toolbar (no label)`, kind: 'web icon-only', open: icons,
        selector: null, why: noNode, description: { heart: 'heart icon in the top bar', share: 'share icon in the top bar', trash: 'trash can icon in the top bar' }[icon],
        check: url(`pressed-${icon}`),
    })),
    { id: 'canvas-purple', name: 'Canvas page: purple fruit', kind: 'canvas', open: canvas, selector: null, why: noNode,
        description: 'purple fruit', check: url('fruit-purple') },
    { id: 'canvas-green', name: 'Canvas page: green fruit', kind: 'canvas', open: canvas, selector: null, why: noNode,
        description: 'green fruit', check: url('fruit-green') },
    { id: 'canvas-bar', name: 'Canvas chart: Wed bar', kind: 'canvas chart', open: canvas, selector: null, why: noNode,
        description: 'the tallest bar in the Visits per day chart', check: url('bar-Wed-90') },
    { id: 'settings-notifications', name: 'Settings: Notifications row', kind: 'native, labelled', open: settings,
        selector: 'android=new UiSelector().text("Notifications")', description: 'Notifications', check: has(/Notification history|App notifications/) },
    { id: 'settings-display', name: 'Settings: Display & touch row', kind: 'native, labelled', open: settings,
        selector: 'android=new UiSelector().text("Display & touch")', description: 'Display & touch', check: has(/Dark theme/) },
    { id: 'settings-search', name: 'Settings: search bar', kind: 'native, labelled', open: settings,
        selector: 'android=new UiSelector().text("Search Settings")', description: 'Search Settings bar at the top', check: has(/com\.google\.android\.settings\.intelligence/), close: back },
    { id: 'clock-timer', name: 'Clock: Timers tab', kind: 'native, labelled', open: clock,
        selector: '~Timers', description: 'Timers tab at the bottom', check: has(/text="Timers"[^>]*navigation_bar_item_large_label_view/) },
    { id: 'clock-stopwatch', name: 'Clock: Stopwatch tab', kind: 'native, labelled', open: clock,
        selector: '~Stopwatch', description: 'Stopwatch tab at the bottom', check: has(/text="Stopwatch"[^>]*navigation_bar_item_large_label_view/) },
    { id: 'clock-add-city', name: 'Clock: round + button (icon only, labelled "Add city")', kind: 'native icon, labelled', open: clock,
        selector: '~Add city', description: 'round plus button', check: cityPage, close: back },
    { id: 'clock-more', name: 'Clock: three-dot menu (icon only, labelled "More options")', kind: 'native icon, labelled', open: clock,
        selector: '~More options', description: 'three dots menu at the top right', check: has(/text="Settings"/), close: back },
]
