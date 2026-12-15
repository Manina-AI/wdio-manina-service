# Test report: selectors vs Manina

English | [简体中文](test-report.zh-CN.md)

Script: [`examples/benefit-check.mjs`](../examples/benefit-check.mjs). For every target it taps once with the best selector-only locator written from the page source (WebdriverIO `$()` with accessibility id or `-android uiautomator`, no Manina), resets the screen, then taps once by description with this service and live model calls. Both are judged by the next screen (which page or state opened), not by coordinates. Before each attempt the script waits until the screen stops changing, so neither method sees a screen that is still loading.

## Real phone

Date 2026-12-15. Our Android test phone: Redmi Note 11 5G, Android 13 (MIUI 14, Chinese UI), 1080 x 2400, portrait, on USB to a second computer on our LAN. Appium 3.9 with the UiAutomator2 driver 8.7, WebdriverIO 10, the built package, live calls to `llm.manina.ai`. The web targets are our own test pages in [`examples/pages`](../examples/pages) (a sign-up form with links inside a sentence, a toolbar of unlabelled icons, a canvas with fruits and a bar chart, and a small game drawn on a canvas), opened in the phone's stock browser through `adb reverse`. Each page reports every tap to the script, so a web tap is judged by what the page received. Settings taps are judged by the page that opened. Targets: [`examples/targets-redmi.mjs`](../examples/targets-redmi.mjs); raw results: [`redmi/results.json`](redmi/results.json). The account and the values at the right of Settings rows (network names and the like) are blacked out in the screenshots.

**17 targets. Manina was right on 16 and wrong on 1.** A selector was right on 9 (3 of them only by position), wrong on 1 and impossible on 7 (every canvas target).

| # | Target | Kind | Selector | Manina | Locate ms |
|---|---|---|---|---|---|
| 1 | Test page: "Terms of Service" link inside a sentence | web link in text | right (`android=new UiSelector().text("Terms of Service")`) | right: `Terms of Service link` | 5040 |
| 2 | Test page: "Privacy Policy" link inside a sentence | web link in text | **wrong** (`android=new UiSelector().text("Privacy Policy")`): the link wraps onto two lines and the node's centre is plain text | **wrong**: `Privacy Policy link` boxed "of Service and the Privacy" and tapped "and the" | 3412 |
| 3 | Test page: Continue button | web, labelled | right (`android=new UiSelector().text("Continue")`) | right: `blue Continue button` | 3419 |
| 4 | Test page: heart icon in the toolbar (no label) | web icon-only | right, by position only (`(//android.webkit.WebView//android.view.View[@clickable="true"])[2]`) | right: `heart icon in the top bar` | 2918 |
| 5 | Test page: share icon in the toolbar (no label) | web icon-only | right, by position only (`(//android.webkit.WebView//android.view.View[@clickable="true"])[3]`) | right: `share icon in the top bar` | 2938 |
| 6 | Test page: trash icon in the toolbar (no label) | web icon-only | right, by position only (`(//android.webkit.WebView//android.view.View[@clickable="true"])[4]`) | right: `trash can icon in the top bar` | 2987 |
| 7 | Canvas page: purple fruit | canvas | impossible: drawn on a canvas, no element | right: `purple fruit` | 3357 |
| 8 | Canvas page: green fruit | canvas | impossible: drawn on a canvas, no element | right: `green fruit` | 3578 |
| 9 | Canvas chart: tallest bar (Wed) | canvas chart | impossible: drawn on a canvas, no element | right: `the tallest bar in the Visits per day chart` | 2810 |
| 10 | Canvas game: pause icon in the HUD | canvas game icon | impossible: drawn on a canvas, no element | right: `pause button at the top right of the game` | 2910 |
| 11 | Canvas game: gear icon in the HUD | canvas game icon | impossible: drawn on a canvas, no element | right: `gear icon at the top right of the game` | 2907 |
| 12 | Canvas game: gold coin | canvas game | impossible: drawn on a canvas, no element | right: `gold coin` | 2991 |
| 13 | Canvas game: PLAY button | canvas game | impossible: drawn on a canvas, no element | right: `PLAY button` | 3295 |
| 14 | Settings: 壁纸与个性化 row | native, labelled | right (`android=new UiSelector().text("壁纸与个性化")`) | right: `壁纸与个性化` | 2734 |
| 15 | Settings: 锁屏 row | native, labelled | right (`android=new UiSelector().text("锁屏")`) | right: `锁屏` | 3557 |
| 16 | Settings: 通知与状态栏 row | native, labelled | right (`android=new UiSelector().text("通知与状态栏")`) | right: `通知与状态栏` | 2703 |
| 17 | Settings: 桌面 row | native, labelled | right (`android=new UiSelector().text("桌面")`) | right: `桌面` | 2903 |

