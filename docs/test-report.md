# Test report: selectors vs Manina

English | [简体中文](test-report.zh-CN.md)

Script: [`examples/benefit-check.mjs`](../examples/benefit-check.mjs). For every target it taps once with the best selector-only locator written from the page source (WebdriverIO `$()` with accessibility id or `-android uiautomator`, no Manina), resets the screen, then taps once by description with this service and live model calls. Both are judged by the next screen (which page or state opened), not by coordinates. Before each attempt the script waits until the screen stops changing, so neither method sees a screen that is still loading.

## Real phone

Pending: results from our Android test phone will be added here.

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
```
