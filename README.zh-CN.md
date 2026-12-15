# wdio-manina-service

[English](README.md) | 简体中文

**[浏览器在线试玩 Manina-4B → manina.ai/llm](https://manina.ai/llm?utm_source=github&utm_medium=readme&utm_content=wdio-manina-service)**

在 WebdriverIO + Appium 测试里用一句话描述来找、来点 iOS 和 Android 元素：

```js
await driver.maninaTap('蓝色的登录按钮')
await $('manina=顶部的搜索框').setValue('coffee')
```

不用 ID，不用 XPath，也不用可访问性标签。服务用 `driver.takeScreenshot()` 截一张图，让 [Manina](https://manina.ai/llm?ref=gh-wdio-service) 手机操作模型找出元素位置，再用 W3C 动作点击。App 改版换了 ID 照样能用；没有元素树的界面也能用，比如游戏、Flutter 和 Unity 画布、WebView、地图、相机预览；iOS 和 Android 用同一句描述。

- **在你的测试进程里运行。** Appium 服务器上什么都不用装，所以在不能加 Appium 插件的云真机平台上也能用，本地 Appium 当然也行。
- 服务端每次定位 100~300 ms；每 1,000 次 $0.30，出错不收费。
- 适用于任何能截图、能执行 W3C 动作的 Appium driver（XCUITest、UiAutomator2、Espresso），支持 WebdriverIO 8、9、10。

**先在浏览器里试模型：** [Manina Playground](https://manina.ai/llm?ref=gh-wdio-service)，不用安装。

## 快速上手：5 行代码定位一个元素

先在 [manina.ai/llm](https://manina.ai/llm?utm_source=github&utm_medium=readme&utm_content=wdio-manina-service) 拿一个 API key，再把截图和一句话描述的目标发给 `POST /v1/locate`：

```js
import { readFileSync } from 'node:fs'
const r = await fetch('https://llm.manina.ai/v1/locate', { method: 'POST',
  headers: { Authorization: 'Bearer hsk_live_...', 'Content-Type': 'application/json' },
  body: JSON.stringify({ image: readFileSync('screenshot.png', 'base64'), text: '蓝色的登录按钮' }) }).then((res) => res.json())
console.log(r.on_screen ? r.point : '不在屏幕上') // { x: 1203, y: 330 }
```

`point` 是点击位置，单位是你发送的截图的像素；`on_screen` 为 `false` 时不要点。每次成功应答 $0.0003，出错不收费，注册送 $0.10 额度。完整说明：[Locate API](https://manina.ai/zh/docs/api-locate)。

## 快速上手

1. 安装

   ```sh
   npm install --save-dev wdio-manina-service
   ```

2. 在 [manina.ai/account/api-keys](https://manina.ai/account/api-keys) 拿一个 API key（API key 使用预付额度），然后设置

   ```sh
   export MANINA_API_KEY=hsk_live_...
   ```

3. 在 `wdio.conf.js` 里加上服务

   ```js
   export const config = {
       // ...
       services: [['manina', { apiKey: process.env.MANINA_API_KEY }]],
   }
   ```

4. 在测试里使用

   ```js
   await driver.maninaTap('权限弹窗里的允许按钮')
   await $('manina=顶部的搜索框').setValue('coffee')
   await $('manina=列表里的第一个结果').click()

   const hit = await driver.maninaLocate('购物车图标')
   if (hit.onScreen) console.log(hit.x, hit.y, hit.rect)

   const r = await driver.maninaAct('在设置里打开 Wi-Fi', { apps: { Settings: 'com.android.settings' } })
   console.log(r.done, r.reason, r.steps.length)
   ```

TypeScript：在 `tsconfig.json` 的 `compilerOptions.types` 里加上 `"wdio-manina-service"`，`driver.maninaTap`、`maninaLocate`、`maninaAct` 就有类型了。

## API

| 调用 | 返回 | 说明 |
| --- | --- | --- |
| `driver.maninaTap(description, { timeout?, minPresent? })` | `LocateResult` | 定位并点击中心。不在屏幕上时抛出 `ElementNotFoundError`。 |
| `driver.maninaLocate(description, { timeout?, minPresent? })` | `LocateResult` | 只定位不点击。`timeout`（毫秒）内会一直找，直到出现。 |
| `driver.maninaAct(goal, { plan?, apps?, maxSteps? })` | `ActResult` | 一步一步朝目标做，直到模型说完成。 |
| `$('manina=描述')`、`$$('manina=...')`、`custom$('manina', 描述)` | 元素 | WebdriverIO 元素，支持 `click`、`setValue`、`addValue`、`getLocation`、`getSize`、`isDisplayed`、`isExisting`、`getText`（返回描述）。 |

`LocateResult` 是 `{ onScreen, x, y, rect: { x, y, width, height }, presentProb, confidence, id, ms }`，`x`、`y`、`rect` 用的是 driver 点击时的坐标（见下文）。`id` 是这次调用的 id，可用于 [`POST /v1/report`](https://manina.ai/zh/docs/api-report)。

元素不在屏幕上时，`$('manina=...')` 返回一个不存在的元素（`isExisting()` 为 `false`，`$$` 返回 `[]`），对它执行命令会像其他选择器一样最多等 `waitforTimeout` 让它出现。

### `maninaAct`

`maninaAct(goal)` 循环调用 [`POST /v1/act`](https://manina.ai/zh/docs/api-act)：截图、拿下一步、执行、再来。第一次调用时服务端会起草一份编号计划；想用自己的计划就传 `plan: ['打开设置', '点 Wi-Fi']`。返回 `{ done, reason, answer, steps, plan, memo }`，`reason` 取值：

| `reason` | 含义 |
| --- | --- |
| `done` | 模型说目标完成了。问题类目标（比如「电量是多少」）的回答在 `answer` 里。 |
| `unsure` | 某一步低于 API 文档里的置信度门槛（`op_prob` < 0.75，弹窗步骤低于 0.85），或者执行不了。这一步交回给你，不去猜。 |
| `needs-app` | 模型想打开一个不在 `apps` 里的 App。把 App 名映射到 id：`apps: { Settings: 'com.android.settings' }`（iOS 用 bundle id）。 |
| `stuck` | 连续 3 步屏幕没变化，或者连续 5 步都在处理弹窗。 |
| `max-steps` | 走了 `maxSteps` 步（默认 30）还没完成。 |

点击、输入、按键、滑动、拖动、返回和回到主屏都用 W3C 动作和每个 Appium driver 都有的 `mobile:` 命令完成（Android 上是 `mobile: pressKey`，iOS 上是 `mobile: pressButton`）。付款、发送、删除这类目标，不要不经人确认就交给它。

## 坐标和像素比

截图上传前会缩成 540 px 宽的 JPEG（30 到 115 KB，原图 1 到 2 MB），返回的位置再按 driver 的窗口大小换算成 W3C 动作用的坐标：

- iOS：point。390 pt 宽的 iPhone 截图是 1170 px，按 390 / 540 缩放，3 倍像素比就处理好了。
- Android：像素。
- Web 上下文（Safari、Chrome，或处于 web 上下文的 WebView）：用 `window.innerWidth` 的 CSS 像素。

窗口大小按屏幕形状只读一次，旋转设备没问题。如果你的环境报出的窗口大小不对，可以传 `viewport: { width, height }`。

## 设置

| 选项 | 环境变量 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `apiKey` | `MANINA_API_KEY` | 未设置 | API key。没有时调用会报清楚的错；不用 Manina 的测试不受影响。 |
| `minPresent` | `MANINA_MIN_PRESENT` | `0.5` | 判定「在屏幕上」的门槛。点错代价高的地方调高（0.6 到 0.7）。 |
| `llm` | `MANINA_LLM` | `https://llm.manina.ai` | API 地址（`https://us.llm.manina.ai` 或 `https://sg.llm.manina.ai` 固定区域）。 |
| `timeout` | | `0` | `maninaTap` 等元素出现的时间，毫秒。 |
| `interval` | | `500` | 等待时两次查看之间的间隔，毫秒。 |
| `apps` | | `{}` | `maninaAct` 可以打开的 App 名，映射到 App id。 |
| `maxSteps` | | `30` | 一次 `maninaAct` 最多走几步，到了返回 `max-steps`。 |
| `viewport` | | 从 driver 读取 | 覆盖动作坐标空间。 |

API 出错时抛出 `ManinaApiError`，带 HTTP 状态码和原因（401 key 无效，402 额度不足，503 繁忙；503 会重试 3 次，不收费）。

## 独立模式

不用 WDIO 测试运行器时，自己在 `remote()` 会话上注册命令：

```js
import { remote } from 'webdriverio'
import { registerManina } from 'wdio-manina-service'

const driver = await remote({ capabilities: { platformName: 'Android', 'appium:automationName': 'UiAutomator2' } })
registerManina(driver, { apiKey: process.env.MANINA_API_KEY })
await driver.maninaTap('设置 App 图标')
```

CommonJS 也可以：`const { registerManina } = require('wdio-manina-service')`。

## 怎么写描述

- 写你看到的：`'蓝色的继续按钮'`、`'右上角的设置齿轮图标'`。
- 两个控件同名时加个参照：`'底部导航栏里的首页图标'`。
- 任何语言都行：`'Login button'`。

## Android 实测

Android 16 模拟器（1080 x 2400），Appium 3 + UiAutomator2，WebdriverIO 10，用构建好的包，2026-12-15：

- 在设置里 `$('manina=Notifications')` 落在和原生元素同一行（框的左上角 198, 1260，原生元素 210, 1265），`click()` 打开了通知页。
- 不在首屏的 `$('manina=Battery')` 返回 `isExisting() === false`。
- `maninaTap('Cancel button')` 关掉了挡住搜索框的键盘教程面板；`$('manina=Search settings text field at the top').setValue('wifi')` 输入成功。
- 从主屏执行 `maninaAct('Open Settings and open the Display & touch page')`，4 步（打开设置、等待、点 Display & touch、完成）停在了这个页面。

选择器 vs 描述，同一模拟器上 16 个目标（[测试报告](docs/test-report.zh-CN.md)）：Manina 点对 16 个；选择器在 7 个有标签的原生目标上是对的，9 个网页和 canvas 目标找不到（Chrome 把整个页面暴露成一个节点）。在我们的 Android 13 测试机上（17 个目标，[测试报告](docs/test-report.zh-CN.md#真机)）：Manina 对 16 个、错 1 个，错的是一个折成两行的链接，文字选择器在它上面也错了；选择器对 9 个（其中 3 个只能按位置），7 个 canvas 目标够不着。每次定位模型用时中位数 146 ms；从我们亚洲的电脑往返中位数 1.5 s。

单元测试在假的 Appium 服务器和模拟的 API 上跑每个命令，覆盖 WebdriverIO 8、9、10。

## 原理

1. `maninaTap` / `$('manina=...')` 通过你的会话截一张图。
2. 截图和描述发给 Manina 的定位 API，返回元素在截图像素里的框，以及它是否在屏幕上。
3. 服务把像素换算成 driver 的点击坐标，用 W3C 触摸动作点击。

WebdriverIO 会把自定义定位策略的函数放到页面里执行，而原生 App 没有页面。服务注册了 `manina` 策略，并在你的测试进程里用定位 API 来回答它，所以原生 App 里 `custom$` 和 `$('manina=...')` 也能用。其他选择器和命令都直接交给你的 driver。

## 常见问题

### WebdriverIO 里没有 ID、XPath、可访问性标签，怎么找元素？

加上这个服务，然后描述元素：`await driver.maninaTap('蓝色的登录按钮')` 或 `$('manina=蓝色的登录按钮')`。服务把截图发给视觉模型，点击返回的位置，不需要元素树。

### 云真机平台上能用吗？

能。所有逻辑都在你的测试进程里，只用标准 WebDriver 命令（截图、窗口大小、W3C 动作），Appium 服务器上什么都不需要。测试进程要能访问 `llm.manina.ai`。

### 和 Appium 插件有什么区别？

[appium-manina-plugin](https://github.com/Manina-AI/appium-manina-plugin) 跑在 Appium 服务器里，任何语言的客户端都能用。这个服务跑在你的 WebdriverIO 进程里，不需要碰服务器。按你的环境选一个。

### 和图片模板匹配有什么区别？

模板匹配要一张参考图，尺寸、主题、语言一变就失效。这里写一句话，iOS 和 Android 通用，模型还会告诉你元素到底在不在屏幕上。

### 多少钱？会上传什么？

每 1,000 次 $0.30，失败的调用不收费，API key 使用预付额度。每次调用上传一张缩到 540 px 宽的截图。已经有稳定 ID 或可访问性标签的地方，继续用它们：更快，而且免费。

## 链接

- 模型、Playground 和价格：[manina.ai/llm](https://manina.ai/llm?ref=gh-wdio-service)
- Locate API 说明：[manina.ai/zh/docs/api-locate](https://manina.ai/zh/docs/api-locate)
- Act API 说明：[manina.ai/zh/docs/api-act](https://manina.ai/zh/docs/api-act)
- Appium 服务器插件：[appium-manina-plugin](https://github.com/Manina-AI/appium-manina-plugin)
- 反馈定位不准：把调用的 id 发给 [`POST /v1/report`](https://manina.ai/zh/docs/api-report)

MIT License.