Latency, client-measured over 17 calls from our test machine in Asia: one `maninaLocate` (screenshot, upload, answer) median 2987 ms, p90 3578 ms; of which the locate round trip median 1458 ms, p90 1791 ms; of which the model (`latency_ms`) median 146 ms, p90 161 ms. The rest of the round trip is the network between our machine and the API, and the screenshot time comes from the phone being attached to another computer. The first call set up the connection and took 2.6 s. Cost: 17 calls, $0.0051.

### Where it does not help

- **Labelled native screens.** On Settings all 4 selectors were right and so was Manina, but from our machine each Manina tap added about 3 s and a small cost. Keep selectors there.
- **This phone's browser exposes the page.** Unlike Chrome 159 on the emulator, the MIUI stock browser exposes links, buttons and icons as nodes, so text selectors reached the links and the button. The unlabelled icons could only be picked by position (the n-th clickable View), which taps the wrong icon as soon as the toolbar order changes, so we count them as "right, by position only".
- **A link that wraps onto two lines: both were wrong.** "Privacy Policy" starts at the end of one line and ends at the start of the next. The text selector tapped the centre of the node, which is plain text between the two lines; Manina boxed "of Service and the Privacy" and tapped "and the". Keep such links on one line, or tap a part of the link text that does not wrap.
- **Only the canvas targets (7) were out of reach for a selector**, and Manina was right on all 7.

## Every case (real phone)

### 1. Test page: "Terms of Service" link inside a sentence

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/terms-link-before.jpg" width="240"> | <img src="redmi/terms-link-after.jpg" width="240"> |

### 2. Test page: "Privacy Policy" link inside a sentence

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/privacy-link-before.jpg" width="240"> | <img src="redmi/privacy-link-after.jpg" width="240"> |

### 3. Test page: Continue button

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/continue-button-before.jpg" width="240"> | <img src="redmi/continue-button-after.jpg" width="240"> |

### 4. Test page: heart icon in the toolbar (no label)

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/icon-heart-before.jpg" width="240"> | <img src="redmi/icon-heart-after.jpg" width="240"> |

### 5. Test page: share icon in the toolbar (no label)

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/icon-share-before.jpg" width="240"> | <img src="redmi/icon-share-after.jpg" width="240"> |

### 6. Test page: trash icon in the toolbar (no label)

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/icon-trash-before.jpg" width="240"> | <img src="redmi/icon-trash-after.jpg" width="240"> |

### 7. Canvas page: purple fruit

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/canvas-purple-before.jpg" width="240"> | <img src="redmi/canvas-purple-after.jpg" width="240"> |

### 8. Canvas page: green fruit

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/canvas-green-before.jpg" width="240"> | <img src="redmi/canvas-green-after.jpg" width="240"> |

### 9. Canvas chart: tallest bar (Wed)

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/canvas-bar-before.jpg" width="240"> | <img src="redmi/canvas-bar-after.jpg" width="240"> |

### 10. Canvas game: pause icon in the HUD

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/game-pause-before.jpg" width="240"> | <img src="redmi/game-pause-after.jpg" width="240"> |

### 11. Canvas game: gear icon in the HUD

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/game-settings-before.jpg" width="240"> | <img src="redmi/game-settings-after.jpg" width="240"> |

### 12. Canvas game: gold coin

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/game-coin-before.jpg" width="240"> | <img src="redmi/game-coin-after.jpg" width="240"> |

### 13. Canvas game: PLAY button

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/game-play-before.jpg" width="240"> | <img src="redmi/game-play-after.jpg" width="240"> |

### 14. Settings: 壁纸与个性化 row

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/settings-wallpaper-before.jpg" width="240"> | <img src="redmi/settings-wallpaper-after.jpg" width="240"> |

### 15. Settings: 锁屏 row

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/settings-lock-screen-before.jpg" width="240"> | <img src="redmi/settings-lock-screen-after.jpg" width="240"> |

