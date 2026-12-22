---
name: rex-home-widget
description: 创建或修改 Rex 首页 HTML 展示模块，生成接收宿主元数据、适配卡片尺寸的单文件 HTML，并说明原生接线与验收边界。用于封面卡、推荐卡和片单排版；抓取数据的 JavaScript 模块属于另一套协议。
---

# Rex 首页模块创作

先读 [作者指南](references/authoring-guide.md)，了解字段、尺寸、图片、交互与预算。以用户需求为目标，复用 [最小模板](assets/widget.html) 或 [交互演示卡](assets/showcase.html) 或 [全宽单卡](assets/full-width.html) 或 [全宽横滑 item](assets/rail-item.html)，交付可编辑的单文件 HTML；需要离线预览时一并交付 `assets/preview.html`、`assets/preview.js`、`assets/preview-layouts.js`、`assets/template.js`。交互卡使用 previous/next 及 open 目标事件，条目资料展开仍是实例内 UI；不含样本数据和网络请求，需宿主提供图片 token。

背景示例共用一张只读的封面和片名卡，可直接在工作台「背景示例」中切换或复制源码。[透明](assets/background-transparent.html)、[标准玻璃](assets/background-glass.html)、[通透玻璃](assets/background-clear-glass.html)、[模糊背景](assets/background-blur.html)。透明卡让首页背景透出。两种玻璃分别声明 `background=glass` 和 `background=clear-glass`，顶层保持透明。模糊背景声明 `rex-artwork` 的 `background-blur`，显示宿主返回的封面柔化图。

## 工作方式

1. 确定展示信息、承载方式、尺寸、目标平台和必要交互。每份 HTML 在 head 中用 `<meta name="rex-widget" content="type=card; width=x2; height=x2">` 声明承载和尺寸，不在预览时切换；不要求覆盖全部尺寸档位，小卡、横幅和复杂方卡可分别设计。但同一个声明在 iPhone、iPad、Mac、TV 上的实际宽高不同，选定的声明要在每个目标平台单独排好。能从上下文确定的直接实施；只有缺项会改变成品时才提问。
2. 宿主现有模块/TMDB 链提供数据。HTML 消费 `RexWidget.content`，不要重复抓取、构造远程图片 URL 或放入播放资源。需要内置图片取色、底部渐进模糊或整图背景柔化时，按指南声明 `rex-artwork` 并读取 `RexWidget.artwork(token)`，保留原图和默认配色。
   - 需要无字海报或片名 Logo 时，在 `head` 用 `<meta name="rex-fields" content="cleanPosterPath,titleLogoPath">` 声明所需字段。可只填其中一项。Rex 为可见首页卡片按需准备图片，作者在 `onContentChanged` 中把对应字段作为 `img.src` 使用。缺无字海报时可用 `posterPath`，缺 Logo 时可显示 `title`。继续观看卡需要集封面时声明 `episodeImagePath`，缺失时回退 `backdropPath`，可直接读取 `watchProgress`、`watchPosition`、`watchProgressText`、`duration`、`season`、`episode`、`episodeCount`、`episodeText`、`lastPlayedAt`、`lastPlayedText`、`resumeSource`、`isPlayed` 等续播元数据，并可加 `<meta name="rex-role" content="continue-watching">`（仅在卡片同时绑定继续观看数据源时生效，由宿主自动挂载与原生继续观看相同的操作菜单）。
