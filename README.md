# 发现好插件 · DSH Plugin Finder

[![npm version](https://img.shields.io/npm/v/@oxmumu3/dsh-plugin-finder?color=2563eb&label=npm)](https://www.npmjs.com/package/@oxmumu3/dsh-plugin-finder)
[![npm downloads](https://img.shields.io/npm/dm/@oxmumu3/dsh-plugin-finder?color=059669&label=downloads)](https://www.npmjs.com/package/@oxmumu3/dsh-plugin-finder)
[![GitHub stars](https://img.shields.io/github/stars/oxmumu3/dsh-plugin-finder?style=flat&color=f59e0b)](https://github.com/oxmumu3/dsh-plugin-finder/stargazers)
[![License: MIT](https://img.shields.io/badge/license-MIT-64748b)](LICENSE)
![DSH 0.2.1 - 0.2.3](https://img.shields.io/badge/DeepSeek_Harness-0.2.1--0.2.3-1e293b)

> [更新日志 / Releases](https://github.com/oxmumu3/dsh-plugin-finder/releases) · [问题反馈 / Issues](https://github.com/oxmumu3/dsh-plugin-finder/issues) · [官方市场源 `index.json`](https://raw.githubusercontent.com/oxmumu3/dsh-plugin-finder/main/index.json)

**你说想做什么，它先找现成的；不够的，再帮你补齐，最后接回原任务。**

不用先逛 11,900+ 个插件目录，也不用先学会写插件。

作者：牛村木木山 · MIT · 社区开源项目，非 DeepSeek 官方产品。

## 界面预览

![发现好插件首页日常视图（亮色）](https://raw.githubusercontent.com/oxmumu3/dsh-plugin-finder/main/.github/images/home-light.png)

<details>
<summary>查看更多截图：混合拼装解法卡 & 暗色首屏</summary>

![现有能力拼装与缺口补齐混合解法卡](https://raw.githubusercontent.com/oxmumu3/dsh-plugin-finder/main/.github/images/plan-hybrid.png)

![发现好插件首次使用暗色首屏](https://raw.githubusercontent.com/oxmumu3/dsh-plugin-finder/main/.github/images/home-dark.png)

</details>

## Acknowledgments & Design Inspiration

本项目的「已装插件与智能更新」交互与安全护栏设计，在零源码复制、独立洁净室实现的前提下，吸收了 DeepSeek Harness 开源社区以下项目的机制灵感与工程实践思考：

- [darkings/dsh-plugin-update-center](https://github.com/darkings/dsh-plugin-update-center)（MIT）：活跃会话避让队列、自更新隔离、启动关键组件提示与 Host 级待重启状态语义；
- [zuwenyin/dsh-plugin-upgrader](https://github.com/zuwenyin/dsh-plugin-upgrader)（MIT）：版本历史与一键回退心智；
- [createjy/dsh-plugin-update-entry](https://github.com/createjy/dsh-plugin-update-entry)（MIT）：直接在列表层展示发布说明的轻量交互；
- [awesome-dsh-plugin/awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)（CC0-1.0）：社区插件目录与更新信息生态基础设施。

## 不用读插件目录

三个真实会遇到的场景：

- **每周一早上要一份项目周报。** Finder 先看你已装的能力能不能直接拼出来；缺一块，只为那一块找或补插件。
- **文章写完了，想配一套封面和卡片。** 现成的设计类插件能覆盖就直接用，不重复造。
- **想读一批论文并整理提纲。** 文献库、翻译、笔记如果已有合适组合，就保留组合，只补缺的环节。

它把「理解需求 → 核对现成能力 → 组合 → 补缺口 → 接回原任务」放在同一个工作区。能用现成的直接用；只覆盖一部分，就保留现成部分，只为缺失部分创建插件。

## 三步

1. 在 DeepSeek Harness 新建会话，点顶部「标准模式」下拉，切到「创造模式」。
2. 复制下面这句话发给 Agent，弹出授权时点「允许」：
```text
请通过插件管理器，从 npm 官方源安装并启用 @oxmumu3/dsh-plugin-finder@latest。完成后请核对版本和启用状态，再带我打开左侧「发现好插件」。
```
（也可以在「插件 -> 添加插件」直接填入 `@oxmumu3/dsh-plugin-finder@latest` 安装并启用。）
3. **说与用。** 点「帮我找方案」，用一句话说目标、约束和想要的产出；要调整就继续补一句，原输入和旧方案都会保留。现成的可直接安装；缺的补齐后接回原任务，执行回复、审批和文件预览留在当前页面。

开源仓库与图文说明（觉得有帮助欢迎点个 Star）：
<https://github.com/oxmumu3/dsh-plugin-finder>

## 它会做什么

- **先核对再动手。** 查来源、包身份、固定版本、兼容声明；来源核对不了、审批没完成、状态未知时，不冒充已安装、不提前执行。
- **组合优先。** 单个插件合适就一个；需要组合时保留 2–4 个现成插件；混合方案明确每个缺口和原因。
- **装完再跑。** 通过官方管理器完成安装与启用，确认实际加载后才开始执行；不需要你再去插件管理器点一遍。
- **回到原任务。** 方案不是终点，执行结果和可读的文件预览回到当前工作区。

## 它不会做什么

- **不把方案当成已安装。** 「计划复用」和「待补齐」描述的是计划，不是成功证明。
- **不把一轮结束当成需求完成。** 宿主一轮结束只表示运行结束；文件、安装状态和你是否满意要分别看。
- **不在缺信息时硬猜。** 真正缺少关键输入或权限时才请你判断；模型返回的结构不合格时先在同一需求内校对一次，仍不行就停下，不降低来源标准。
- **不替你扩大范围。** 任务绑定当前工作区；插件安装作用于当前 profile，不是独立沙箱。

## 在普通对话里也能用

你不需要先打开 Finder 再讲一遍背景。直接向标准 Agent 交代原任务，能力不够时它按需调用 Finder 核对、安装或补齐，再回原会话执行。边界见[主 Agent 说明](docs/agent-entry.md)。

## 在创造模式里自动带上经验

装上后，DSH 官方创造模式的会话会自动按更省 Token 的顺序做：先用 Finder 查有没有现成插件，再用三五句话对齐设计，第一版只跑通不白屏的空架子，改完说清该刷新还是该重启，同一个问题卡 3 轮就停下总结。这段提示只加给创造模式会话，普通会话不受影响。

- 说「记入插件经验：……」，经验会存进 Finder，之后新开的创造模式会话都能读到。
- 输入框上方附着轻量毛玻璃「创造向导」条（查现成 → 定设计 → 空架子 → 加功能 → 验证）：老项目或直奔主题的步骤自动标为「免走」，按当前进度提供可点击提问胶囊（安全追加到输入框，不会覆盖草稿或自动发送），普通聊天首轮后自动退场。
- 点浮条右侧 `×` 只收起当前会话的前端浮条，后台省 Token 规矩继续生效；完全不需要时，可在展开面板点「全局关闭」或在 Finder 底部「创造模式经验」里一并停用。

## 精选、插件商店与已装插件智能更新

首页保留一个需求输入、同屏一张建议，右侧积木阵实时亮出已装插件的版本状态（蓝色=有新版可直升、橙色=本地 `.tgz` 切源或需留意、绿色=刚刚更新），下面是精选和六类插件商店：

- **默认后台感知 + 手动一键/批量更新**：定时静默扫描新版并附带公开更新说明（支持按需「✨ 帮我划重点」），支持勾选一键批量串行更新、忽略指定版本与一键回退旧版；
- **全来源打通 + 详情页就地升级**：本地 `.tgz` 安装的公开插件可确认后一键切回 npm 官方源升级，商店/精选详情页已装旧版可直接就地升级；
- **可选空闲自动静默更新（带四道安全护栏）**：默认关闭，开启后可限定信任名单与仅升 Patch/Minor 小版本，自动避让活跃会话、跳过 `immediately` 启动关键组件与自身更新，绝不擅自强杀重启宿主。

浏览插件时先看用途、作者、版本和前提，再决定装不装；浏览、版本核对与安装本身不调用模型。社区目录沿用六类基线快照（当前 11,979 条），并支持宿主后台每 24 小时静默热更新且保留本机离线兜底快照，这是已记录的目录规模，不是实时活跃插件数，也不是运行质量认证。

## 版本与兼容

`@oxmumu3/dsh-plugin-finder@latest`（当前已验证版本以 npm 与 [GitHub Releases](https://github.com/oxmumu3/dsh-plugin-finder/releases) 为准）支持官方 Harness `0.2.1-rc.5`、`0.2.2-rc.1`、`0.2.2-rc.2`、`0.2.2-rc.3`、`0.2.2-rc.4`、`0.2.2-rc.5`、`0.2.3-alpha.2` 和 `0.2.3-alpha.3`，插件的 Node 范围为 `^22.19.0 || >=24.0.0`。请使用各官方宿主发行版所配套的 SDK 和 Node。当前兼容范围以[安装说明](docs/install.md)为准。

本仓库根目录同时提供官方 `format: 1` 插件市场索引 `index.json`，可在 DSH `0.2.3+`「插件 → 发现」中直接订阅 `https://raw.githubusercontent.com/oxmumu3/dsh-plugin-finder/main/index.json`（或仓库地址 `https://github.com/oxmumu3/dsh-plugin-finder`）。

Finder 沿用宿主配置的模型与账户，无需另填模型 Key；理解需求、检索、补齐和执行会使用相应额度。第三方插件可能另有服务、授权与费用。

## 数据与边界

需求、方案修订、原生草稿、反馈和执行关联保存在本机；查询词会用于外部检索，需求与候选资料会交给宿主配置的模型。集中摘要回传默认关闭，与机会发现的资料授权是两件事；明确同意后只处理后续新操作，不批量补传旧历史。完整范围见[数据回传说明](docs/data-sharing.md)。

## 文档与开发

[安装说明](docs/install.md) · [当前工作区流程](docs/workspace-flow-preview.md) · [主 Agent 调用](docs/agent-entry.md) · [版本记录](CHANGELOG.md) · [历史验证](docs/verification.md) · [反馈](https://github.com/oxmumu3/dsh-plugin-finder/issues)

源码开发：`npm ci --ignore-scripts --legacy-peer-deps`、`npm test`、`npm run build`。安装包包含预构建客户端，SDK 由宿主提供；源码、候选构建、公开发布与市场索引同步分别记录。

作者：牛村木木山。代码归属 [oxmumu3/dsh-plugin-finder](https://github.com/oxmumu3/dsh-plugin-finder)，[MIT License](LICENSE)。

---

## 反馈、更新与牛村木木山 DSH 生态（@oxmumu3）

- **觉得有帮助欢迎点个 Star**：[oxmumu3/dsh-plugin-finder](https://github.com/oxmumu3/dsh-plugin-finder)
- **发布记录 / 更新日志**：[GitHub Releases](https://github.com/oxmumu3/dsh-plugin-finder/releases)
- **Bug 反馈与功能建议**：[GitHub Issues](https://github.com/oxmumu3/dsh-plugin-finder/issues)

<details>
<summary>牛村木木山 DSH 插件生态一览（@oxmumu3）</summary>

| 项目 | 定位 | 仓库 |
| --- | --- | --- |
| **发现好插件** (`@oxmumu3/dsh-plugin-finder`) | 需求倒推检索、方案拼装与创造模式补齐 | [dsh-plugin-finder](https://github.com/oxmumu3/dsh-plugin-finder) |
| **DSH Dot** (`@oxmumu3/dsh-project-companion`) | 电脑与手机微信/App 随身项目参谋 | [dsh-project-companion](https://github.com/oxmumu3/dsh-project-companion) |
| **乐乐家庭助手** (`@oxmumu3/dsh-family-assistant`) | 家庭成员隔离微信日常小助手 | [dsh-family-assistant](https://github.com/oxmumu3/dsh-family-assistant) |
| **AI 分身工作台** (`@oxmumu3/dsh-agent-twin`) | 满血隔离 AI 分身与 `/try` 体验大厅 | [ai-twin-starter](https://github.com/oxmumu3/ai-twin-starter) |
| **顺带私教** (`@oxmumu3/dsh-incidental-learn`) | 日常协作防刷屏微学习卡与技能手账 | [dsh-incidental-learn](https://github.com/oxmumu3/dsh-incidental-learn) |
| **Dot 记忆总线** (`@oxmumu3/dot-memory`) | 跨 AI 工具共享明文 Markdown 记忆库 | [dot-memory](https://github.com/oxmumu3/dot-memory) |
| **Super Agent** (`@oxmumu3/dsh-superagent`) | 智能任务拆单分诊与多 Worktree 派工 | [dsh-superagent](https://github.com/oxmumu3/dsh-superagent) |

</details>

## Acknowledgments & Design Inspiration

本项目的「已装插件与智能更新」交互与安全护栏设计，在零源码复制、独立洁净室实现的前提下，吸收了 DeepSeek Harness 开源社区以下项目的机制灵感与工程实践思考：

- [darkings/dsh-plugin-update-center](https://github.com/darkings/dsh-plugin-update-center)（MIT）：活跃会话避让队列、自更新隔离、启动关键组件提示与 Host 级待重启状态语义；
- [zuwenyin/dsh-plugin-upgrader](https://github.com/zuwenyin/dsh-plugin-upgrader)（MIT）：版本历史与一键回退心智；
- [createjy/dsh-plugin-update-entry](https://github.com/createjy/dsh-plugin-update-entry)（MIT）：直接在列表层展示发布说明的轻量交互；
- [awesome-dsh-plugin/awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)（CC0-1.0）：社区插件目录与更新信息生态基础设施。