### 16. Settings: 通知与状态栏 row

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/settings-notifications-before.jpg" width="240"> | <img src="redmi/settings-notifications-after.jpg" width="240"> |

### 17. Settings: 桌面 row

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="redmi/settings-home-screen-before.jpg" width="240"> | <img src="redmi/settings-home-screen-after.jpg" width="240"> |


## Android emulator (not a real phone)

Date 2026-12-15. Android 16 emulator (Google APIs image, 1080 x 2400), Chrome 159, Appium 3 with the UiAutomator2 driver, WebdriverIO 10, the built package, live calls to `llm.manina.ai`. The web targets are our own test pages in [`examples/pages`](../examples/pages) (a sign-up form with links inside a sentence, a toolbar of unlabelled icons, a canvas with shapes and a bar chart), served to the emulator through `adb reverse`. Targets: [`examples/targets-emulator.mjs`](../examples/targets-emulator.mjs).

**16 targets. Manina tapped the right thing on 16 of 16.** A selector was right on 7 (every native, labelled target) and impossible on 9 (every web and canvas target). No wrong taps on either side in this run.

| # | Target | Kind | Selector | Manina | Locate ms |
|---|---|---|---|---|---|
| 1 | Test page: "Terms of Service" link inside a sentence | web link in text | impossible: Chrome exposes no node for the page | right: `Terms of Service link` | 1763 |
| 2 | Test page: "Privacy Policy" link inside a sentence | web link in text | impossible: Chrome exposes no node for the page | right: `Privacy Policy link` | 1739 |
| 3 | Test page: Continue button | web, labelled | impossible: Chrome exposes no node for the page | right: `blue Continue button` | 1627 |
| 4 | Test page: heart icon in the toolbar (no label) | web icon-only | impossible: Chrome exposes no node for the page | right: `heart icon in the top bar` | 1735 |
| 5 | Test page: share icon in the toolbar (no label) | web icon-only | impossible: Chrome exposes no node for the page | right: `share icon in the top bar` | 1360 |
| 6 | Test page: trash icon in the toolbar (no label) | web icon-only | impossible: Chrome exposes no node for the page | right: `trash can icon in the top bar` | 1535 |
| 7 | Canvas page: purple fruit | canvas | impossible: Chrome exposes no node for the page | right: `purple fruit` | 1627 |
| 8 | Canvas page: green fruit | canvas | impossible: Chrome exposes no node for the page | right: `green fruit` | 1562 |
| 9 | Canvas chart: Wed bar | canvas chart | impossible: Chrome exposes no node for the page | right: `the tallest bar in the Visits per day chart` | 2299 |
| 10 | Settings: Notifications row | native, labelled | right (`android=new UiSelector().text("Notifications")`) | right: `Notifications` | 2359 |
| 11 | Settings: Display & touch row | native, labelled | right (`android=new UiSelector().text("Display & touch")`) | right: `Display & touch` | 2051 |
| 12 | Settings: search bar | native, labelled | right (`android=new UiSelector().text("Search Settings")`) | right: `Search Settings bar at the top` | 2461 |
| 13 | Clock: Timers tab | native, labelled | right (`~Timers`) | right: `Timers tab at the bottom` | 2175 |
| 14 | Clock: Stopwatch tab | native, labelled | right (`~Stopwatch`) | right: `Stopwatch tab at the bottom` | 1763 |
| 15 | Clock: round + button (icon only, labelled "Add city") | native icon, labelled | right (`~Add city`) | right: `round plus button` | 1547 |
| 16 | Clock: three-dot menu (icon only, labelled "More options") | native icon, labelled | right (`~More options`) | right: `three dots menu at the top right` | 1712 |

Latency, client-measured over 16 calls from our test machine in Asia: one `maninaLocate` (screenshot, upload, answer) median 1739 ms, p90 2359 ms; of which the locate round trip median 1540 ms, p90 2120 ms; of which the model (`latency_ms`) median 143 ms, p90 149 ms. The rest is the network between our machine and the API. Cost: 16 calls, $0.0048.

### Where it does not help

