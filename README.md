# RexNow Community Skills

自动同步官方 RexNow Agent Skills 压缩包，并按 [skills.sh](https://skills.sh/) 规范托管在 GitHub，方便直接通过 `npx skills` 一键安装和更新，无需每次手动重新下载 ZIP。

## 包含的 Skills

| Skill | 说明 | 上游来源 |
| --- | --- | --- |
| [`rex-modules`](skills/rex-modules/SKILL.md) | 编写、修改和测试 Rex 单文件 JavaScript 模块（片单、搜索源、弹幕源等） | [rex-modules.zip](https://modules.rexnow.app/skill/rex-modules.zip) |
| [`rex-home-widget`](skills/rex-home-widget/SKILL.md) | 创建或修改 Rex 首页 HTML 展示模块 | [rex-home-widget-author-kit.zip](https://rexnow.tv/widgets/downloads/rex-home-widget-author-kit.zip) |

## 安装与更新（skills.sh）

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

## 作为插件安装

仓库本身就是一个插件（名称 `rexnow`，包含全部 skills），同时也是一个插件市场（名称 `rexnow-community`）。上游同步后插件内容随仓库提交一起更新。

| Agent | 安装 | 更新 |
| --- | --- | --- |
| Claude Code | `claude plugin marketplace add rexnow-community/skills`<br>`claude plugin install rexnow@rexnow-community` | `claude plugin update rexnow@rexnow-community` |
| Codex | `codex plugin marketplace add rexnow-community/skills`<br>`codex plugin add rexnow@rexnow-community`（或在会话中 `/plugins` 安装） | `codex plugin marketplace upgrade rexnow-community` |
| GitHub Copilot CLI | `copilot plugin install rexnow-community/skills` | `copilot plugin update rexnow` |
| Gemini CLI | `gemini extensions install https://github.com/rexnow-community/skills` | `gemini extensions update rexnow` |
| Antigravity（`agy`） | `agy plugin install https://github.com/rexnow-community/skills` | 重新执行安装命令 |
| Cursor | `git clone https://github.com/rexnow-community/skills ~/.cursor/plugins/local/rexnow`，然后执行 **Developer: Reload Window** | `git -C ~/.cursor/plugins/local/rexnow pull` |

Claude Code 会话内也可以用 `/plugin marketplace add rexnow-community/skills` 和 `/plugin install rexnow@rexnow-community`。

对应的配置文件：

- [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json)：Claude Code 插件市场（Copilot CLI 也可读取）
- [`.agents/plugins/marketplace.json`](.agents/plugins/marketplace.json)：Codex 插件市场
- [`plugin.json`](plugin.json)：[Agent Plugins](https://agent-plugins.org/) 标准清单，Codex / Copilot CLI / Antigravity / Cursor 通用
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
