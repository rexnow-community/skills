# 编写 Rex 模块 {#top}

> **0.0.7 开发版 · 新增音乐和听书模块**
>
> 模块作者现在可以通过 `WidgetMetadata.contentType` 声明 `music`（音乐）或 `audiobook`（听书），让支持该版本的 Rex 客户端使用对应的展示与播放体验。音乐模块可提供流派、专辑列表、歌手、专辑详情和电台的数据，页面由 Rex 呈现。
>
> [模块类型说明](#content-type) · [音乐模块示例](#music)

Rex 模块是一个独立的 JavaScript 文件：顶层声明全局对象 `WidgetMetadata` 描述模块，再用普通的顶层函数实现每个入口。Rex 读取 `WidgetMetadata` 生成首页卡片、搜索、详情和播放相关的功能，调用你的函数拿到数据。

写好后可以在[模块测试](https://modules.rexnow.app/)里直接运行：解析元数据、填写参数、查看卡片预览、字段诊断和每一次网络请求。需要保护源码时，在测试页的「加密」标签里加密后再发布。

用 Claude Code、Codex 等 AI 编程工具写模块时，可以安装 [Rex 模块 skill](https://modules.rexnow.app/skill/)：它包含本文档、示例和本地测试脚本。

## 快速开始 {#quick-start}

一个最小可用的模块：

```js
var WidgetMetadata = {
  id: "com.example.catalog",
  title: "我的片单",
  version: "1.0.0",
  requiredVersion: "0.0.1",
  description: "示例片单",
  author: "你的名字",
  modules: [
    {
      id: "popular",
      title: "热门电影",
      functionName: "loadPopular",
      params: [{ name: "page", title: "页码", type: "page" }]
    }
  ]
};

async function loadPopular(params) {
  const body = await Widget.tmdb.get("movie/popular", {
    params: { page: Number(params.page) || 1, language: "zh-CN" }
  });
  return body.results.map(m => ({
    id: m.id,
    type: "tmdb",
    mediaType: "movie",
    title: m.title,
    posterPath: m.poster_path,
    backdropPath: m.backdrop_path,
    releaseDate: m.release_date,
    rating: m.vote_average,
    description: m.overview
  }));
}
```

把它粘贴进模块测试的源码栏，左栏会列出「热门电影」入口并自动运行，右栏显示海报卡片。「诊断」标签检查返回字段是否符合 Rex 的规则，「请求与日志」列出每个请求和 `console.log` 输出。

## WidgetMetadata {#metadata}

```js
var WidgetMetadata = {
  id: "com.example.catalog", title: "我的片单", version: "1.0.0",
  requiredVersion: "0.0.1",
  description: "示例片单", author: "作者", site: "https://example.com",
  iconurl: "https://example.com/icon.png",
  detailCacheDuration: 60,
  globalParams: [{ name: "language", title: "语言", type: "language" }],
  modules: [{ id: "list", title: "列表", functionName: "loadList", params: [] }],
  search: { id: "search", title: "搜索", functionName: "search", params: [] }
};
```

| 字段 | 说明 |
|---|---|
| `id` | 必填字符串，模块的唯一标识，发布后不要再改。没有自动生成的默认值 |
| `title` / `version` | 必填字符串。修改模块后递增 `version` |
| `requiredVersion` | 必填字符串，填写模块核心功能需要的最低脚本引擎版本。仅作增强的[自定义按钮](#module-actions)可以保留原列表的最低版本 |
| `modules` | 必填数组，每一项是一个入口，见下文 |
| `contentType` | 可选，声明整个模块的内容类型，见[模块内容类型](#content-type) |
| `description` / `author` / `site` | 可选展示信息 |
| `iconurl` | 可选图标地址，也接受 `iconUrl` / `iconURL` |
| `globalParams` | 可选，模块级参数，对所有入口生效 |
| `search` | 可选，搜索入口 |
| `detailCacheDuration` | 可选，详情缓存秒数，默认 60 |
| `continuousPlay` | 可选布尔值，作为连播的默认偏好，默认 `false` |
| `i18n` | 可选，界面文案翻译，见[多语言](#i18n) |

- `WidgetMetadata` 必须是脚本执行后能读到的全局变量，用 `var WidgetMetadata = {...}` 声明即可；不要用 `module.exports` 代替。
- 未列出的字段会被忽略，例如 `icon`、`requiresWebView`、`sectionMode`、`detailFunctionName`。

## 模块内容类型 {#content-type new=0.0.7}

支持内容类型设置的 Rex 客户端从顶层的 `WidgetMetadata.contentType` 读取声明。脚本入口继续用 `modules[].type` 区分返回内容。

| `contentType` | 用途 |
|---|---|
| `video` | 电影、剧集与其他视频内容 |
| `music` | 歌曲、专辑、歌单等音乐内容 |
| `audiobook` | 有声书及其章节 |
| `shortDrama` | 短剧内容 |

省略 `contentType` 时保留「未指定」，由用户在支持的客户端选择类型。有效声明优先于用户偏好。`continuousPlay` 单独控制适用入口的默认连播偏好。

依赖内容类型的模块请设置 `requiredVersion: "0.0.7"`。例如音乐脚本可以同时声明一个 `type: "video"` 的专辑列表和一个 `type: "person"` 的歌手列表。两者的顶层 `contentType` 都来自同一个 `WidgetMetadata`。

## 入口 {#modules}

`modules` 的每一项和 `search` 使用同一种结构：

| 字段 | 说明 |
|---|---|
| `title` | 必填，入口名称 |
| `functionName` | 必填，同一文件里的顶层函数名 |
| `id` | 推荐填写稳定的字符串。缺省时用标题计算，改标题会变成另一个入口 |
| `type` | 普通媒体列表用 `video`，也是缺省值。人物横排用 `person`，资源用 `stream`，字幕用 `subtitle`，弹幕用 `danmu` |
| `params` | 参数数组，可省略 |
| `cacheDuration` | 结果缓存秒数（数字），默认 86400 |
| `subtitle` / `iconurl` | 可选展示信息 |

入口函数接收一个参数对象，返回数组或 Promise。`loadDetail(link)` 是例外，它只接收一个 link 字符串。

函数之间不要依赖上一次调用留下的全局变量：详情、搜索等调用可能在新的运行环境里执行。需要持久数据时用 [`Widget.storage`](#runtime)。

## 自定义按钮与条目菜单 {#module-actions new=0.0.9}

引擎 `0.0.9` 支持两种自定义操作。每个操作都填写稳定的 `id`、显示给用户的 `title` 和同一脚本里的顶层函数名 `functionName`。用户点选操作时，Rex 才调用该函数。

| 想把按钮放在哪里 | 声明位置 | 回调收到的参数 |
|---|---|---|
| 首页「编辑分区」选中模块后，参数上方的「模块操作」 | 对应的 `WidgetMetadata.modules[]` 入口里写 `editActions` | 当前分区参数和 `actionId` |
| 长按影片或右键打开的条目菜单 | 列表函数返回的每个媒体条目里写 `actions` | 模块全局参数、`actionId` 和条目的原始 `itemId` |

下面是可复制的完整模块。在编辑分区点「刷新片单」可重新加载预览。长按《黑客帝国》选择「加入模块收藏」，下次打开菜单时会看到「取消模块收藏」。这个收藏保存在模块自己的 `Widget.storage` 里。

```js
var WidgetMetadata = {
  id: "com.example.action-list",
  title: "我的片单",
  version: "1.0.0",
  requiredVersion: "0.0.7",
  modules: [{
    id: "movies",
    title: "电影",
    functionName: "loadMovies",
    editActions: [
      { id: "refresh", title: "刷新片单", functionName: "refreshMovies" }
    ]
  }]
};

function refreshMovies() {
  return { refresh: true };
}

function loadMovies() {
  const id = 603;
  const saved = Widget.storage.get("favorite:" + id) === "1";
  return [{
    id, type: "tmdb", mediaType: "movie", title: "黑客帝国",
    actions: [{
      id: "favorite",
      title: saved ? "取消模块收藏" : "加入模块收藏",
      functionName: "toggleFavorite"
    }]
  }];
}

function toggleFavorite({ itemId }) {
  const key = "favorite:" + itemId;
  if (Widget.storage.get(key) === "1") {
    Widget.storage.remove(key);
    return { message: "已取消模块收藏", refresh: true };
  }
  Widget.storage.set(key, "1");
  return { message: "已加入模块收藏", refresh: true };
}
```

回调参数的值都是字符串。上例点击影片菜单时，`actionId` 是 `"favorite"`，`itemId` 是 `"603"`。编辑页按钮标题可以放进 `WidgetMetadata.i18n`，条目菜单直接显示脚本返回的标题。

回调支持 `async`。`message` 用于显示提示，`refresh: true` 请求刷新相关预览或列表，让 Rex 重新读取数据和菜单标题。两个字段都可省略。编辑分区的配置仍由用户在编辑页保存。

**最低版本**按模块用途填写。上例的片单在引擎 `0.0.7` 也能浏览，因此保留 `requiredVersion: "0.0.7"`；如果核心流程必须点击按钮才能完成，填写 `"0.0.9"`。在支持按钮的 Rex 客户端中分别点一次编辑页和条目菜单，检查回调效果。

## 参数 {#params}

每个参数必填 `name`、`title`、`type`，可选 `value`、`description`、`placeholders`、`enumOptions`、`belongTo`、`startPage`。

`value`、`enumOptions` 和 `placeholders` 里的 `value` 都必须是**字符串**，数字也要写成 `"1"`。`startPage` 是整数。

| type | 用途与默认值 |
|---|---|
| `input` | 文本输入；默认取第一个 `placeholders` 的 value |
| `enumeration` | 单选；默认取第一个 `enumOptions` 的 value |
| `count` | 数量，默认 `"0"` |
| `page` | 页码，默认 `"1"`；`startPage: 0` 时从 0 开始 |
| `offset` | 偏移量，默认 `"0"` |
| `constant` | 固定值，需要显式写 `value` |
| `language` | 由 App 注入当前语言，例如 `zh-CN` |
| `timezone` | 由 App 注入时区，例如 `Asia/Shanghai` |
| `folder` | 文件夹，默认 `"-1"` |
| `userId` / `configId` | 由 App 注入 |

```js
params: [
  { name: "sort", title: "排序", type: "enumeration",
    enumOptions: [{ title: "热门", value: "popular" }, { title: "评分", value: "top_rated" }] },
  { name: "keyword", title: "关键词", type: "input",
    placeholders: [{ title: "示例", value: "科幻" }],
    belongTo: { paramName: "sort", value: ["popular"] } }
]
```

`belongTo` 控制参数何时显示：`{ paramName, value: [...] }`，也可以是这种对象的数组，全部满足才显示。

函数实际收到的参数按以下规则组合：

1. 从调用方传入的值开始；用户保存过的全局参数覆盖同名值（包括空字符串）。
2. 依次按 `globalParams`、入口 `params` 补上未填写参数的默认值。
3. 被 `belongTo` 隐藏的参数不会补默认值，但已经显式保存的值仍会传入。
4. `language`、`timezone`、`userId`、`configId` 只有声明了对应类型的参数才会注入。
5. `page` / `offset` 没有显式值时由 App 按翻页位置提供。

所有参数值都是字符串，数值计算前先用 `Number(...)` 转换。

## 返回数据 {#items}

列表和搜索返回条目数组，详情返回单个条目或数组：

```js
{
  id: 550, type: "tmdb", mediaType: "movie",
  title: "片名", subtitle: "卡片副标题",
  posterPath: "/poster.jpg", backdropPath: "/backdrop.jpg",
  description: "简介", releaseDate: "2026-01-01", rating: 8.4
}
```

- **必填**：`id`（字符串或整数）和 `type`（字符串）。人物条目可以只写 `mediaType: "person"`。
- **TMDB 条目**：`type: "tmdb"` 加数字 `id` 和 `mediaType: "movie" | "tv"`，图片直接用 TMDB 的原始路径（`/xxx.jpg`）。App 会打开内置的 TMDB 详情页。
- **自有条目**：`type: "url"`，配合稳定的 `id` 和 `link`，详情由你的 `loadDetail` 提供，见[详情](#detail)。
- `title` 可以缺省，但卡片没有标题，应当填写。`subtitle` 是卡片副标题，不是字幕。
- `rating` 接受数字或数字字符串；`duration`、`coverRatio` 是数字，`episode` 是整数。
- `customHeaders`（别名 `headers`）是字符串字典，播放和加载图片时附带。

常用字段：

| 分类 | 字段 |
|---|---|
| 图片 | `posterPath`、`coverUrl`、`coverRatio`、`backdropPath`、`backdropPaths`、`detailPoster` |
| 信息 | `title`、`subtitle`、`description`、`releaseDate`、`mediaType`、`rating`、`genreTitle`、`genreItems`、`peoples`、`language` |
| 播放 | `videoUrl`、`duration`、`durationText`、`previewUrl`、`trailers`、`playerType`、`customHeaders`、`externalSubtitles` |
| 剧集与关联 | `season`、`episode`、`episodeItems`、`childItems`、`relatedItems`、`link` |

- `trailers` 推荐 `[{ coverUrl, videoUrl }]`。
- `genreItems` 推荐 `[{ id: "18", title: "剧情" }]`。
- `peoples` 推荐 `[{ id, title, avatar, role }]`。

字段类型写错时，整组数据可能被丢弃。「诊断」标签会标出这些问题。

## 详情 {#detail}

自有条目使用 `type: "url"` 和 `link`，并在文件里声明顶层函数 `loadDetail(link)`：

```js
async function loadDetail(link) {
  const id = /^example:(\d+)$/.exec(link)?.[1];
  if (!id) throw new Error("无法识别的详情链接");
  const r = await Widget.http.get("https://api.example.com/items/" + id);
  return {
    id: "example:" + id, type: "url", link,
    title: r.data.name, description: r.data.summary,
    backdropPaths: r.data.stills,
    episodeItems: r.data.episodes.map(e => ({ id: e.id, type: "url", title: e.name, episode: e.no, videoUrl: e.url }))
  };
}
```

- 函数名固定为 `loadDetail`，只接收 link 字符串，不会收到参数对象。
- 剧照用 `backdropPaths`，分集用 `episodeItems`，相关推荐用 `relatedItems`。
- 无法识别的 link 抛出有意义的错误。**不要返回 `null`**；没有结果时返回 `[]`。
- TMDB 条目始终打开 App 内置的详情页。如果条目还带了 `link`，Rex 也会调用 `loadDetail(link)`，把返回内容合并进这个详情页；不需要补充内容时，不要给 TMDB 条目加 `link`。

在模块测试里点任意 `type: "url"` 的卡片，就会调用 `loadDetail` 并显示详情。

## 搜索 {#search}

在 `WidgetMetadata` 顶层声明 `search`（不是 `type: "search"` 的入口）：

```js
search: { id: "search", title: "搜索", functionName: "search",
  params: [{ name: "page", title: "页码", type: "page" }] }

async function search(params) {
  const body = await Widget.tmdb.get("search/movie", { params: { query: params.keyword, page: Number(params.page) || 1 } });
  return body.results.map(toItem);
}
```

App 把用户输入的关键词放在 `params.keyword`，返回值和列表一样是条目数组。

## 音乐模块与原生页面 {#music new=0.0.7}

将 `WidgetMetadata.contentType` 设为 `"music"`，最低引擎版本填 `"0.0.7"`。模块用自己的列表组织首页。支持这些入口的 Rex 开发版会按条目类型打开音乐浏览页、专辑详情或播放器。

[下载音乐模块 Demo v1.3.0](https://modules.rexnow.app/examples/music-demo.js){download}，或在[模块测试](https://modules.rexnow.app/)选择「音乐目录与电台」。示例数据可离线运行，封面和试听音频使用网络地址。

### 页面和入口 {#music-pages new=0.0.7}

| 返回条目 | 模块提供的数据 | Rex 打开的页面 |
|---|---|---|
| `mediaType: "genre"` | 声明 `id: "musicGenres"`、`type: "video"`。未传 `genreId` 时返回流派目录。传入 `genreId` 后按 `section` 返回 `albums`、`songs` 或 `artists` | 流派页和唱片机 |
| `mediaType: "albumList"` | 提供稳定 `link`，在 `loadDetail(link)` 的 `childItems` 返回专辑条目 | 方封面专辑列表 |
| `type: "person"` | 声明 `id: "musicArtists"`、`type: "person"`。传入 `peopleId` 后支持 `profile`、`albums`、`songs` 和 `artists` | 歌手资料、专辑、歌曲及相似歌手 |
| `mediaType: "album"` | `loadDetail(link)` 返回曲目，可在 `relatedItems` 返回推荐专辑，并通过 `albumMotionArtwork` 提供动态封面的 HTTP(S) 视频地址 | 专辑详情。动态封面和推荐专辑由 iOS 专辑详情消费 |
| `mediaType: "radio"` | 声明 `id: "musicRadios"`、`type: "video"`。未传 `radioId` 时返回电台目录。传入 `radioId` 后用 `section: "songs"` 返回起播顺序，可另提供 `albums` 和 `artists` | 电台页和唱片机 |
| `mediaType: "playlist"` | `loadDetail(link)` 返回歌曲 | 按曲序开始播放 |

流派和电台的查询标识优先取条目的 `link`，缺省取 `id`。各分区独立分页，在入口参数声明 `page` 或 `offset`，末页、未知 ID 以及未提供的分区返回 `[]`。专辑、歌曲、流派、电台和歌单可使用 `type: "url"`，自有歌手使用 `type: "person"`。

### 曲目与旧模块兼容 {#music-formats new=0.0.7}

专辑和歌单详情可在 `tracks` 返回完整曲目，数组顺序就是播放顺序，曲目可省略 `season` 与 `episode`。旧模块可继续返回 `episodeItems`，保留现有的 `id`、`link`、`season`、`episode` 与顺序。支持新版结构的客户端优先采用有效的 `tracks`，缺失或无法解码时回退到 `episodeItems`。`tracks: []` 表示空曲目列表。由多张专辑组成的集合使用 `albumList` 和 `childItems`。

每首歌可提供 `videoUrl`，也可通过稳定的 `link` 让模块解析播放地址。同一首歌在不同列表中使用同一个 ID。

### 歌手署名与搜索 {#music-artist-preview new=0.0.7}

专辑和歌曲的 `peoples` 用 `id` 与 `title` 提供署名，可加 `avatar` 和 `role`。合作歌曲提供多个署名。署名 ID 和首页、搜索、歌手查询使用同一个曲库 ID。

`musicArtists` 未收到 `peopleId` 时返回歌手目录。传 `peopleId` 和 `section: "profile"` 返回该歌手的一项数组，可提供 `title`、`avatar`、`description`。其他分区返回对应的专辑、歌曲或相似歌手数组。收到 `peopleId` 且缺省 `section` 时，可继续返回旧版的人物作品列表。

`search(params)` 读取 `params.keyword`。音乐结果可混合返回 `mediaType: "album"`、`"song"`、`"playlist"` 与 `type: "person"` 的歌手。面向需要旧结构的客户端时，可保留原有的普通媒体搜索数组。

### 在测试器里验证 {#music-demo}

| 操作 | 可验证的数据 |
|---|---|
| 搜索「林晨」 | 专辑、歌手、歌曲分组 |
| 流派填 `genreId = indie` | 切换专辑、歌曲、歌手分区 |
| 电台填 `radioId = night-radio`，选择「歌曲」 | 曲序为《灯塔》 → 《潮汐》 |
| 歌手填 `peopleId = artist-aurora` | 切换资料、专辑、歌曲、相似歌手 |
| 点击「海岸精选专辑」或「夜航歌单」 | 分别检查 `childItems` 与按曲序返回的 `tracks` |
| 分别点开两种格式的《海岸线》 | 对照 `episodeItems` 与 `tracks` |

测试器可检查字段和返回顺序。原生页面与起播效果在支持上述入口的 Rex 开发版中验收。

## 资源与字幕 {#playback}

资源入口必须写成 `id: "loadResource"`、`functionName: "loadResource"`、`type: "stream"`：App 按 `type` 发现资源模块，再按 id / 函数名 `loadResource` 调用。只写 `type: "stream"` 而换了 id 和函数名的入口不会被调用。入口返回播放线路：

```js
[{ name: "线路 1", url: "https://example.com/video.m3u8", description: "1080P",
   customHeaders: { Referer: "https://example.com" }, playerType: "system" }]
```

- `name` 和 `url` 都要填写。
- `playerType` 是播放器偏好：`system` 优先系统播放器，`app` 优先软件解码，留空自动选择。最终仍由设备能力决定。
- 条目里的外挂字幕用 `externalSubtitles`：`[{ url, title, language, isDefault, customHeaders }]`。

独立字幕入口同样必须写成 `id: "loadSubtitle"`、`functionName: "loadSubtitle"`、`type: "subtitle"`，返回：

```js
[{ url: "https://example.com/zh.srt", title: "简体中文", lang: "zh-CN", customHeaders: {} }]
```

注意字幕用 `title` / `lang`，不是资源的 `name` / `language`。

资源入口在详情页列出资源和播放时调用，字幕、弹幕入口在播放时调用。App 会传入当前影片的上下文，所有值都是字符串，拿不到的字段不传：

| 参数 | 含义 |
|---|---|
| `id` | 条目的原始 ID（模块自己的 `id`，TMDB 条目为 TMDB 编号） |
| `type` | `movie`、`tv` 或 `other` |
| `seriesName` | 剧名（电影为片名） |
| `episodeName` | 分集名 |
| `tmdbId` / `imdbId` | 影片 ID |
| `season` / `episode` | 季、集 |
| `link` | 条目的 `link` |
| `airDate` | 播出日期 |
| `runtime` | 时长（秒） |
| `title` | 搜索用的片名，**只有字幕和弹幕入口**会收到 |

弹幕入口另外会收到 `animeId`、`commentId`、`segmentTime`，见下文。模块测试会为这类入口补上同样的字段，手动填写后即可运行。

## 弹幕 {#danmu}

弹幕由三个 `type: "danmu"` 的入口组成，用固定的 `id` 识别（函数名可以自定）：

| id | 输入 | 返回 |
|---|---|---|
| `searchDanmu` | 播放上下文（title、seriesName、season、episode 等） | `{ animes: [{ animeId: "a1", animeTitle: "片名" }] }` |
| `getDetail` | `animeId` 和播放上下文 | `[{ episodeId: "e1", episodeTitle: "第 1 集", episodeNumber: "1" }]` |
| `getComments` | `commentId`（即选中的 `episodeId`）和播放上下文 | `{ comments: [{ p: "1.0,1,16777215", m: "弹幕内容" }] }` |

- 番剧 ID 优先用 `bangumiId`，其次 `animeId`。分集 ID 用字符串或整数，不要传列表下标。
- 弹幕也可以返回 `[{ p, m }]` 数组、`{ danmuku: [[时间, 位置, 颜色, "", 文本]] }` 或 XML 文本。
- 按时间分段加载弹幕时，入口 id 为 `getCommentsWithSegmentTime`，参数里有 `segmentTime`。

模块测试会依次运行三步：先搜索，取第一个番剧加载分集，再按「集数」匹配分集（没有匹配就取第一集），最后加载弹幕。每一步都可以点选别的结果重新加载。

## 运行时 API {#runtime}

模块运行在 Rex 的脚本环境里，不是浏览器也不是 Node：没有 `fetch`、`require`、DOM 或文件系统。网络、存储和 HTML 解析都通过 `Widget` 完成。

```js
// HTTP：返回 { data, statusCode, headers }
const r = await Widget.http.get(url, { params: { page: 1 }, headers: { Accept: "application/json" } });
const list = r.data;                       // JSON 会自动解析；状态码字段是 statusCode，不是 status
await Widget.http.post(url, { keyword: "例子" }, { headers: {} });
await Widget.http.request({ url, method: "GET", timeout: 8, decodable: false });

// TMDB：直接返回响应体，没有 .data 这一层
const body = await Widget.tmdb.get("movie/popular", { params: { language: "zh-CN" } });
const items = body.results;

// HTML 解析（Cheerio）
const $ = Widget.html.load("<h1>片名</h1>");
const title = $("h1").text();

// 本模块的持久存储（同步）
Widget.storage.set("key", { value: 1 });
Widget.storage.get("key"); Widget.storage.remove("key"); Widget.storage.keys(); Widget.storage.clear();

// 跨模块共享缓存（需指定命名空间）
Widget.sharedCache.set("my-namespace", "key", { value: 1 });
Widget.sharedCache.get("my-namespace", "key");

console.log("调试信息", { title });
```

**HTTP**

状态码不在 200–299 时请求会**抛出异常**，错误信息形如 `HTTP 404: not found`，拿不到响应体；网络错误同样抛出。需要容忍失败时用 `try / catch`：

```js
let r;
try { r = await Widget.http.get(url); }
catch (e) { if (String(e.message).startsWith("HTTP 404")) return []; throw e; }
```

- 默认跟随重定向。设置 `allow_redirects: false` 后，3xx 响应同样会抛出异常。
- 超时默认 20 秒（范围 3–40 秒）。只有 `Widget.http.request` 能设置 `timeout` 和 `decodable: false`，`get` / `post` 等快捷方法会忽略这两个选项。
- `post` / `put` 没有请求体时，`params` 以表单提交；有请求体时 `params` 加在网址上。请求体可以是字符串或对象（对象以 JSON 发送）。其他方法（如 PATCH）用 `Widget.http.request({ url, method: "PATCH", ... })`。
- 超过 JavaScript 安全整数范围的 JSON 整数会转成字符串。

**TMDB**

- `Widget.tmdb.get` 由 Rex 代为请求 TMDB，模块里不要放 API key。
- 路径写 `movie/popular` 这种形式。

**存储与日志**

- `storage` 按模块隔离；`sharedCache` 用于多个模块之间共享数据，没有自动过期。
- `console.log` / `info` / `warn` / `error` 会出现在测试页的「请求与日志」和 App 的模块调试台里；模块正常运行时，除非打开了 JS 调试日志，App 不记录这些输出。

## 多语言 {#i18n}

在元数据里加 `i18n` 词典，键是原文，值是译文：

```js
var WidgetMetadata = {
  title: "我的片单",
  i18n: {
    en: { "我的片单": "My List", "热门电影": "Popular", "排序": "Sort" },
    "zh-Hant": { "我的片单": "我的片單" }
  },
  // ...
};
```

- 只翻译展示文字：标题、描述、参数标题、选项标题、占位提示。不要翻译 `id`、`functionName`、参数 `name` / `value`、网址或返回的数据。
- App 按完整语言代码 → 文字体系（如 `zh-TW` → `zh-Hant`）→ 基础语言 → 原文的顺序查找，大小写和 `_` / `-` 不敏感。
- 只加词典不需要提高 `requiredVersion`。在代码里调用 `Widget.i18n("文案")` 需要 `requiredVersion: "0.0.6"`。修改词典后递增 `version`。

## 测试与发布 {#publish}

1. 在[模块测试](https://modules.rexnow.app/)粘贴、拖入或从链接导入源码。解析成功后左栏列出所有入口。
2. 选择入口、填写参数。默认改参数后自动运行，也可以按 ⌘↵ 运行。
3. 检查结果：
   - 「预览」看卡片效果，点卡片测试详情。
   - 「诊断」看字段问题。
   - 「返回数据」看原始 JSON。
   - 「请求与日志」看每个请求的状态码、耗时和 `console` 输出。
4. 需要保护源码时，打开「加密」标签加密后下载。源码会发送到 Rex 服务混淆和加密，请保留原始文件；加密后的模块只能在 Rex 中使用，测试页无法再运行。
5. 把模块文件发布到你自己的地址，或在 Rex 中直接导入文件。

测试页的网络请求经过代理转发：不能访问内网地址，也不会转发 Cookie。播放、缓存和原生页面不在测试页模拟，最终效果以 App 为准。

## 常见错误 {#mistakes}

- `Widget.tmdb.get(...).data.results`：TMDB 直接返回响应体，应写 `.results`。只有 HTTP 有 `.data`。
- 用 `r.status` 判断请求结果：应为 `r.statusCode`。
- `enumOptions` / `value` 写成数字：一律写字符串。
- `loadDetail(params)`：详情函数只接收 link 字符串，也收不到全局参数。
- `loadDetail` 找不到时返回 `null`：返回 `[]` 或抛出错误。
- 把 `subtitle` 当字幕轨道：字幕轨道用 `externalSubtitles`。
- 依赖上一次调用留下的全局变量：需要保留的数据放进 `Widget.storage`。
- 在模块里用 `fetch`、`require` 或 DOM：改用 `Widget.http`、`Widget.html`。