- **Labelled native screens.** On Settings and Clock all 7 targets had a working selector, including icon-only buttons that carry a content description ("Add city", "More options"). Manina was also right on them, but it adds about 1.7 s per tap from our machine and a small cost. Keep selectors there.
- **Web content has a better selector than the native tree.** Chrome 159 shows the whole page to UiAutomator2 as one "Web View" node, so a native selector reaches nothing on it. Switching WebdriverIO to the Chrome web context and using CSS would reach the links, the button and the icon `div`s (by DOM position for the icons), at the cost of a chromedriver matching the Chrome version. It would still not reach shapes drawn on a canvas.
- **Wrapped links.** Earlier the same day, before Google Play updated Chrome on the emulator from 133 to 159, Chrome 133 exposed the links as nodes: the `~Terms of Service` selector tapped the wrong link (the link wraps over two lines, the center of its box lands on "Privacy Policy" on the second line), while `~Privacy Policy` and the Continue button were right; Manina was right on all three. We did not keep screenshots of that run.

### Notes on the setup

- A locate taken a few hundred ms after launching Settings reported "not on screen", which was true for the half-drawn screen it saw. Wait for the screen to settle, or pass `{ timeout }` to `maninaTap` / `maninaLocate`.
- On this emulator image, focusing a text field can show the keyboard's stylus tutorial sheet. The script presses Back once before judging the city search page.

## Every case (emulator)

### 1. Test page: "Terms of Service" link inside a sentence

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/terms-link-before.jpg" width="240"> | <img src="emulator/terms-link-after.jpg" width="240"> |

### 2. Test page: "Privacy Policy" link inside a sentence

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/privacy-link-before.jpg" width="240"> | <img src="emulator/privacy-link-after.jpg" width="240"> |

### 3. Test page: Continue button

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/continue-button-before.jpg" width="240"> | <img src="emulator/continue-button-after.jpg" width="240"> |

### 4. Test page: heart icon in the toolbar (no label)

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/icon-heart-before.jpg" width="240"> | <img src="emulator/icon-heart-after.jpg" width="240"> |

### 5. Test page: share icon in the toolbar (no label)

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/icon-share-before.jpg" width="240"> | <img src="emulator/icon-share-after.jpg" width="240"> |

### 6. Test page: trash icon in the toolbar (no label)

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/icon-trash-before.jpg" width="240"> | <img src="emulator/icon-trash-after.jpg" width="240"> |

### 7. Canvas page: purple fruit

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/canvas-purple-before.jpg" width="240"> | <img src="emulator/canvas-purple-after.jpg" width="240"> |

### 8. Canvas page: green fruit

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/canvas-green-before.jpg" width="240"> | <img src="emulator/canvas-green-after.jpg" width="240"> |

### 9. Canvas chart: Wed bar

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/canvas-bar-before.jpg" width="240"> | <img src="emulator/canvas-bar-after.jpg" width="240"> |

### 10. Settings: Notifications row

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/settings-notifications-before.jpg" width="240"> | <img src="emulator/settings-notifications-after.jpg" width="240"> |

### 11. Settings: Display & touch row

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/settings-display-before.jpg" width="240"> | <img src="emulator/settings-display-after.jpg" width="240"> |

### 12. Settings: search bar

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/settings-search-before.jpg" width="240"> | <img src="emulator/settings-search-after.jpg" width="240"> |

### 13. Clock: Timers tab

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/clock-timer-before.jpg" width="240"> | <img src="emulator/clock-timer-after.jpg" width="240"> |

### 14. Clock: Stopwatch tab

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/clock-stopwatch-before.jpg" width="240"> | <img src="emulator/clock-stopwatch-after.jpg" width="240"> |

### 15. Clock: round + button (icon only, labelled "Add city")

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/clock-add-city-before.jpg" width="240"> | <img src="emulator/clock-add-city-after.jpg" width="240"> |

### 16. Clock: three-dot menu (icon only, labelled "More options")

| Before (red box = Manina's answer) | After |
|---|---|
| <img src="emulator/clock-more-before.jpg" width="240"> | <img src="emulator/clock-more-after.jpg" width="240"> |

## Reproduce

```sh
npm install && npm run build
export MANINA_API_KEY=...   # manina.ai/account/api-keys
appium --port 4723 &        # with the UiAutomator2 driver
node examples/benefit-check.mjs examples/targets-emulator.mjs docs/emulator
node examples/benefit-check.mjs examples/targets-redmi.mjs docs/redmi   # ANDROID_SERIAL picks the phone
```
