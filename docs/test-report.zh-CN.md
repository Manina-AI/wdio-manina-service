# 测试报告：选择器 vs Manina

[English](test-report.md) | 简体中文

脚本：[`examples/benefit-check.mjs`](../examples/benefit-check.mjs)。每个目标先用根据页面源码写出的最好的纯选择器点一次（WebdriverIO `$()`，用 accessibility id 或 `-android uiautomator`，不用 Manina），重置界面，再用本服务按描述点一次，实时调用模型。两种方法都按下一个界面（打开了哪个页面或状态）判断对错，不看坐标。每次尝试前脚本会等到界面不再变化，两种方法都不会看到还在加载的界面。

## 真机

待补：Android 测试机的结果会补在这里。

## Android 模拟器（不是真机）

日期 2026-12-15。Android 16 模拟器（Google APIs 镜像，1080 x 2400），Chrome 159，Appium 3 + UiAutomator2 driver，WebdriverIO 10，用构建好的包，实时调用 `llm.manina.ai`。网页目标是我们自己的测试页 [`examples/pages`](../examples/pages)（句中带链接的注册表单、一排没有标签的图标、画在 canvas 上的图形和柱状图），通过 `adb reverse` 提供给模拟器。目标列表：[`examples/targets-emulator.mjs`](../examples/targets-emulator.mjs)。

**16 个目标，Manina 点对 16 个。** 选择器点对 7 个（全部原生、有标签的目标），9 个无法定位（全部网页和 canvas 目标）。这一轮两边都没有点错。

| # | 目标 | 类型 | 选择器 | Manina | 定位 ms |
|---|---|---|---|---|---|
| 1 | Test page: "Terms of Service" link inside a sentence | 网页：句中链接 | 无法：Chrome 不暴露这个页面的节点 | 对：`Terms of Service link` | 1763 |
| 2 | Test page: "Privacy Policy" link inside a sentence | 网页：句中链接 | 无法：Chrome 不暴露这个页面的节点 | 对：`Privacy Policy link` | 1739 |
| 3 | Test page: Continue button | 网页：有文字 | 无法：Chrome 不暴露这个页面的节点 | 对：`blue Continue button` | 1627 |
| 4 | Test page: heart icon in the toolbar (no label) | 网页：纯图标 | 无法：Chrome 不暴露这个页面的节点 | 对：`heart icon in the top bar` | 1735 |
| 5 | Test page: share icon in the toolbar (no label) | 网页：纯图标 | 无法：Chrome 不暴露这个页面的节点 | 对：`share icon in the top bar` | 1360 |
| 6 | Test page: trash icon in the toolbar (no label) | 网页：纯图标 | 无法：Chrome 不暴露这个页面的节点 | 对：`trash can icon in the top bar` | 1535 |
| 7 | Canvas page: purple fruit | canvas | 无法：Chrome 不暴露这个页面的节点 | 对：`purple fruit` | 1627 |
| 8 | Canvas page: green fruit | canvas | 无法：Chrome 不暴露这个页面的节点 | 对：`green fruit` | 1562 |
| 9 | Canvas chart: Wed bar | canvas 图表 | 无法：Chrome 不暴露这个页面的节点 | 对：`the tallest bar in the Visits per day chart` | 2299 |
| 10 | Settings: Notifications row | 原生：有标签 | 对 (`android=new UiSelector().text("Notifications")`) | 对：`Notifications` | 2359 |
| 11 | Settings: Display & touch row | 原生：有标签 | 对 (`android=new UiSelector().text("Display & touch")`) | 对：`Display & touch` | 2051 |
| 12 | Settings: search bar | 原生：有标签 | 对 (`android=new UiSelector().text("Search Settings")`) | 对：`Search Settings bar at the top` | 2461 |
| 13 | Clock: Timers tab | 原生：有标签 | 对 (`~Timers`) | 对：`Timers tab at the bottom` | 2175 |
| 14 | Clock: Stopwatch tab | 原生：有标签 | 对 (`~Stopwatch`) | 对：`Stopwatch tab at the bottom` | 1763 |
| 15 | Clock: round + button (icon only, labelled "Add city") | 原生图标：有标签 | 对 (`~Add city`) | 对：`round plus button` | 1547 |
| 16 | Clock: three-dot menu (icon only, labelled "More options") | 原生图标：有标签 | 对 (`~More options`) | 对：`three dots menu at the top right` | 1712 |

延迟（客户端测量，16 次调用，从我们在亚洲的测试机发出）：一次 `maninaLocate`（截图、上传、拿到回答）中位数 1739 ms，p90 2359 ms；其中定位往返中位数 1540 ms，p90 2120 ms；其中模型本身（`latency_ms`）中位数 143 ms，p90 149 ms。其余是测试机到 API 的网络。费用：16 次调用，$0.0048。

