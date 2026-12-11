# RexNow Community Skills

自动同步官方 RexNow Agent Skills 压缩包，并按 [skills.sh](https://skills.sh/) 规范托管在 GitHub，方便直接作为插件或通过 `npx skills` 一键安装和更新，无需每次手动重新下载 ZIP。

## 包含的 Skills

| Skill | 说明 | 上游来源 |
| --- | --- | --- |
| [`rex-modules`](skills/rex-modules/SKILL.md) | 编写、修改和测试 Rex 单文件 JavaScript 模块（片单、搜索源、弹幕源等） | [rex-modules.zip](https://modules.rexnow.app/skill/rex-modules.zip) |
| [`rex-home-widget`](skills/rex-home-widget/SKILL.md) | 创建或修改 Rex 首页 HTML 展示模块 | [rex-home-widget-author-kit.zip](https://rexnow.tv/widgets/downloads/rex-home-widget-author-kit.zip) |

## 安装

仓库本身就是一个插件（名称 `rexnow`，包含全部 skills），也是一个插件市场（名称 `rexnow-community`）。每个 Agent 需要单独安装，点开对应的 Agent 查看命令。

<details>
<summary><b>Claude Code</b></summary>

```bash
claude plugin marketplace add rexnow-community/skills
claude plugin install rexnow@rexnow-community
```

会话内也可以用：

```text
/plugin marketplace add rexnow-community/skills
/plugin install rexnow@rexnow-community
```

更新：

```bash
claude plugin update rexnow@rexnow-community
```

</details>

<details>
<summary><b>Codex</b></summary>

```bash
codex plugin marketplace add rexnow-community/skills
codex plugin add rexnow@rexnow-community
```

也可以在会话中输入 `/plugins`，在 `rexnow-community` 分组下安装。

更新：

```bash
codex plugin marketplace upgrade rexnow-community
```

</details>

<details>
<summary><b>GitHub Copilot CLI</b></summary>

```bash
copilot plugin install rexnow-community/skills
```

更新：

```bash
copilot plugin update rexnow
```

</details>

<details>
<summary><b>Gemini CLI</b></summary>

```bash
gemini extensions install https://github.com/rexnow-community/skills
```

更新：

```bash
gemini extensions update rexnow
```

</details>

<details>
<summary><b>Antigravity</b>（手动更新）</summary>

```bash
agy plugin install https://github.com/rexnow-community/skills
```

重新执行同一命令即可更新。

</details>

<details>
<summary><b>Grok Build</b></summary>

```bash
grok plugin install https://github.com/rexnow-community/skills --trust
```

更新：

```bash
grok plugin update rexnow
```

</details>

<details>
<summary><b>Qwen Code</b></summary>

```bash
qwen extensions install rexnow-community/skills
```

按提示选择 `rexnow`。更新：

```bash
qwen extensions update rexnow
```

</details>

<details>
<summary><b>Factory Droid</b></summary>

```bash
droid plugin marketplace add https://github.com/rexnow-community/skills
droid plugin install rexnow@rexnow-community
```

</details>

<details>
<summary><b>Cursor</b>（手动更新）</summary>

```bash
git clone https://github.com/rexnow-community/skills ~/.cursor/plugins/local/rexnow
```

然后执行 **Developer: Reload Window**。更新：

```bash
git -C ~/.cursor/plugins/local/rexnow pull
```

</details>

<details>
<summary><b>其他 Agent，或只装单个 skill</b>（skills.sh）</summary>

通过 [skills.sh](https://skills.sh/) 安装，支持绝大多数 Agent：

```bash
# 查看仓库内可用的 skills
npx skills add rexnow-community/skills --list

# 安装全部 skills（交互式选择目标 Agent）
npx skills add rexnow-community/skills

# 仅安装指定 skill
npx skills add rexnow-community/skills --skill rex-modules
npx skills add rexnow-community/skills --skill rex-home-widget

# 全局安装（-g）
npx skills add rexnow-community/skills -g

# 检查并更新已安装的 skills
npx skills check
npx skills update
```

</details>

### 插件配置文件

- [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json)：Claude Code 插件市场（Copilot CLI、Qwen Code、Factory Droid 也读取它）
- [`.agents/plugins/marketplace.json`](.agents/plugins/marketplace.json)：Codex 插件市场
- [`plugin.json`](plugin.json)：[Agent Plugins](https://agent-plugins.org/) 标准清单，Codex / Copilot CLI / Antigravity / Grok Build / Cursor 通用
- [`gemini-extension.json`](gemini-extension.json)：Gemini CLI 扩展清单

各家都从 `skills/<name>/SKILL.md` 自动发现 skills，新增上游 skill 源后无需改动上述文件。

## 自动同步机制

- 同步配置位于 [`sources.json`](sources.json)，记录上游 ZIP 地址与 skill 名称。
- GitHub Actions 工作流 [`.github/workflows/sync-skills.yml`](.github/workflows/sync-skills.yml) 每 6 小时自动执行一次（也支持在 Actions 页面点击 **Run workflow** 手动触发）。
- 同步脚本 [`scripts/sync_skills.py`](scripts/sync_skills.py) 仅使用 Python 3 标准库，执行以下操作：
  1. 下载上游 ZIP（带重试和大小限制）；
  2. 安全解压（过滤 `__MACOSX` / `.DS_Store`，拦截路径穿越和软链接）；
  3. 校验 `SKILL.md` frontmatter 的 `name` 与 `description`；
  4. 按解压后的实际文件内容计算确定性 SHA-256，**仅在内容真正变化时**更新 `skills/` 和 `sync-state.json` 并提交，避免上游重复打包产生无意义的空变更；
  5. 运行 `npx skills add . --list` 验证 `skills.sh` CLI 可正常发现全部 skills。

## 本地手动同步

```bash
# 执行同步
python3 scripts/sync_skills.py

# 仅检查上游是否有更新（不修改本地文件）
python3 scripts/sync_skills.py --dry-run
```

## 新增上游 Skill 源

在 [`sources.json`](sources.json) 的 `sources` 数组中添加一项即可（`name` 需与压缩包内 `SKILL.md` 的 frontmatter `name` 一致）：

```json
{
  "name": "your-skill-name",
  "url": "https://example.com/path/to/skill.zip",
  "homepage": "https://example.com/"
}
```

## 说明

本仓库仅作为上游官方 Skill 包的自动镜像与分发仓库，Skill 内容版权归原作者所有。
