# Manosaba Nameplate Maker（魔法少女的魔女审判 · 名片合成）

从原项目 **[Manosaba-character-extracter](https://github.com/paliku520/Manosaba-character-extracter)**（魔法少女的魔女审判角色立绘合成器）中剥离出的**纯静态名片合成器**：HTML + CSS + 原生 JavaScript，
没有任何后端、构建步骤或外部 CDN 依赖，所有合成都在浏览器 Canvas 中完成。

## 效果示例：
![示例-樱羽艾玛](./assets/example.png)

| 仓库 | 说明 |
| --- | --- |
| [paliku520/Manosaba-nameplate-maker](https://github.com/paliku520/Manosaba-nameplate-maker) | 本项目：浏览器端名片合成器（纯静态） |
| [paliku520/Manosaba-character-extracter](https://github.com/paliku520/Manosaba-character-extracter) | 原项目：角色立绘 / 名片合成桌面工具（Python + Electron） |

> **声明**：排版参数解析自游戏文件，但受字体渲染差异影响，不保证与游戏原作 100% 完全一致。
> 源代码遵循 [MIT License](./LICENSE) 开源协议。

## 在线访问
| 站点 | 地址 |
| --- | --- |
| cloudflare | [manosaba-nameplate.pages.dev/](https://manosaba-nameplate.pages.dev/) |
| github.io | [paliku520.github.io/Manosaba-nameplate-maker/](https://paliku520.github.io/Manosaba-nameplate-maker/) |

## 功能

### 排版

- 按游戏内规则排版：**姓氏首字大 / 名字首字中 / 其余字小**（1.0em / 0.8em / 0.6em）
- 底板 601 × 289；名字过长时只向右加宽画布（字号与基线不变），与原版后台一致
- 两种游戏原版明朝体：`TsukushiMincho` / `SourceHanSerifSC`
- 字体下拉新增**「自动（跟随语言）」**（默认项）：中文界面 → `SourceHanSerifSC`，其他所有语言 → `TsukushiMincho`；切换语言时自动切换字体，也可以随时手动指定
- 字体本地缓存：首次下载后写入 Cache Storage，`localStorage` 只保存轻量元数据；再次打开直接读缓存，无需重复下载（详见下方「字体缓存」）

### 外观

- 首字颜色：16 个角色主题色、色相 × 明度取色板、hex / `rgb()` / `R,G,B` 文本输入与 R/G/B 数值精确调整
- 不选颜色时首字跟随正文色（白色）
- 中文 / 日本語 / English 界面切换（**左上角**非原生下拉控件），首次打开按浏览器语言自动选择
- 中文使用 `TitleLogo@ZhHans.png`，其他语言统一使用 `TitleLogo@Ja.png`
- 深色 / 浅色主题切换（默认深色），强调色沿用原项目的 **Ema** 粉色主题
- 纯色页面背景，无渐变
- 首字颜色模态窗口带打开 / 关闭过渡动画，支持 `Esc` 关闭与焦点循环

### 交互与导出

- 生成 / 复制 / 保存三个按钮；`Ctrl`（macOS 为 `⌘`）+ `Enter` 快捷生成
- 修改姓名、字体或颜色后提示「请重新生成预览」
- 导出全尺寸 PNG 下载（文件名 = 姓氏 + 名字）或直接复制到剪贴板
- 姓名、首字颜色、语言与主题自动保存；字体不做持久化，每次打开都从「自动」开始
- 统一信息模态窗口，分「开源协议 / 免责声明 / 设置 / 帮助 / 关于」五个标签页；左上角信息按钮与页脚按钮都能打开
- 「免责声明」标签直接读取根目录的 [`DISCLAIMER.md`](./DISCLAIMER.md)，按当前界面语言渲染对应章节（内置轻量 Markdown 解析，无外部依赖）
- 模态窗口桌面端为 880px 宽的信息面板，标签栏为等分分段控件；小屏改为底部抽屉式布局
- 语言、帮助与主题三个工具按钮排在页面左上角；「设置」入口放在工作区卡片右上角，直达设置标签
- 关于页复用页头的游戏标题图，切换标签与打开时有淡入过渡
- 页脚保留免责声明与版权信息，协议正文与作者链接在模态窗口内查看
- 响应式布局，手机 / 平板可用

### B站 Toy 适配

接入 [Toy JS SDK](https://www.bilibili.com/toy/publish/sdk)，在 B站 App 内运行时自动增强，网页版行为完全不变：

| 能力 | B站 App 内 | 网页版（Cloudflare / GitHub Pages） |
| --- | --- | --- |
| 保存 | 「保存到相册」写入系统相册（`saveImageToAlbum`） | 「保存 PNG」下载文件 |
| 分享 | 「分享图片」拉起原生分享面板（`sharePicture`） | 按钮隐藏 |
| 安全区 | 按 `getContainerState` 的 `safeArea` 给正文留白，`onContainerChange` 跟随旋转 / 尺寸变化 | 变量恒为 `0px`，排版与接入前一致 |
| 复制 | 保留按钮，失败时提示改用相册 / 分享 | 写入剪贴板 |

- SDK 在 `index.html` 里以 `async` 方式引入，加载失败（外网拦截、`file://` 直开）时静默降级，不会阻塞首屏。
- 适配逻辑集中在 [`js/toy-bridge.js`](./js/toy-bridge.js)：等待 `window.toy` → 探测能力 → 读 `safeArea` 写入 `--np-safe-*` 变量，页面通过 `js/app.js` 的 `toyEnv` 切换按钮文案与出口。
- 安全区不是用 `100vh` 或 `env(safe-area-inset-*)` 估的：`safeArea` 是 SDK 给的 CSS px，直接加到 `body` 的 padding 上；模态遮罩与 Toast 是固定定位，单独叠加同样的变量。
- 所有 Toy 调用都有 `try/catch` 兜底，SDK 缺失、旧客户端不支持或能力白名单未开通时，退回网页版逻辑。
- 提交 Toy 用的封面与图标在 [`assets/toy/`](./assets/toy)：图标 `toy-icon-500`（500 × 500），封面 `toy-cover-1200x900`（1200 × 900），各提供 PNG 与 JPG 两份；画面上只用了游戏标题图、`favicon` 头像与自绘排版。封面右下角的名片来自 `assets/zephrylea.png`（示例输出）。

#### 重新生成封面 / 图标

`tools/` 里是排版源文件与截图脚本，改完文案或位置后一键重出图：

```bash
npm run toy:assets      # 封面 + 图标
npm run toy:cover       # 只出封面
npm run toy:icon        # 只出图标
# 等价于：node tools/capture.mjs [cover|icon|all] [--out=输出目录]
```

- 脚本不依赖任何 npm 包（`npm install` 都不用跑），只需要 Node 22+；本机没装 Chrome / Edge 时用 `BROWSER_PATH` 指定可执行文件路径。
- 它在临时端口起一个静态服务，用浏览器无头模式通过 DevTools 协议把 `deviceScaleFactor` 固定为 1、视口设成 1200×900 / 500×500 后截图，所以输出像素尺寸精确，不需要再裁剪。`Page.captureScreenshot` 一次出 PNG、一次出 JPEG（质量 95），省掉图像库依赖。
- 截图前会等 `document.fonts.ready`、所有 `<img>` 加载完成、页面打出 `data-art-ready` 标记，避免截到没字体或空图的半成品。
- 仓库根目录的 `package.json` 只承载 `tools/` 下的脚本，不影响 Cloudflare Pages / GitHub Pages 的静态托管。

排版源文件是 [`tools/toy-cover.html`](./tools/toy-cover.html) 与 [`tools/toy-icon.html`](./tools/toy-icon.html)：起个静态服务器（`python -m http.server 8000`）直接打开也能看效果，按上面同样的尺寸手动截图即可。


## 运行

本项目是零依赖的静态页面，任选一种方式：

1. **直接打开**：双击 [`index.html`](./index.html)（Chrome / Edge 下已验证 `file://` 可加载字体）。
2. **本地静态服务器**（当浏览器限制 `file://` 下的字体或剪贴板时使用）：

```powershell
python -m http.server 8000
# 然后打开 http://localhost:8000/
```

仓库内没有构建产物，也可以把整个目录部署到任意静态托管（如 GitHub Pages）。

> 部署到 B站 Toy 时，把仓库根目录（`index.html` 所在层）整体打包上传即可；`js/toy-bridge.js` 与 SDK 脚本已包含在页面里，Toy 环境会自动启用相册 / 分享 / 安全区适配，普通静态托管不受影响。

## 使用说明

1. 填写**姓氏**与**名字**（各最多 16 个字符）。
2. 选择字体：中文名字建议 `SourceHanSerifSC`。
3. 点击「首字颜色」挑选角色主题色或自定义颜色（可选）。
4. 点击「生成预览」，右侧显示合成结果与导出尺寸。
5. 点击「保存 PNG」下载，或「复制 PNG」写入剪贴板（B站 App 内为「保存到相册」+「分享图片」）。

语言、主题与输入内容保存在浏览器 `localStorage`（键 `manosaba.nameplate.maker.v1`），
不会上传到任何服务器。

## 字体缓存

字体文件合计约 36 MB，直接以 base64 塞进 `localStorage` 会立刻超出浏览器 5~10 MB 的配额，
因此缓存拆成两层：

| 层 | 存储内容 | 键 / 名称 |
| --- | --- | --- |
| `localStorage` | 元数据：哪些字体已缓存、字节数、缓存时间、加载状态 | `manosaba.nameplate.fontcache.v1` |
| Cache Storage | 字体文件本体（`Response`） | `manosaba-fonts-v1` |

- 加载时先查 Cache Storage；命中则直接构造 `FontFace`，未命中才下载并写入缓存。
- 字体行下方的提示与缓存状态收在同一行：左边显示当前实际使用的字体，右边是紧凑的缓存圆点与「清除」链接。
- 有缓存时显示体积（如「已缓存 34.7 MB」），点击「清除」删除缓存本体与元数据；清除后当前页面仍可正常出图。
- **兜底**：缓存链路任意一步失败（API 不可用、网络失败、配额不足）都会退回原来的 `FontFace url()` 加载，
  由浏览器自身缓存负责，出图不受影响。此时状态显示「缓存不可用 · 浏览器缓存兜底」或「缓存失败 · 已兜底加载」，
  并隐藏没有意义的「清除」按钮。
- 即使 `js/font-cache.js` 本身加载失败，`js/app.js` 也有内置的降级实现，整个页面不会因此白屏。

### 自动字体选择

规则只有一条：**中文用 `SourceHanSerifSC.otf`，其他所有语言用 `TsukushiMincho.otf`**。
对应 `js/app.js` 的 `CONFIG.fontByLang`（只有 `zh_CN` 一条）和 `CONFIG.defaultFont`：

| 界面语言 | 自动选择的字体 |
| --- | --- |
| 中文（`zh_CN`） | `SourceHanSerifSC` |
| 其他全部语言（日文、英文及任何未列出的语言） | `TsukushiMincho` |

默认字体选择为「自动」，且**不写入 localStorage**——刷新或下次打开都会回到自动模式。
当前会话内在下拉里手动选过某个字体后，切换语言不会覆盖该选择；
若目标字体恰好加载失败，会依次回退到推荐字体和第一个可用字体。

## 素材说明

以下文件为游戏素材，随项目本地携带，仅用于本机合成：

```
assets/NamePlateBase.png
assets/fonts/TsukushiMincho.otf
assets/fonts/SourceHanSerifSC.otf
assets/game_titles/TitleLogo@ZhHans.png   # 中文
assets/game_titles/TitleLogo@Ja.png       # 其他语言（日文 / 英文等）
assets/favicon.ico                        # 站点图标（192 × 192）
```

标题图按语言选择：中文使用 `TitleLogo@ZhHans.png`，其余语言统一使用
`TitleLogo@Ja.png`。如需为某个语言换成独立标题图，修改
[`js/app.js`](./js/app.js) 中的 `GAME_LOGOS` / `gameLogoFor()` 即可。

原项目的素材由运行时从游戏 bundle 提取（见原项目的 `src/nameplate.py`）；纯静态版没有后端，
因此改为随项目本地携带。

## 排版参数

参数解析自游戏 UI 节点（与原项目 `src/nameplate.py` 一致）：

| 项目 | 值 |
| --- | --- |
| 底板 `NamePlateBase` | 601 × 289 |
| 基准字号 `LABEL_FONT_SIZE` | 136 |
| 文本左边界（相对底板左缘） | 87.5（= 601 / 2 − 213） |
| 文本垂直中心（相对底板中心，Unity 坐标系） | +14 |
| 姓氏首字 / 名字首字 / 其余字 | 1.0em / 0.8em / 0.6em |
| 右侧留白 | 16px |

字体在三个字号下的 ascent / descent 取自 Pillow `ImageFont.getmetrics()`，
记录在 [`js/app.js`](./js/app.js) 的 `FONT_METRICS` 中，用于复现原版基线位置。

名字过长时只向右加宽画布，字号与基线保持不变：

```js
const textLeft = 601 / 2 - 213;            // 87.5
const width = Math.max(601, Math.ceil(textLeft + textWidth + 16));
```

## 目录结构

```
manosaba-nameplate-maker/
├─ index.html
├─ css/
│  └─ style.css      # 主题变量、布局、下拉、模态与页脚样式
├─ js/
│  ├─ font-cache.js  # 字体缓存（localStorage 元数据 + Cache Storage 本体）
│  ├─ i18n.js        # 中 / 日 / 英文案与语言检测
│  └─ app.js         # Canvas 渲染、字体自动选择、颜色模态、导出、状态管理
├─ assets/
│  ├─ NamePlateBase.png
│  ├─ favicon.ico
│  ├─ game_titles/
│  │  ├─ TitleLogo@ZhHans.png
│  │  └─ TitleLogo@Ja.png
│  └─ fonts/
│     ├─ TsukushiMincho.otf
│     └─ SourceHanSerifSC.otf
├─ LICENSE
└─ README.md
```

## 嵌入 / 自动化 API

页面加载完成并返回 `ready() === true` 后，可通过 `window.NameplateMaker` 直接调用：

```js
const canvas = NameplateMaker.render({
  surname: '樱羽',
  given: '艾玛',
  font: 'TsukushiMincho',   // 或 'SourceHanSerifSC'
  headColor: '#FF8FB4',     // 留空 = 与正文同色（白色）
});
document.body.appendChild(canvas);
// canvas.width / canvas.height 为最终导出尺寸
```

| 方法 / 属性 | 说明 |
| --- | --- |
| `NameplateMaker.version` | 当前版本号 |
| `NameplateMaker.ready()` | 底板与字体是否加载完成 |
| `NameplateMaker.render(params)` | 同步生成并返回 `HTMLCanvasElement`（不更新界面） |
| `NameplateMaker.generate()` | 按当前界面状态生成预览 |
| `NameplateMaker.copy()` | 把当前预览 PNG 复制到剪贴板 |
| `NameplateMaker.save()` | 下载当前预览 PNG |
| `NameplateMaker.getCanvas()` | 最近一次生成的画布 |
| `NameplateMaker.getFont()` | `{ selected, effective }`：当前下拉值与解析后的实际字体 id |
| `NameplateMaker.getFontCacheInfo()` | `{ count, bytes, total }`：已缓存字体数量与总体积 |
| `NameplateMaker.clearFontCache()` | 清除字体缓存，返回 `{ ok, error }` |

`render()` 在底板未加载或字体不可用时会抛错，调用前请先检查 `ready()`。
`render({ font: 'auto' })` 或不传 `font` 时会按当前界面语言自动选字体。

## 与原桌面版的差异

- 不提供「一键提取素材 / 手动选择 bundle / 停止查找」——素材已随项目提供
- 保存改为浏览器下载，不再写入 `output/nameplate/`
- 复制 PNG 依赖浏览器的 Clipboard API（`file://` 与 `http://localhost` 在 Chromium 中可用）；
  不支持时会尝试选中预览图后执行旧式复制，仍失败则提示改用「保存 PNG」
- 不提供「打开输出目录」按钮；界面与合成逻辑其余部分保持一致

## 常见问题

| 现象 | 处理方式 |
| --- | --- |
| 中文名字字形不对 | 默认「自动」会选 `SourceHanSerifSC`；也可在字体下拉中手动指定 |
| 显示「缓存不可用 · 浏览器缓存兜底」 | 确认是通过 `http(s)` 访问（如本地服务器 / GitHub Pages）；`file://` 下无法写入 Cache Storage，但字体仍会正常加载 |
| 想更新字体文件 | 点击字体行下方的「清除缓存」，或调用 `NameplateMaker.clearFontCache()` |
| 「保存 / 复制」按钮不可用 | 先点击「生成预览」；资源加载完成前按钮同样保持禁用 |
| 字体加载失败 | 确认 `assets/fonts/` 下的 `.otf` 文件存在 |
| 复制图片失败 | 浏览器不支持时请改用「保存 PNG」 |
| 预览与输入不一致 | 修改姓名、字体或颜色后需重新生成预览 |

## 相关仓库

- **本项目**：[paliku520/Manosaba-nameplate-maker](https://github.com/paliku520/Manosaba-nameplate-maker)
- **原项目**：[paliku520/Manosaba-character-extracter](https://github.com/paliku520/Manosaba-character-extracter)
  —— 魔法少女的魔女审判角色立绘合成器

## 免责声明与许可

完整免责声明见根目录 [`DISCLAIMER.md`](./DISCLAIMER.md)（简中 / English / 日本語 三语，以简中与英文为准）。
站点的「更多信息 → 免责声明」标签会直接读取该文件，只渲染与当前界面语言对应的章节；源码内的 `renderMarkdown()` 支持标题、段落、列表、引用、分隔线与 `**加粗**` / `*斜体*` / `` `代码` `` / 链接，无外部依赖。

用 `file://` 直接打开页面时，浏览器不允许读取本地 Markdown，此时标签内显示三句要点与一句说明，「打开 DISCLAIMER.md」链接仍可查看全文；通过本地静态服务器或线上部署访问则渲染完整声明。

页脚保留免责声明摘要与版权信息，其余内容放在统一模态窗口里，并随界面语言切换：

- **开源协议**标签页：MIT License 概览与全文，可复制全文或打开 [LICENSE](./LICENSE)。
- **免责声明**标签页：读取 [`DISCLAIMER.md`](./DISCLAIMER.md)，按界面语言渲染。
- **关于**标签页：标题图、版本号与简介、作者 paliku520、作者仓库、原项目仓库、B 站主页（https://space.bilibili.com/511874938）、技术栈与素材版权说明。
- **设置**标签页：外观（深色 / 浅色）、界面语言、字体缓存状态与清除、本地数据重置，一行一项。
- **帮助**标签页：使用步骤、快捷键与缓存兜底说明。

> 注意：MIT License 仅覆盖本项目的源代码。**游戏素材**（名片底板、游戏字体、游戏标题图）
> 不属于 MIT License 范畴，版权归原作者所有，请勿再分发。

## 版权

非官方同人工具，仅供本地合成与导出。游戏名称、角色与素材版权归原作者所有
（© 2024 Re,AER LLC. / Acacia）。源代码遵循 [MIT License](./LICENSE) 开源协议，
Copyright (c) 2026 paliku520。