3. 先做缺字段、空列表、异步送达可用的静态卡，再按实际 `layout.width/height` 排版。非全宽使用 `type=card`，width/height 分别只允许 x1～x4；全宽单卡用 `type=full-width; height=420`，全宽横滑用 `type=rail; height=420; item-ratio=2:3`。电视宿主默认按版式选取外框，并统一换算 CSS 像素和操作热区。tvOS 忽略两处 HTML 圆角：全宽模块里的图片背景使用内置海报圆角，section 非全宽卡片的外框使用内置网格卡圆角。内部控件按模板样式绘制。详见作者指南「tvOS 首页 HTML 适配规范」。高度有宿主上限，布局始终读实际值。**大屏要重新构图，不能直接拉伸**：全宽单卡在 iPhone 上约 372×420，在 iPad、Mac 上是 884～1004×420 甚至更宽，必须按宽高比切换成宽幅版式（信息栏限宽、加入简介或后续条目、字号封顶），具体做法见指南「iPad 与 Mac 大屏适配」。`widget.html` 是简单 x2 方卡，`rail-item.html` 是 2:3 高海报；横滑每实例只接收一条，宿主负责滚动与可见性，HTML 不做内层滚动或分页。不要暴露旧模板，也不要求一张卡适配所有尺寸档位。点击源码声明可查阅尺寸示意与用法并复制，不能直接切换预览尺寸。完整旧 showcase 保留兼容用途。监听 content/layout/state，每次渲染只取一次快照，使用 textContent 写元数据。
4. 默认交付只读卡。需要动作时，核实宿主白名单和 handler；真实模块实验室和手机临时预览支持 `previous`/`next`（状态 `{index:n}`），以及 `open('item',item.id)`、`open('person',person.id)`、`open('list')`。导航直接传当前 content 中已绑定的原始 id 字符串，不传数组位置、任意目标 URL 或页面类名。未知 id 或相同 id 对应多个不同对象时拒绝；同一人物在多个作品中出现且来源一致时复用绑定。用 `canOpen` 控制按钮，仍处理拒绝；同一实例换 content 后需重建导航绑定。待看 / 收藏仅在宿主绑定时使用 `canMark` / `mark` / `marks` / `onMarksChanged`，状态不放进 content；不增加播放、任意 URL 或数据分页动作。
5. 优先短暂的 transform/opacity 动画，避免持续计时器、逐帧布局和重建整棵 DOM。浏览器能渲染不代表原生支持，也不代表达到 60/120 FPS。
6. 交付前在工作台分别看 iPhone、iPad、Mac（及目标 TV）各栏，确认宽幅版式确实切换了，而不只是同一个版式变宽。做允许范围内的静态检查：HTML ≤32,768 UTF-8 字节且无 NUL、内联 JS 语法、无外部依赖、字段/动作符合指南、资源与链接完整。遵守目标仓库的编译和测试权限。

## 能力边界

- 运行时为 QuickJS + 校验器 + 原生 litehtml 后端，非完整浏览器。不依赖框架、外部脚本/样式/字体、网络、文件、播放器、任意导航或持久存储。
- `content/layout/state` 是宿主数据副本；JS 公开 API 没有 setter。图片只用已给定的 `icon:` token。保留原始 id/type，不推测 TMDB 身份，不捏造评分、画质或观看进度。
- iOS / iPadOS / macOS 及显式声明 `rex-tv-size` 的 tvOS 模板中 1 CSS px 对应 1 宿主 pt（不乘 DPR）；默认 tvOS 自定义模板按 `139/84` 换算，`layout` 数值已换算到同一 CSS 坐标。非全宽使用 x1～x4 档位，全宽声明高度，横滑另声明 item 比例；最终宽高由宿主确定，不复制内部网格公式。tvOS 使用真实 button 和清楚的焦点样式。
- 支持 HTML 首页的 Rex 可通过「导入首页列表」安装 `.rex` v2 首页包。参照指南「导入首页」绑定数据来源和尺寸，再把 HTML 放入归档。网页下载的是单卡源码。用户要可导入的首页时，交付已打包的 `.rex`。正式首页支持按 ID 打开作品详情及来源列表。局域网 Debug 手机预览用于临时验证。
- 网页工作台以验收为中心：五个平台同时实时渲染，可单台细看宿主收到的数据和请求；数据情况（完整 / 无图 / 空列表 / 延迟）和样本类型在看板上方切换；源码在右侧抽屉，类型只读显示；模板库载入完整源码，支持打开、粘贴或拖入 HTML；顶栏「检查」用与上传服务端相同的规则，可把结果连同源码复制给 AI；默认在浏览器本地读取；用户显式连接手机后，HTML 与尺寸声明才发送到当前局域网预览服务。手机使用网页样本并回传显示状态和实测尺寸。浏览器预览器提供合成样本和 mock API，不模拟原生校验、性能或 TV 焦点。宿主接入后按指南验收；未运行就标明待验证。

## 交付

给出 HTML、简短使用说明、明确的承载方式、尺寸与平台范围、字段、宿主动作（没有则写只读）、静态检查结果和原生待验收项。合成样本只留在预览器，不能成为成品的真实数据兜底。不要自行新增导入格式、发布服务或降低沙箱限制。

在 Rex 源码仓库更新本 skill 时，对照指南末尾实现入口核实契约；离线使用时以指南标注的协议快照为准，发现不匹配先说明差异，不声称宿主已经支持新能力。