### 没帮上忙的地方

- **有标签的原生界面。** 设置和时钟里 7 个目标都有能用的选择器，包括带 content description 的纯图标按钮（"Add city"、"More options"）。Manina 在这些目标上也对，但从我们的测试机每次点击多花约 1.7 s，还有一点费用。这些地方继续用选择器。
- **网页内容有比原生树更好的选择器。** Chrome 159 把整个页面作为一个 "Web View" 节点交给 UiAutomator2，原生选择器在上面什么都找不到。把 WebdriverIO 切到 Chrome 的 web 上下文用 CSS，可以找到链接、按钮和图标 `div`（图标只能按 DOM 位置），代价是要一个和 Chrome 版本匹配的 chromedriver。画在 canvas 上的图形仍然找不到。
- **换行的链接。** 同一天早些时候，Google Play 把模拟器上的 Chrome 从 133 更新到 159 之前，Chrome 133 会把链接暴露成节点：`~Terms of Service` 选择器点错了链接（链接跨两行，它的框的中心落在第二行的 "Privacy Policy" 上），`~Privacy Policy` 和 Continue 按钮是对的；Manina 三个都对。那一轮没有保留截图。

### 环境说明

- 打开设置后几百毫秒内的定位返回「不在屏幕上」，对它看到的半成品界面来说这是对的。等界面稳定，或者给 `maninaTap` / `maninaLocate` 传 `{ timeout }`。
- 这个模拟器镜像在聚焦输入框时可能弹出键盘的手写笔教程面板。脚本在判断城市搜索页之前先按一次返回。

## 每个案例（模拟器）

### 1. Test page: "Terms of Service" link inside a sentence

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/terms-link-before.jpg" width="240"> | <img src="emulator/terms-link-after.jpg" width="240"> |

### 2. Test page: "Privacy Policy" link inside a sentence

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/privacy-link-before.jpg" width="240"> | <img src="emulator/privacy-link-after.jpg" width="240"> |

### 3. Test page: Continue button

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/continue-button-before.jpg" width="240"> | <img src="emulator/continue-button-after.jpg" width="240"> |

### 4. Test page: heart icon in the toolbar (no label)

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/icon-heart-before.jpg" width="240"> | <img src="emulator/icon-heart-after.jpg" width="240"> |

### 5. Test page: share icon in the toolbar (no label)

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/icon-share-before.jpg" width="240"> | <img src="emulator/icon-share-after.jpg" width="240"> |

### 6. Test page: trash icon in the toolbar (no label)

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/icon-trash-before.jpg" width="240"> | <img src="emulator/icon-trash-after.jpg" width="240"> |

### 7. Canvas page: purple fruit

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/canvas-purple-before.jpg" width="240"> | <img src="emulator/canvas-purple-after.jpg" width="240"> |

### 8. Canvas page: green fruit

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/canvas-green-before.jpg" width="240"> | <img src="emulator/canvas-green-after.jpg" width="240"> |

### 9. Canvas chart: Wed bar

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/canvas-bar-before.jpg" width="240"> | <img src="emulator/canvas-bar-after.jpg" width="240"> |

### 10. Settings: Notifications row

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/settings-notifications-before.jpg" width="240"> | <img src="emulator/settings-notifications-after.jpg" width="240"> |

### 11. Settings: Display & touch row

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/settings-display-before.jpg" width="240"> | <img src="emulator/settings-display-after.jpg" width="240"> |

### 12. Settings: search bar

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/settings-search-before.jpg" width="240"> | <img src="emulator/settings-search-after.jpg" width="240"> |

### 13. Clock: Timers tab

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/clock-timer-before.jpg" width="240"> | <img src="emulator/clock-timer-after.jpg" width="240"> |

### 14. Clock: Stopwatch tab

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/clock-stopwatch-before.jpg" width="240"> | <img src="emulator/clock-stopwatch-after.jpg" width="240"> |

### 15. Clock: round + button (icon only, labelled "Add city")

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/clock-add-city-before.jpg" width="240"> | <img src="emulator/clock-add-city-after.jpg" width="240"> |

### 16. Clock: three-dot menu (icon only, labelled "More options")

| 之前（红框 = Manina 的回答） | 之后 |
|---|---|
| <img src="emulator/clock-more-before.jpg" width="240"> | <img src="emulator/clock-more-after.jpg" width="240"> |

## 复现

```sh
npm install && npm run build
export MANINA_API_KEY=...   # manina.ai/account/api-keys
appium --port 4723 &        # 装好 UiAutomator2 driver
node examples/benefit-check.mjs examples/targets-emulator.mjs docs/emulator
```
