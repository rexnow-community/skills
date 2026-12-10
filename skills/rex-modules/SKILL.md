---
name: rex-modules
description: 编写、修改和测试 Rex 单文件 JavaScript 模块（WidgetMetadata、列表/详情/搜索、自定义按钮与条目菜单、资源、字幕、弹幕、i18n）。用户提到 Rex 模块、Rex widget、WidgetMetadata、Widget.http / Widget.tmdb，或要为 Rex 写片单、搜索源、弹幕源时使用。
---

# 编写 Rex 模块

Rex 模块是一个独立的 JavaScript 文件：顶层 `var WidgetMetadata = {...}` 描述模块，`functionName` 指向同一文件里的顶层函数。完整规则在 [references/guide.md](references/guide.md)，写代码前先读与任务相关的章节；本文件只列工作流程和最容易出错的规则。

## 工作流程

1. **确认需求**：数据从哪里来（TMDB、公开 API、网页 HTML），需要哪些入口（列表、搜索、详情、资源、字幕、弹幕），有哪些参数。
2. **从示例起步**：列表 + 详情 + 搜索参考 [examples/tmdb.js](examples/tmdb.js)，弹幕三段链参考 [examples/danmu.js](examples/danmu.js)。新模块也可以用脚手架生成：
   ```sh
   node $SKILL/scripts/create-module.mjs --id com.example.catalog --title 我的片单 --output my-module.js
   ```
   `$SKILL` 指本 skill 所在目录；命令在用户的项目目录执行，输出路径必须在当前目录内。
3. **写模块**，对照下面的规则和 guide。
4. **本地测试**（需要 Node 18+，可在任意目录执行）：
   ```sh
   node $SKILL/scripts/validate.mjs my-module.js
   node $SKILL/scripts/run-module.mjs my-module.js loadList --mode live --params '{"page":"1"}'
   node $SKILL/scripts/run-module.mjs my-module.js loadDetail --mode live --link "example:1"
   node $SKILL/scripts/run-module.mjs my-module.js search --mode live --params '{"keyword":"测试"}'
   ```
   - 输出 JSON：`argument` 是实际传给函数的参数（已按 Rex 规则组合），`result` 是返回值，`issues` 是字段问题，`calls` / `logs` 是请求和 console 输出。退出码非 0 表示有错误。
   - `--mode live` 会真实联网；用到 `Widget.tmdb` 时需要环境变量 `TMDB_API_KEY`（用户自己的 key，不要写进模块）。没有网络或 key 时用 `--mode offline --fixtures fixtures.json` 回放固定响应。fixtures 是数组，每项 `{ "method": "request" | "tmdb", "match": {...}, "response": ... }`：`match` 里的每个键都要和请求严格相等（HTTP 用 `url`，TMDB 用 `api`，需要时再加 `params`）；`request` 的 response 写 `{ "data": ..., "statusCode": 200 }`，`tmdb` 的 response 直接写响应体。没匹配上的请求会报错，不会联网。示例见 `examples/offline.json`。
   - 运行时 API 是 Rex 的仿真，不含播放、缓存和原生页面；结果无错误不代表 App 中的最终效果。
5. **交给用户在线验证**：打开 https://modules.rexnow.app ，粘贴源码即可看到卡片预览、诊断和请求日志；需要保护源码时在同一页面的「加密」标签加密。

## 必须遵守的规则

- `WidgetMetadata` 顶层必填 `id`、`title`、`version`、`requiredVersion`（核心功能需要的最低脚本引擎版本）、`modules`。`id` 发布后保持稳定。修改模块后递增 `version`。依赖 `contentType` 时最低填 `"0.0.7"`，音乐页面回调见[作者指南](references/guide.md#music-pages)和[音乐 Demo](examples/music-demo.js)。
- 每个入口写稳定的 `id` 和 `functionName`；搜索写在顶层 `search`，不是 `type: "search"` 的入口。
- 写自定义按钮时，先确定用户在哪里点：
  - 模块详情 / 全局设置页按钮写在顶层 `WidgetMetadata.globalActions`（引擎 `0.1.0`），回调收到全局参数、`moduleId`、`actionId`（被回调唤起时另带回调 query 参数和 `callbackUrl`），可调用 `Widget.openWebView`、`Widget.alert`，并可返回 `globalParams`、`openUrl`、`message`、`refresh`。
  - 首页「编辑分区」的按钮写在对应入口的 `editActions`（`0.0.9`），回调读取分区参数和 `actionId`。
  - 长按或右键菜单写在返回条目的 `actions`（`0.0.9`），回调读取模块全局参数、`actionId` 和原始 `itemId`。
- 打开网页与回写（`0.1.0`）：`Widget.openWebView({ url, title?, callbackAction?, authSession?, ephemeral? })` 或返回 `{ openUrl, callbackAction? }` 会由 App 自动给 URL 附带 `callback`（iOS / macOS 为 `rex://module-kv?id=...` 或 `rex://module-callback?...`，tvOS 为电视局域网 `/kv` 或 `/callback` 地址并直出目标页二维码）。外部 Safari 也支持 `rex://`、`rexnow://` 与 Universal Link `https://rexnow.tv/module-kv` / `module-callback`。网页完成后只需往 `callback` 追加 KV 参数做顶层跳转（`location.href` / 302），App **绝不**读取或回传网页 Cookie / DOM。
- 最低版本按核心依赖填写：基础列表在 `0.0.7` 可独立使用时可保留原最低版本；依赖编辑/条目按钮填 `"0.0.9"`；依赖全局设置按钮、`Widget.openWebView`、`Widget.alert` 或 URL Scheme 回调填 `"0.1.0"`。见[完整按钮与网页回调示例](references/guide.md#module-actions)。
- 参数的 `value`、`enumOptions[].value`、`placeholders[].value` 一律是**字符串**；函数收到的参数值也都是字符串，计算前 `Number(...)`。
- `language`、`timezone`、`userId`、`configId` 只有声明了对应 `type` 的参数才会注入。
- 返回条目必填 `id`（字符串或整数）和 `type`。TMDB 条目用 `type: "tmdb"` + 数字 id + `mediaType: "movie" | "tv"` + 原始图片路径；自有条目用 `type: "url"` + `link`，详情由 `loadDetail(link)` 提供。
- `loadDetail` 只接收 link **字符串**，收不到参数对象；找不到时抛错或返回 `[]`，**不要返回 `null`**。
- `subtitle` 是卡片副标题，字幕轨道用 `externalSubtitles`。剧照 `backdropPaths`，分集 `episodeItems`，推荐 `relatedItems`。
- 弹幕三段用固定 id：`searchDanmu` → `getDetail` → `getComments`（`commentId` 就是选中的 `episodeId`）。
- 资源入口必须是 `id: "loadResource"`、`functionName: "loadResource"`、`type: "stream"`；字幕入口必须是 `id: "loadSubtitle"`、`functionName: "loadSubtitle"`、`type: "subtitle"`。换了 id 的入口在 App 里不会被调用。
- 播放相关入口收到的上下文是 `id`、`type`、`seriesName`、`episodeName`、`tmdbId`、`imdbId`、`season`、`episode`、`link`、`airDate`、`runtime`；`title` 只有字幕和弹幕入口有，没有 `videoUrl`。
- TMDB 条目始终打开 App 内置详情页；带了 `link` 时 Rex 还会调用 `loadDetail(link)` 并合并结果，不需要就别给 TMDB 条目加 `link`。

## 运行时 API

模块不在浏览器或 Node 里运行：没有 `fetch`、`require`、DOM、`URLSearchParams`。只用 `Widget`：

- `Widget.http.get/post/put/delete(url, ...)` 返回 `{ data, statusCode, headers }`。状态码不在 200–299（包括 `allow_redirects: false` 时的 3xx）会**抛出异常** `HTTP 404: not found`，拿不到响应体；要容忍失败就 `try / catch`，不要写 `if (r.statusCode === 404)`，那一行永远执行不到。需要 `timeout` 或 `decodable: false` 时用 `Widget.http.request({...})`，快捷方法会忽略这两个选项。
- `Widget.tmdb.get("movie/popular", { params })` **直接返回响应体**：写 `body.results`，不是 `.data.results`。不要在模块里放 TMDB key。
- `Widget.html.load(html)` 返回 Cheerio 的 `$`。
- `Widget.storage`（本模块，同步）和 `Widget.sharedCache`（跨模块，带命名空间）。不要依赖上一次调用留下的全局变量。
- `Widget.alert(...)`（原生提示/确认框，返回 `{ confirmed, cancelled }`）与 `Widget.openWebView(...)`（打开系统 Safari / 默认浏览器 / tvOS 局域网扫码页并自动附带 `callback`，不读取 Cookie），两者仅在全局设置操作或回调动作中可用（引擎 `0.1.0`）。
- `console.log` 输出会出现在测试页、本地脚本的 `logs` 和 App 的模块调试台里；模块正常运行时，除非打开了 JS 调试日志，App 不记录。

## 交付前检查

- `validate.mjs` 和每个入口的 `run-module.mjs` 都没有 `error` 级问题；`warning` 逐条确认是否需要处理。
- 至少检查一次 `calls`：URL、页码、关键词、语言是否按预期传递。
- 翻页：`page` 参数第 2 页结果和第 1 页不同。
- 空结果、网络失败时给出可读的错误信息（`throw new Error("...")`），不要返回 `null` 或静默返回错误结构。
- 告诉用户：在 https://modules.rexnow.app 粘贴源码做最终检查，再在 Rex App 中导入试用。
