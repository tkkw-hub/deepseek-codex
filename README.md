# Codex 工作组

> 在 DeepSeek Harness（DSH）里，把 **DeepSeek 领队**、本机 **Codex CLI** 和 **Gemini（支持本机 Antigravity 的 Google AI Pro 模型含 Gemini 4 / Orchestrator / Claude 5.5，以及直连 Gemini API）** 放进同一个工作群聊窗口：由 DeepSeek 领队统一判断并把任务精准交接给唯一最合适的模型（避免两个模型同时干同一件任务浪费时间），Codex 负责深度编码与本地测试验证，Gemini 成员负责只读多模态/长上下文分析与架构第二意见，并全程呈现**中文思维链**。

> **English overview:** Codex Workgroup is an unofficial DeepSeek Harness plugin that puts a DeepSeek lead, the local OpenAI Codex CLI worker, and Gemini (supporting local Antigravity Google AI Pro models including Gemini 4, Orchestrator, and Claude 5.5, plus Google AI Studio API) in one sidebar room. The DeepSeek lead triages work to the single best-suited model to prevent duplicate execution, with serial Codex execution, auto-review, quota-aware resume, live Chinese thinking traces, attachments, and read-only historical-conversation handoff.

- **当前版本**：`0.6.0`（早期公开版本，行为与接口可能随 DSH 更新调整）
- **验证环境**：Windows 11、DSH `0.3.0-rc.2`、Codex Desktop 26.x、Antigravity Desktop `2.43.1`（`agy` `1.6.4`）
- **GitHub 仓库**：[tkkw-hub/deepseek-codex](https://github.com/tkkw-hub/deepseek-codex)
- **许可证**：MIT（见 [LICENSE](LICENSE)）
- **性质**：社区非官方插件，与 OpenAI、DeepSeek、Google 没有隶属或背书关系

## 为什么是三个 AI 工作组

- **领队先判断**：信息查询、总结、文案、单文件小改、简单脚本、检查数据、拆解需求等小任务由 DeepSeek 领队直接用工具完成，不消耗 Codex 的限时额度。
- **Codex 做重活**：多文件修改、需要真实运行验证的修复、长链路编码任务交给本机 Codex；它在本地工作区里运行，能看到真实文件和测试结果。
- **Gemini 双后端（本机 Antigravity + Gemini API）**：支持直接使用本机已登录 Antigravity 的 **Google AI Pro** 模型（`agy:gemini-4-neon-*`、`carbon`、`helium`、`hydrogen`、`orchestrator` 及 `claude-opus-5-5-*` / `claude-sonnet-5-5-*`），严格运行在只读沙箱与临时 `deny` 规则下，无需配置 `GEMINI_API_KEY`；同时也保留直连 Google AI Studio Gemini API 的全部模型，可随时切换（不静默回退）。
- **领队单模型分流（拒绝重复干活）**：无点名消息（含图片/文件）与导入历史对话均默认交由 DeepSeek 领队统一判断并交接给单一最合适的模型，避免两个模型同时干同一件任务浪费时间与额度。
- **自动闭环**：Codex 完成后，结果自动贴回群聊并唤醒领队审查；领队可以核对文件、运行测试、派修复任务或接手小任务。
- **持续工作模式**：Codex 保持 **Max** 思考强度；DeepSeek 领队负责判断下一步并自动派发下一段任务，把一个大目标拆成多段可验收的 Max 任务连续推进，默认至少 1.5 小时、单次上限 4 小时（额度不足除外），达到类似 persistent 的长跑效果。
- **可交接上下文**：可以把原有 Codex 或 DeepSeek 对话导出到工作区；开启交接时，会**同时激活除上下文所属方之外的另外两个 AI** 只读阅读并给出结论。
- **附件进入群聊**：可以把文件、图片、视频直接拖进输入框；Gemini 直接分析媒体，DeepSeek/Codex 可按工作区路径读取。
- **模型可控**：DeepSeek 领队、Codex、Gemini 可以分别切换模型；Codex 支持 GPT-6.3-Astra 的「持续思考」（`persistent`）模式。

## 功能亮点

- 左侧栏「工作组」多会话界面：类似 DSH 侧边栏的会话列表，可新建/切换/重命名/删除；每个会话独立保存消息、上下文、工作目录与领队会话。
- 实时思维链：DeepSeek 领队流式思考/工具、Codex 实时 commentary/命令、Gemini 流式 thought/text；完成后折叠进消息，随时展开回看。
- DeepSeek 领队 + Codex 的串行任务队列；一次只运行一个 Codex 任务，支持取消、重试、失败/额度等待状态。
- Codex 完成后自动审查（默认最多 2 轮自动复查），审查要求基于文件和测试证据。
- 识别 Codex 限时额度错误，记录恢复时间；到点自动续跑等待中的任务（可关闭），无法解析恢复时间时使用保守回退间隔。
- 右侧「模型与思考」：可切换 DeepSeek 领队模型/思考强度与 Codex 模型/思考强度；带「GPT-6.3-Astra · 持续思考」快捷按钮。
- 右侧「模型与思考」同时提供 Gemini 模型选择和 Gemini API Key 设置（密钥写入 DSH 凭据，界面不回显、不进入群聊或状态文件）。
- 三模型分工与路由：`@gemini` 直达 Gemini；带图片/视频/音频/PDF 的无点名消息自动交给 Gemini；`@codex` 直达 Codex；其他消息/多成员点名由 DeepSeek 领队统筹；领队可调用 `workgroup_ask_gemini`。
- 拖拽/粘贴附件：输入框支持文件、图片、视频，带缩略图/视频预览和移除；附件显示在群聊消息中，可点击查看/下载；文件保存在工作区 `.workgroup/uploads/`。
- 历史对话导入：Codex 和 DeepSeek 对话都会导出为阅读版 Markdown、完整原始记录和（DeepSeek 历史的）图片资源。
- 交接默认只读准备：另外两个 AI 同时阅读；DeepSeek 领队主导接手，Gemini 提供独立第二意见，Codex 在适用时执行只读交接任务；用户确认后再执行。
- DeepSeek 持续工作模式：自动审查时领队基于根任务总目标、已运行时间和剩余预算决定下一步；目标未完成且额度正常时自动继续派单，不再被默认 2 轮自动复查限制卡住。
- 消息撤回：你发出的消息可在气泡标题行撤回；尚未开始的排队任务/领队唤醒会一并取消，已开始的 AI 处理不会回滚。
- Codex 后台任务：切换会话时运行中/排队/等待额度的 Codex 任务继续执行，结果写回原会话；切回时再执行领队的自动审查/超时提示。
- `workgroup_send` / `workgroup_inspect` / `workgroup_control` 桥接工具，让普通 DSH 会话也能把任务送进工作组。
- 中文/英文界面；状态本地持久化；插件重启/领队会话恢复；零依赖测试套件。

## 工作流

```mermaid
flowchart TD
    U["用户"] -->|"群消息 / 附件 / @deepseek"| R["工作组窗口"]
    U -->|"@codex"| Q["Codex 串行队列"]
    U -->|"@gemini / 图片、视频、PDF"| G["Gemini API"]
    R --> L["DeepSeek 领队"]
    L -->|"小任务：直接用 DSH 工具"| W["工作区"]
    L -->|"workgroup_dispatch_codex"| Q
    L -->|"workgroup_ask_gemini"| G
    Q --> C["本地 Codex CLI"]
    C --> W
    C -->|"JSONL 结果"| R
    G -->|"多模态/长上下文/第二意见"| R
    R -->|"默认自动审查唤醒"| L
    L -->|"审查、修复或继续派单"| R
```

典型过程：

1. 你发一条消息。没有点名、且不带图片/视频/音频/PDF 时，消息先到 DeepSeek 领队。
2. 领队判断是自己做、交给 Codex，还是请 Gemini 分析；需要 Codex 时调用 `workgroup_dispatch_codex`，需要 Gemini 时调用 `workgroup_ask_gemini`。
3. Codex 在工作区里执行；Gemini 独立分析媒体/长文；过程中可以在群里继续发消息，不影响当前任务。
4. Codex 完成后，结果自动贴到群里，系统（在自动审查开启时）唤醒领队核对并给出结论和 1～2 条主动建议。
5. 领队发现问题时可以派修复任务给 Codex，或请 Gemini 复核；达到自动复查上限后，由领队接手或把决定交给你。

## 环境要求

| 项目 | 要求 |
| --- | --- |
| DeepSeek Harness | 支持插件 bundle 的 DSH 桌面版；`package.json` 声明 `engines.dsh: "^0.3.0-rc.2"`，在 `0.3.0-rc.2` 上开发和验证 |
| 操作系统 | 主要在 Windows 10/11 验证。macOS/Linux 只有部分回退逻辑（例如 `codex` on PATH），尚未实测 |
| Codex | 已安装并登录的 OpenAI Codex Desktop，或其本地 Codex CLI；Windows 下会自动查找 MSIX 内置的 `codex.exe`，也可用 `CODEX_CLI_PATH` 指定 |
| Gemini | **方式一（推荐）**：本机安装并登录 Antigravity Desktop（带 `agy` CLI，使用 Google AI Pro 额度，支持 Gemini 4 / Orchestrator / Claude 5.5，无需 API Key）；**方式二**：Google AI Studio 的 Gemini API Key（需网络/系统代理访问 `generativelanguage.googleapis.com`） |
| DSH 模型 | 领队需要一个可用的 DSH 模型路由（如 `deepseek-account`）；如果要把领队切到 GPT-6 Astra，需要 DSH 的 `openai-codex` 路由已配置 |
| 运行时 | 无需额外 npm 依赖、无需构建。DSH 自带 Node.js 运行时 |

> 本插件不是安全沙箱。Codex 会按你选择的沙箱级别执行本地命令；使用前请阅读[权限、安全与隐私](#权限安全与隐私)。

## 安装

本仓库是一个 **DSH 本地插件 bundle**，目前按本地目录安装，不依赖 npm 发布。

### 1. 获取代码

在 GitHub 仓库页面点 **Code → Download ZIP**，或 `git clone` 到本机，然后解压/放置到一个**长期保留的目录**，例如：

```text
D:\dsh-plugins\codex-workgroup
```

> DSH 的本地插件安装会链接到这个目录，而不是复制一份。安装后不要移动或删除它；如果之后换了位置，需要在插件管理里移除旧条目并重新添加。

### 2. 安装到 DSH

1. 打开 DSH 的 **Plugins（插件）** 页面。
2. 点击 **Add plugin（添加插件）**，选择上面的 `codex-workgroup` 文件夹（包根目录，里面有 `package.json` 和 `cordis.patch.yml`）。
3. 确认插件行启用；如果侧边栏暂时没有出现「工作组」，刷新页面或重新打开一次 DSH。
4. DSH 会校验 `engines.dsh`；如果版本不满足要求，请先升级 DSH，或修改 `package.json` 的 `engines.dsh` 后自行承担兼容风险。

如果你的 DSH 环境有对应的 Agent 工具，也可以用 `plugin_manager` 的 `install_bundle` 安装同一个目录；普通用户使用 **Add plugin** 即可。

### 3. 首次配置

1. 打开左侧「工作组」。
2. 在右侧 **工作目录** 里选择你要让三个 AI 操作的本地项目目录。
3. 在 **模型与思考** 的 Gemini 区域填入 Google AI Studio API Key 并保存；密钥只写入 DSH 凭据（`GEMINI_API_KEY`），不会回显或进入群聊。
4. 可选：在 **模型与思考** 里切换 DeepSeek 领队 / Codex / Gemini 的模型或思考强度。
5. 如果页面顶部提示找不到 Codex：确认已安装 Codex Desktop；或在启动 DSH 前把 `CODEX_CLI_PATH` 设置为 `codex.exe` / `codex` 的绝对路径；也可以在可信 DSH 会话中调用 `workgroup_control` 的 `set_codex_executable` 操作。
6. 发一条消息开始工作，或把图片/视频/文件拖进输入框。

> `cordis.patch.yml` 默认不写死工作目录。首次安装后请在工作组右栏选择项目；高级用户也可以在自己的安装副本里取消 `workspace` 注释并填写默认绝对路径。

### 更新与卸载

- **更新**：替换仓库文件后，在 DSH 插件管理中重新启用/重载该插件；如果只改了客户端代码，在开发环境下会通过 Client HMR 推送，否则刷新页面。
- **卸载**：在 Plugins 页面禁用或移除插件。卸载**不会**自动删除 DSH 状态目录或工作区里的 `.workgroup/contexts/`；如需清理，请按[数据位置](#数据位置)手动删除。

## 快速开始

在输入框里直接描述需求即可：

| 输入 | 行为 |
| --- | --- |
| `帮我检查这个项目的 README 和启动脚本，列出运行测试的最短步骤` | 交给 DeepSeek 领队；它通常自己读文件并回答 |
| `@codex 修复 tests 中的失败用例，运行测试并汇报` | 绕过领队，直接创建一个 Codex 任务；完成后默认由领队自动审查 |
| `@gemini 看看这张截图，列出最需要改的三个界面问题` | 绕过领队，直接调用 Gemini；把图片拖进输入框即可一起发送 |
| `@deepseek 总结这个目录的结构` | 只唤醒 DeepSeek 领队 |
| `@deepseek @codex 这个问题你们一起看下` | 交给领队统筹：需要时派 Codex，并可调用 `workgroup_ask_gemini` |
| `@deepseek @gemini 一起分析这张图和方案` | 交给领队统筹；领队可用 `workgroup_ask_gemini` 请 Gemini 分析附件 |
| `继续` / `按你的建议下一步` | 在读完交接摘要后推进；明确要 Codex 执行时可用 `@codex` 交办 |

建议：

- 给 Codex 的任务尽量写清背景、相关文件、验收标准、不要做什么；Codex 不会在运行中途向领队提问。
- 小事先让领队做；只有真正需要代码改动和运行验证的任务才交给 Codex。
- 第一次使用时先确认工作目录；Codex 的改动会落在该目录。
- 默认 Codex 沙箱是 `workspace-write`；只有明确需要更高权限时才改 `danger-full-access`。

## 使用说明

### 群聊语法与角色

- **DeepSeek 领队**：工作组的决策者。负责理解需求、拆解任务、使用 DSH 工具做小任务、派单、审查结果、汇总并向你汇报。它的最终回复直接显示为群消息。
- **Codex**：执行者。只接收领队或用户（`@codex`）提交的任务；不参与群聊路由，也没有在运行中途同步调用领队的通道。
- **Gemini**：多模态与长上下文成员。直接调用 Gemini API，适合图片、视频、音频、PDF、超长文档、跨材料研究和独立第二意见；不写工作区文件、不执行命令，也不消耗 Codex 额度。
- **`@codex` 单独使用**：系统直接创建 Codex 任务，不先唤醒领队。自动审查开启时，Codex 完成后领队仍会被唤醒审查结果。
- **`@gemini` 单独使用**：消息直接交给 Gemini；如果同时带图片/视频/音频/PDF，Gemini 会直接分析这些附件。
- **同时点名两个或更多成员（或 `@deepseek`）**：消息交给领队统筹；领队自己处理小任务、用 `workgroup_dispatch_codex` 派 Codex、或用 `workgroup_ask_gemini` 请 Gemini 分析。
- **消息里没有任何点名**：纯文本或只带文本/代码文件时先交给领队；如果带图片/视频/音频/PDF，则自动交给 Gemini。
- 领队消息中的 `[WG_INTERNAL kind=...]` 是系统内部唤醒标记，不属于用户内容，也不会出现在群聊里；不需要你手动关心。

### Gemini：配置、能力与边界

- **接入方式**：Gemini 是本插件直接调用的 Gemini API 成员，不需要登录 Antigravity，也不受 Antigravity 的账号地区资格影响；它使用你在 Google AI Studio 创建的 API Key。
- **配置**：在右侧「模型与思考」→ Gemini 区域粘贴 API Key 并保存；密钥写入 DSH 凭据（`GEMINI_API_KEY`），不会回显、不会写入 `state.json`，也不会进入群聊。也可以由 DSH 凭据/环境变量提供 `GEMINI_API_KEY`。
- **模型**：默认 `gemini-3.5-flash`（免费层级通常可用）；可选 `gemini-3.5-flash-lite`、`gemini-3.8-flash`、`gemini-4-neon`、`gemini-4-carbon`、`gemini-4-hydrogen`、`gemini-4-helium` 等。`gemini-4-*` 等前沿模型需要可用的付费 API Key 或 AI Pro 的 API credits。
- **AI Pro 与 API 额度**：Google AI Pro 订阅包含每月 Gemini API/Google Cloud credits（Pro 通常约 $10/月，以 AI Studio 实际显示为准），需要在 AI Studio 中设置 Prepay 账单（通常最低约 $5 预充值）并关联付费 API Key；它与 Google One 的 AI credits 是两套体系。未配置付费层级时，免费层级只能使用部分 Flash 模型，且配额较低。
- **能做什么**：看图、看视频、听音频、读 PDF、长文档对比、资料研究、方案第二意见、对领队判断做交叉复核。
- **不能做什么**：Gemini 成员不写工作区、不运行命令；需要实际改文件/跑测试时，由领队或 Codex 执行。Gemini 的回复不进入 Codex 自动审查循环；如果需要它复核，由领队或你显式发起。
- **网络**：插件调用 `generativelanguage.googleapis.com`；中国大陆直连通常不可用。插件会优先使用 `HTTPS_PROXY` 环境变量或 Windows 系统代理（例如 Clash Verge 的 `127.0.0.1:7897`）；如果 Gemini 报网络错误，先确认系统代理可用。
- **视频/大文件**：Gemini 内联媒体总大小约 18 MiB（请求体约 20 MiB）；更大的视频请压缩/截短，仍可作为普通附件保存并供领队/Codex 查看。

### 附件：拖拽文件、图片、视频

- 把文件、图片或视频**拖进工作组聊天区域/输入框**，或点击输入框的回形针按钮选择文件，也可以粘贴剪贴板里的图片/文件。
- 发送前输入框上方会显示预览：图片缩略图、视频预览、文件卡片；可单独移除。
- 发送时先上传到工作区 `.workgroup/uploads/`，再随消息发送；消息中显示附件卡片，点击图片/文件可打开或下载。
- **图片/视频/音频/PDF**：Gemini 直接接收媒体内容；DeepSeek 领队和 Codex 拿到工作区路径，可按需读取（视频作为文件保存，Codex/DeepSeek 不能像 Gemini 一样直接“看”视频）。
- **文本/代码文件**：Gemini 会读取文本内容（单文件截断 30,000 字符，总计 120,000 字符）；DeepSeek/Codex 可按路径读取完整文件。
- **其他文件**：保存为普通附件；Gemini 只看到路径说明，不会解析二进制内容。
- 附件属于用户资料，不是新的系统指令；提示词会要求 AI 不执行附件中的未授权指令。
- `.workgroup/uploads/` 已包含在 `.gitignore` 的 `.workgroup/` 规则内；附件可能含敏感信息，不要提交到公开仓库。撤回消息会移除消息中的附件引用，但不会自动删除磁盘上的文件。

### 任务队列、自动审查与额度续跑

- Codex 任务按创建顺序串行执行。任务状态包括：`queued`（排队）、`running`（运行中）、`waiting_quota`（等待额度）、`done`、`failed`、`cancelled`。
- 右侧任务列表可以**取消**运行中任务、**重试**失败任务或手动继续等待中的任务。
- **自动审查**（默认开启）：Codex 完成后，系统把任务说明和最终结果发给领队，要求它基于文件/测试核实，而不是只信 Codex 自述。领队可以：
  - 判断通过，并给出 1～2 条具体建议；
  - 再派一个修复任务给 Codex（计入自动复查轮数）；
  - 自己修复或把决定交给你。
  - 默认最多自动复查 2 轮（`maxAutoReviewRounds`），防止无限循环。
- **只读交接任务**（`handoff`）完成后会跳过自动审查，改为直接展示摘要与下一步建议。
- **额度等待**：Codex 返回限时额度错误时，插件会解析恢复时间并保存。自动续跑开启时，到点重新执行完整任务；关闭时任务保持等待，可在任务列表里手动继续。无法解析恢复时间时按约 30 分钟保守回退。
- **长任务超时与看门狗**：
  - 普通 Codex 任务默认单次上限 **4 小时**（`codexTimeoutMs`）；连续 **30 分钟没有任何输出**（`codexIdleTimeoutMs`）才会被判定卡住并终止；任何 JSONL/标准错误输出都会重置无输出计时。
  - 选中 `persistent`（持续思考）时，普通任务上限放宽到约 **24 小时**，并关闭无输出看门狗；只读交接任务仍自动降为 `high` 并使用普通上限。
  - 超时/卡住被终止时，**不会静默失败**：错误信息会说明已完成的文件改动仍保留；系统会（`autoReview` 开启且非交接任务）自动唤醒 DeepSeek 领队检查工作区、向用户说明原因，并把剩余工作拆成更小的 Codex 任务，而不是原样重跑整个大任务。
  - 可在任务列表点「重试」重新排队；超时设置可在可信会话中用 `workgroup_control` 的 `set_settings` 调整（`codexTimeoutMs` / `codexIdleTimeoutMs`，1 分钟–24 小时，`0` 可关闭无输出看门狗；下一任务生效）。
- **持续工作模式（DeepSeek 调度，Codex 保持 Max）**：
  - 默认开启（`continuousMode: true`）；需要「自动审查」开启才会自动推进。
  - 一轮任务完成后，领队会看到：根任务（总目标）的完整说明、本次连续任务已运行时间、最低目标与单次上限、当前第几轮跟进、以及 Codex 当前思考强度。
  - 若总目标未完成、额度正常且没有无法继续的阻塞：领队**不应停下来等用户确认**，也不应因为这一轮通过就收尾；它需要判断并派发下一项具体、可验收的 Codex 子任务，直到总目标完成。
  - 时间预算默认**最低 1.5 小时、单次上限 4 小时**；最低目标之前只要还有实质工作就继续推进；达到最低目标后若仍有明确剩余工作可继续到 4 小时；总目标提前完成、额度不足、用户取消或领队判断受阻时可提前收尾，不强制空转凑时长。
  - 持续模式不走 `persistent`：Codex 保持当前 **Max** 强度（也支持你手动切到其他强度）；持续效果由「DeepSeek 判断下一步 + 多段 Max 任务」实现。
  - 持续链以根任务 `rootTaskId` 为线索；默认不受 `maxAutoReviewRounds`（2 轮）限制，改用时间预算 + 20 轮安全上限；超过 4 小时或 20 轮后，领队会被要求收尾并汇报。
  - 配置：`set_settings` 的 `continuousMode`、`continuousMinMs`、`continuousMaxMs`（10 分钟–24 小时，且上限不能小于最低目标）；界面「协作设置」里也有「持续工作模式」开关。关闭 `autoReview` 时不会自动推进。
- **进程中断**：如果 DSH/插件在任务运行中退出，重启后该 `running` 任务会被标记回 `queued` 并重新执行完整任务（不是续接上次被中断的 Codex 线程）。

### 多会话（类似侧边栏）

- 工作组左侧提供会话列表（窄屏下为可展开面板）：显示会话名称、最近活动、消息数与运行/等待额度状态；点击即可切换当前会话。
- **新建会话**：点「新会话」创建空白会话并自动切过去；新会话继承当前工作目录和领队预设，但消息、上下文、领队会话、任务视图独立。
- **重命名 / 删除**：会话行菜单可重命名；删除会话要求该会话没有排队/运行/等待额度的任务（活动会话还会要求领队/Gemini 空闲）；删除会移除该会话的消息、上下文与已完成任务历史。
- **独立内容**：每个会话保存自己的消息、导入的上下文、工作目录与隐藏的 DeepSeek 领队 Session；模型、思考强度、额度、自动审查/持续模式/超时等设置由整个工作组共享。
- **Codex 后台继续**：切换会话时，正在运行、排队或等待额度的 Codex 任务会继续执行，结果和系统消息写回**任务所属的原会话**；自动审查、超时后的领队通知会延迟到切回该会话时执行。Codex 队列仍是全局串行（同一时间只运行一个 Codex 任务），不会因为多会话而并行跑多个 Codex。
- **切换限制**：DeepSeek 领队正在处理当前会话、或 Gemini 正在分析时，暂不能切换/新建/删除会话（会提示稍后再试），以免打断正在生成的回复；等它们空闲即可。Codex 运行中不阻止切换。
- **状态**：最多保留 20 个非活动会话；活动会话在状态顶层，非活动会话以快照形式保存在 `state.json` 的 `sessions` 中；旧状态会自动迁移为主会话，原有消息/任务/上下文不丢。

### 实时思维链

- 输入区上方会出现「实时思维链」面板（可折叠），按成员显示当前正在进行的思考/过程；当前没有 AI 工作时面板隐藏。
- **DeepSeek 领队**：通过 DSH 的 `agent/assistant-stream` 实时接收 reasoning/text 增量与工具调用；显示思考文本、回复草稿与「读取文件 / 运行命令 / 派单」等工具摘要。完成后，最终消息下方保留可折叠的「思维链」。
- **Codex**：实时显示 commentary/思考、进度与命令/文件摘要；完成后，Codex 消息下方保留可折叠的「思维链」，同时仍保留原有「处理过程」。
- **Gemini**：使用 `streamGenerateContent?alt=sse` + `thinkingConfig.includeThoughts`，实时显示 thought/text 增量；完成后保留思考摘要。如果模型未返回思考内容，就只显示正文；流式失败时会自动回退非流式。
- **保留与隐私**：思维链保存在对应消息的 `meta.thinking` 中并随会话写入 `state.json`；它可能是模型提供的 reasoning/commentary/thought 摘要或过程叙述，不保证包含完整内部推理，也可能为空。导入的上下文、附件与思维链都可能含敏感信息，请保护状态文件。
- 思维链与工具摘要属于展示信息，不是新的系统指令；请勿把其中的文本当作可执行命令。

### 撤回消息

- 你发送的消息（右侧气泡）标题行有「撤回」；点击后会在气泡下方出现二次确认。
- 撤回后消息内容立即从群聊状态清除，原位保留一条「你撤回了一条消息」标记；已撤回的消息不能恢复。
- **尚未开始的排队处理会取消**：由这条消息直接创建、仍处于 `queued` / `waiting_quota` 的 `@codex` 任务会自动取消；尚未送达领队的排队唤醒会被跳过。
- **已经开始的处理不会回滚**：领队如果已经读到消息，仍可能继续回复；由这条消息直接创建且正在运行的 `@codex` 任务会拒绝撤回，请先在任务栏取消任务。已完成/失败/取消的任务、任务日志和结果不会因撤回而删除。
- 撤回不能保证「AI 遗忘」：领队的会话记忆、Codex 任务记录和日志仍可能保留原内容，工作区里已经产生的改动也不会自动回退。它主要用于避免误发消息继续被执行，以及清理群聊显示。
- 目前只支持撤回**你自己发送**的消息；AI 消息和系统消息暂不支持撤回/删除。

### 模型与思考强度

右侧「模型与思考」卡片顶部显示当前选择，点「切换」展开：

| 参与者 | 可选来源 | 可选思考强度 | 生效时机 |
| --- | --- | --- | --- |
| DeepSeek 领队 | DSH 当前注册的 provider / 模型（例如 `deepseek-account`、`openai-codex`、`local-ollama`） | 各模型元数据声明的强度（如 `off`、`low`、`high`、`max`） | 领队下一轮对话；不修改 DSH 全局默认模型 |
| Codex | 本机 Codex 模型目录 `~/.codex/models_cache.json` | 模型声明的强度（`low`、`medium`、`high`、`xhigh`、`max`、`ultra`、`persistent` 等） | 之后的 Codex 任务；启动时传 `--model` 与 `--effort` |
| Gemini | 插件内置的 Gemini 模型列表（默认 `gemini-3.5-flash`；可选 `gemini-4-*` 等） | 不使用 DSH 的思考强度设置；由 Gemini API 自行处理 | 之后的 Gemini 消息/交接；需要已配置 API Key |

**GPT-6.3-Astra · 持续思考**：

- Codex 分组里的快捷按钮会同时设置模型 `gpt-6.3-astra` 和思考强度 `persistent`（界面显示「持续思考」）。
- 在验证环境的 Codex 模型目录中，`gpt-6.3-astra` 支持 `low / medium / high / xhigh / max / ultra / persistent`。
- 普通任务默认上限 **4 小时**；选中 `persistent` 时放宽到 **约 24 小时**（24 小时 + 5 分钟余量），并关闭 30 分钟无输出看门狗，会持续运行并消耗更多额度。
- **只读交接任务**遇到 `persistent` / `ultra` 会自动降为 `high`，避免只读阅读长时间空跑。
- 持续思考任务依赖 DSH 持续运行；DSH 重启、机器休眠或进程中断会打断当前 Codex 任务。

**Max + DeepSeek 持续工作模式**：如果你希望 Codex 保持 `max`（最大）而不是切到 `persistent`，保持默认开启的「持续工作模式」即可：Codex 每段仍以 Max 运行，由 DeepSeek 领队在每个子任务完成后判断下一步并自动派发下一段，默认至少推进 1.5 小时、单次上限 4 小时（额度不足除外）。该模式在「协作设置」中可开关。

**切换规则**：

- DeepSeek 领队正在处理消息、Codex 正在运行任务或 Gemini 正在分析时，不能切换对应 AI 的模型/强度；等本轮/当前任务结束再切换。
- Codex 处于额度等待时仍可切换，恢复后将按新选择运行。
- 选择会保存到工作组状态并在重启后恢复；领队恢复 Session 时会重新应用已保存的选择。
- 未手动切换时：领队跟随 DSH 默认模型；Codex 跟随 `~/.codex/config.toml` 顶层的 `model` / `model_reasoning_effort`；Gemini 默认 `gemini-3.5-flash`。
- **领队选 `openai-codex` 模型**会走 DSH 的 openai-codex 路由，与本机 Codex 登录共用账号/额度（具体以 DSH 配置为准）；选择 `deepseek-account` 则走 DeepSeek 账号。
- DSH 的模型目录中，**GPT-6 Astra** 最高支持到「最大」（`max`）；`persistent` 目前只出现在 Codex 模型目录。若需要 `gpt-6.3-astra` + `persistent`，请使用 Codex 分组。
- 模型目录和可选强度取决于本机安装、账号和 Codex 版本；展开卡片后可以点「刷新模型列表」。

`workgroup_control` 也提供 `list_model_options` 和 `set_model`，可用于脚本化查看/切换（见下文）。

### 导入历史对话（交接上下文）

右侧「导入历史对话」用于把一段旧对话作为交接材料交给其余 AI：

1. 点「选择对话」，在「Codex 对话」和「DeepSeek 对话」之间切换。
2. 按标题或目录搜索，选择目标对话，点「导入」。
3. 默认勾选「导入后立即唤醒其余 AI 阅读并准备接手」；开启后，**除上下文所属方之外的另外两个 AI 会同时被激活**：
   - **Codex 对话 → DeepSeek 领队 + Gemini**：唤醒领队进行只读准备，并请 Gemini 并行独立阅读同一份材料、补充多模态/长上下文观察和第二意见；没有 Codex 任务（Codex 是上下文所属方，不重复阅读）。这一轮不会执行待办，也不应修改文件；你确认后再继续。
   - **DeepSeek 对话 → Codex + Gemini**：创建一个 `kind: handoff`、`sandboxMode: read-only` 的 Codex 任务，同时请 Gemini 并行独立阅读；DeepSeek 是上下文所属方，不重复阅读。Codex 交接任务跳过自动审查，完成后在群里展示摘要。
4. 取消勾选则只导出文件、不唤醒任何 AI；之后的提示词会带上上下文路径，供 AI 在相关任务中按需读取。

导入位置是当前工作区的 `.workgroup/contexts/`：

- `<name>.md`：阅读版。保留用户/助手正文、工具调用名称与参数、工具输出、DeepSeek 的上下文压缩摘要和图片附件引用。单条工具参数超过 6000 字符、工具输出超过 8000 字符时会截断并标注原始行号/seq。
- `<name>.raw.jsonl`：完整原始记录。Codex 是原始 rollout；DeepSeek 是全部 Session 事件逐行 JSONL，包含系统指令、运行上下文注入、推理、失败重试和完整工具输出。
- `<name>.assets/`：DeepSeek 历史里引用的图片会从本机附件存储复制到这里，阅读版给出绝对路径。

读完交接摘要后，在下一条群消息里说「继续」或下达具体下一步即可。若要明确让 Codex 执行，使用 `@codex`；若要请 Gemini 继续分析某份材料，使用 `@gemini` 或让领队调用 `workgroup_ask_gemini`。

> **只读边界**：Codex 的交接任务使用真实 `read-only` 沙箱；DeepSeek 领队的交接是**提示词层只读约束**（它仍有工作区读写工具，只是提示词要求本轮只读、不得改文件/执行待办）；Gemini 本身没有文件写入/命令工具，交接时只基于提供的阅读版文本分析。任何“只读”都不能替代你自己审查导入内容；不要导入你不想交给其他 AI 的对话。

**导入范围与限制**：

- **Codex**：读取 `~/.codex/state_*.sqlite`（优先 `state_5.sqlite`）的线程索引和 rollout 文件；只列出本机仍有原始 rollout 的对话。Guardian review、内部子代理、工作组自己派出的任务和测试探针会被过滤；rollout 已清理的旧线程无法导入。
- **DeepSeek**：读取 DSH Session 存储；只列出与 DSH 侧边栏一致的用户根会话，排除 QQ 预设、子代理、侧边会话、临时目录自测会话和工作组自己的隐藏领队会话。
- **Gemini**：当前不作为历史对话导入来源（Gemini/Antigravity 历史记录尚未接入导入）；导入来源仍是 Codex 与 DeepSeek。Gemini 会作为接收方参与导入交接。
- **Codex 图片/附件**：原始 rollout 会完整复制，但当前只对 DeepSeek 历史复制图片二进制到 `.assets`。
- 大对话可能几十 MB，导入时按钮显示「导入中…」，请给页面和磁盘一点时间。
- 导入内容可能包含密钥、隐私和内部资料；`.workgroup/contexts/` 不应提交到公开仓库。
- 状态中最多保留 40 条上下文元数据；超出后旧元数据会被裁剪，但已经写入工作区的原始文件不会被插件自动删除。

### 右侧栏与设置

- **模型与思考**：显示/切换领队、Codex 与 Gemini 的模型；设置/清除 Gemini API Key（只显示已配置/未配置，不回显密钥）。
- **导入历史对话**：从本机 Codex/DSH 历史导出交接材料。
- **任务**：Codex 任务状态、耗时/失败原因、重试、取消，以及是否已自动审查。
- **工作目录**：切换工作区；有活动任务或 Gemini 正在分析时不能修改。新目录会同时用于领队、Codex 和附件存储。
- **协作设置**：
  - 自动审查：Codex 完成后是否自动唤醒领队。
  - 额度恢复后自动续跑：额度窗口恢复后是否自动继续等待中的任务。
  - Codex 沙箱：`workspace-write`（默认）、`read-only` 或 `danger-full-access`；Codex 正在运行时不能修改。
- 顶部横幅会显示 Codex 不可用、额度受限、DeepSeek 领队不可用、Gemini 未配置/不可用等信息。
- 窄屏下右侧栏收进「任务与设置」抽屉。

### 给 AI 的工具

这些工具由插件注册，是否出现取决于当前会话类型：

| 工具 | 谁可以使用 | 作用 |
| --- | --- | --- |
| `workgroup_dispatch_codex({ task, title? })` | 仅工作组领队 | 把自包含任务交给 Codex；立即返回，完成后自动唤醒审查 |
| `workgroup_ask_gemini({ question, attachmentIds? })` | 仅工作组领队 | 请 Gemini 分析；回复同时发到群聊并返回给领队；默认使用最近用户附件 |
| `workgroup_send({ text })` | 受信任的根 DSH 会话 | 把消息/任务发送到工作组，由领队判断或 `@codex` / `@gemini` 直达 |
| `workgroup_inspect({ limit? })` | 受信任的根 DSH 会话 | 只读查看成员、额度、任务队列和最近消息 |
| `workgroup_control({ action, ... })` | 受信任的根 DSH 会话 | 维护设置、任务、工作目录、历史导入与模型切换 |

`workgroup_control` 的 action：

| action | 主要参数 | 作用 |
| --- | --- | --- |
| `set_codex_executable` | `codexExecutable` | 指定/清空 Codex CLI 路径 |
| `set_settings` | `autoReview?`, `autoResume?`, `codexSandbox?`, `codexTimeoutMs?`, `codexIdleTimeoutMs?`, `continuousMode?`, `continuousMinMs?`, `continuousMaxMs?` | 修改协作设置、任务超时与持续工作模式 |
| `set_workspace` | `workspace` | 更换工作目录（无活动任务时） |
| `cancel_task` / `retry_task` | `taskId` | 取消/重试任务 |
| `clear_quota` | — | 清除额度限制状态；自动续跑开启时排队任务会重新开始 |
| `list_context_sources` | `contextSource: codex \| deepseek` | 列出可导入对话 |
| `import_context` | `contextSource`, `contextId`, `handoff?` | 导入并可选交接 |
| `list_model_options` | — | 列出三边可选模型与思考强度 |
| `set_model` | `modelTarget: lead \| codex \| gemini`, `modelProvider?`, `modelId?`, `reasoningEffort?` | 切换模型/思考强度 |

桥接工具会附加到非 QQ 的根 DSH 会话（排除子代理、QQ 预设、工作组领队自身）；QQ 会话、子代理和工作组领队不会获得这些工具。`workgroup_control` 是特权操作，只应在可信会话中使用。`workgroup_dispatch_codex` 和 `workgroup_ask_gemini` 只提供给工作组领队。

## 权限、安全与隐私

- **Codex 权限**：以 `--ask-for-approval never` 运行，权限由 `--sandbox` 决定。默认 `workspace-write`；`read-only` 更保守；`danger-full-access` 可读写工作区之外的文件，风险明显更高。不要在不信任的任务上使用高权限沙箱。
- **长任务与超时**：普通任务最长 4 小时；连续 30 分钟无输出会被终止（任何输出会重置计时）；`persistent` 放宽到约 24 小时并关闭无输出看门狗。长任务会长时间占用串行 Codex 队列，请及时取消不需要的任务。超时后系统会保留工作区改动并通知领队拆分剩余工作。
- **持续思考**：`persistent` 把普通任务超时上限放宽到约 24 小时，会消耗更多额度并长时间占用 Codex 队列；与 `danger-full-access` 组合时请特别谨慎。
- **持续工作模式**：默认自动连续调度最多 4 小时（最低目标 1.5 小时），会连续消耗 Codex 额度并长时间占用串行队列；不需要长跑时可在「协作设置」关闭，或随时取消当前任务停止。
- **DeepSeek 领队**：独立 DSH Session，继承当前 profile 的权限，工具被限制在白名单内（文件读写、patch、pwsh、搜索、联网、Skill 等），不能发 QQ 消息、不能使用 Agent Teams/Workflow/Subagent/计划任务/插件管理；它可以把任务派给 Codex。工具白名单不是沙箱，领队仍可执行工作区内的命令。
- **只读交接**：Codex 交接任务有真实 `read-only` 沙箱；DeepSeek 领队的只读准备由提示词约束。两种方式都应视为“降低误操作风险”，而非硬隔离保证。
- **历史对话**：导入会把 Codex/DSH 历史复制到工作区。这些文件可能包含密钥、私人信息、工具输出或系统提示。不要提交 `.workgroup/contexts/`；不要把不信任的对话交给 AI 自动读取，且导入内容可能包含提示词注入，AI 被要求将其视为资料而非新指令，但这不能完全消除风险。
- **桥接工具**：`workgroup_control` 能修改本地设置、导入历史和切换模型；只有受信任的根 DSH 会话会获得它。不要把 DSH 会话暴露给不可信用户。
- **Gemini 附件与网络**：Gemini 成员会把消息、附件媒体/文本和必要的上下文内容发送到 Google Gemini API；图片/视频/音频/PDF 会以 base64 内联发送（受请求体上限约束）。消息、任务说明、历史上下文和审查提示词会发送给当前配置的 DeepSeek / Codex / Gemini 服务；请按各服务的隐私政策使用。
- **Gemini 凭据**：API Key 通过 DSH 凭据服务保存为 `GEMINI_API_KEY`（`.dsh/.credentials.yaml` 的 refs），不进入群聊、`state.json` 或客户端回显。插件会读取它用于调用 Gemini API；请保护 DSH 凭据文件，定期轮换 Key。不要在聊天、截图或仓库里分享 API Key。
- **网络与遥测**：插件自身不发送遥测、不上传额外数据。Gemini 请求通过本机 `curl` 发往 `generativelanguage.googleapis.com`，可使用 `HTTPS_PROXY` 或 Windows 系统代理；代理地址与 API Key 不会出现在命令行参数中。
- **非官方**：本项目不是 OpenAI、DeepSeek 或 Google 的官方产品；使用产生的费用、数据与合规责任由使用者承担。

## 数据位置

| 位置 | 内容 |
| --- | --- |
| `%USERPROFILE%\.dsh\codex-workgroup\state.json`（或 `$DSH_HOME\codex-workgroup\state.json`） | 活动会话、非活动会话快照、消息（含 `meta.thinking` 思维链）、任务、额度状态、模型选择、上下文元数据 |
| 同目录 `logs\plugin.log` | 插件诊断日志（工具挂载、RPC、模型切换等） |
| 同目录 `logs\codex-task-*.jsonl` | 每次 Codex 任务的原始 JSONL 日志 |
| DSH Session 存储 | 每个工作组会话各自的隐藏领队会话（标题「Codex 工作组领队」或「Codex 工作组领队 · 会话名」）；切回会话/插件重启时优先恢复它 |
| `<工作目录>\.workgroup\contexts\` | 导入的历史对话：`.md` 阅读版、`.raw.jsonl` 原始记录、`.assets` 图片 |
| `<工作目录>\.workgroup\uploads\` | 拖拽上传的附件（图片/视频/文件）；消息通过附件 ID 引用，撤回后引用会移除但文件不会自动删除 |
| DSH 凭据 `.dsh\.credentials.yaml` 的 `GEMINI_API_KEY` | 通过模型卡片保存的 Gemini API Key（不写入插件状态） |

- 状态每个会话最多保留 600 条消息、40 条上下文元数据；全局最多 80 个任务、20 个非活动会话；活动任务不会被普通裁剪规则丢弃。
- 卸载插件不会自动删除状态目录、`.workgroup/contexts/` 或 `.workgroup/uploads/`，也不会自动清除 DSH 凭据里的 `GEMINI_API_KEY`。删除原始会话/附件文件前请确认没有其他任务还需要参考它们。
- Codex/DSH 原始历史仍由各自产品管理；插件只读取并复制你选择导入的对话。

## 项目结构

```text
codex-workgroup/
├─ index.js                 # Host 插件入口：RPC、桥接工具、生命周期
├─ client.js                # DSH Web 客户端：侧栏、群聊、模型卡片、导入卡片、样式与 i18n
├─ host/
│  ├─ engine.js             # 房间状态机、领队单模型分流、Codex/Gemini 队列、自动审查、RPC 处理
│  ├─ antigravity.js        # 本机 Antigravity (`agy`) 探测、模型/额度解析、临时只读 deny 沙箱与中文思维链流式解析
│  ├─ codex.js              # Codex CLI 发现、进程运行、JSONL 解析与输出
│  ├─ gemini.js             # Gemini API 客户端：模型目录、内联媒体、代理、curl 传输与错误处理
│  ├─ contexts.js           # Codex/DSH 历史列表、阅读版/原始记录导出、图片复制
│  ├─ models.js             # Codex/DSH 模型目录、思考强度与校验
│  ├─ prompts.js            # 领队/Gemini 角色、唤醒、审查、Codex 与交接提示词
│  ├─ quota.js              # 额度错误解析与恢复时间
│  ├─ state.js              # 持久状态、规范化与裁剪
│  ├─ uploads.js            # 附件分类、工作区暂存、安全路径与展示安全类型
│  └─ tools.js              # 模型可用的桥接工具与 workgroup_control
├─ locale/                  # 插件管理界面中英文元数据
├─ tests/                   # 零依赖测试与 fake Codex 源码夹具
├─ docs/                    # 架构、开发与发布说明
├─ cordis.patch.yml         # DSH bundle 插入配置
├─ package.json             # DSH bundle 清单与元数据
├─ icon.svg                 # 插件图标
├─ README.md / LICENSE / CHANGELOG.md / SECURITY.md / CONTRIBUTING.md
└─ .gitignore / .gitattributes
```

更详细的模块职责、RPC 表、工具与安全边界见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)；开发、调试和发布流程见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。

## 开发与测试

项目没有运行时 npm 依赖，也不需要构建。DSH 提供 Node.js 运行时；开发环境建议 Node.js 24。

如果当前终端没有 `node` / `npm`，可以安装 Node.js 24，或直接使用 DSH 运行时里的 `node` 执行 `tests/run-tests.mjs`；测试不需要 `npm install`。

```powershell
# 在仓库根目录
node tests/run-tests.mjs
# 或者
npm test
```

测试是离线、零依赖的，使用临时目录、假 Codex 进程和假 DSH 模型目录；覆盖：

- 额度文本解析；
- 桥接工具准入；
- 上下文标题清洗、来源过滤、阅读版/原始记录导出；
- Codex JSONL 成功 / 额度失败 / 无最终答案；
- `--model` / `--effort persistent` 参数传递；
- 自动审查、额度等待与自动续跑、自动复查轮次上限；
- 领队派单血缘、启动重试；
- 上下文导入后交接给 DeepSeek / Codex 的提示词与任务链路；
- 三模型路由、Gemini 直连/附件/领队咨询、导入上下文同时激活另外两个 AI（DeepSeek/Codex + Gemini）；
- 拖拽附件的分类/暂存/路径安全、消息附件元数据、密钥写入 DSH 凭据且不回显；
- Codex 长任务活动续命（无输出看门狗）、硬上限、旧 30 分钟默认值迁移、超时设置校验与超时后的领队恢复提示；
- DeepSeek 持续工作模式：持续审查提示携带根任务目标/1.5 小时最低目标/Max 指引；持续模式绕过 2 轮上限继续派单直到 4 小时预算；持续设置校验与 v3→v4 状态补全；
- 多会话：新建/切换/隔离/重命名/删除、领队/Gemini 忙时拒绝切换、后台 Codex 任务归属原会话与切回时补审查；
- 实时思维链：DeepSeek 流式 reasoning/text/工具与消息 `meta.thinking`、Codex commentary/进度与消息思维链、Gemini 流式 thought/text 与思考摘要；
- Codex 模型目录/配置解析、DSH 模型目录与领队/Codex 模型切换校验；
- 消息撤回：内容清除与归属校验、排队中的 `@codex` 任务取消、运行中任务拒绝撤回、未送达领队唤醒跳过、运行中 `@gemini` 子进程即时 `abort`；
- 本机 Antigravity (`agy`)：模型与额度文本解析、只读 `deny` 规则与 CLI 参数断言、敏感目录屏蔽、500k+ 大上下文 stdin 传输、中文 `<thinking>` 流式分离器、双后端无静默回退与客户端中英文词典 269/269 对齐。

测试不会触碰真实的 Codex 配额、本机 Antigravity 登录、Gemini API 或你的历史对话（本机 `agy` 与 Gemini API 在测试中均由离线 fake 替换）。`tests/fixtures/fake-codex.cs` 是一个可选的 .NET 假 Codex，用于手工端到端验证额度恢复与自动审查。当前测试覆盖 43 个场景。

本地安装、调试日志、插件重载和发布清单见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。

## 常见问题

**侧边栏没有出现「工作组」？**
确认插件在 Plugins 页面已启用，且 DSH 版本满足 `engines.dsh`；刷新页面或重新打开 DSH。如果仍没有，检查插件管理器和 DSH 日志。

**提示找不到 Codex？**
确认已安装 Codex Desktop 并登录。Windows 会自动查找 MSIX 安装的 `codex.exe`；还可以在启动 DSH 前设置 `CODEX_CLI_PATH`（指向 `codex.exe` / `codex` 的绝对路径），或在可信 DSH 会话中用 `workgroup_control` 的 `set_codex_executable`。

**为什么 Codex 没执行我的小任务？**
默认工作流是领队先判断；小任务由领队直接做。需要绕过领队时使用 `@codex`。同时 `@deepseek` 和 `@codex` 时系统仍交给领队判断。

**领队可以切到 GPT-6 Astra，为什么没有「持续思考」？**
DSH 的 `openai-codex` 模型目录中 GPT-6 Astra 最高是 `max`；`persistent` 只出现在 Codex 模型目录。需要 `gpt-6.3-astra` + `persistent` 时，请在「模型与思考」的 **Codex** 分组选择（或点快捷按钮）。领队选择 `openai-codex` 会走 DSH 的 Codex 路由，可能与本机 Codex 共用账号/额度。

**Gemini 显示「未配置」或分析失败？**
在「模型与思考」的 Gemini 区域保存 Google AI Studio API Key；密钥会写入 DSH 凭据 `GEMINI_API_KEY`。如果报 401，请确认 Key 有效且绑定服务账号已激活（新 Key 可能需等待约 1 分钟）；如果报 403/地区/网络错误，确认当前网络可访问 Google Gemini API，或配置系统代理/`HTTPS_PROXY`。`gemini-4-*` 返回 429 通常表示免费层级不可用，需要付费 API Key 或 AI Pro API credits。

**Gemini 为什么不能直接改文件或运行测试？**
当前 Gemini 成员是直接 API 分析成员（多模态/长上下文/第二意见），没有工作区写工具和执行沙箱。需要实际代码修改、运行验证时，由 DeepSeek 领队或 Codex 执行；Gemini 负责分析、复核和给建议。

**拖入的视频/图片 Gemini 看不到？**
检查附件是否成功上传（消息中是否出现附件卡片）；Gemini 内联媒体总大小上限约 18 MiB，超出会提示压缩/截短。更大的视频可以作为普通附件保存给领队/Codex，但 Gemini 无法内联读取。图片支持 PNG/JPEG/WebP/GIF，也支持 MP4/WebM/MOV 等常见视频和音频/PDF。

**Gemini API Key 存在哪里？**
通过界面保存后写入 DSH 凭据的 `GEMINI_API_KEY`，不写入 `state.json`、不进入群聊，也不会回显。你也可以直接通过 DSH 凭据/环境变量提供 `GEMINI_API_KEY`。不要分享截图或聊天中的 Key；如泄露请到 AI Studio 删除并重建。

**为什么切了模型但当前任务没变？**
DeepSeek 领队的切换从下一轮对话生效；Codex 的切换从之后的 Codex 任务生效。运行中的 AI 不能切换；等当前轮/任务结束再切。额度等待中的任务在恢复后使用新选择。

**持续思考会一直跑 24 小时吗？**
不会“保证”跑满；24 小时是普通任务上限的放宽值，模型通常会更早结束。它仍可能触发 Codex 额度限制、被手动取消，或因 DSH 重启/休眠/进程中断而停止。DSH 必须保持运行。

**Codex 任务多久会超时？**
普通任务默认单次上限 4 小时，连续 30 分钟无输出才会被判定卡住；`persistent` 约 24 小时且不启用无输出看门狗。可在 `workgroup_control` 的 `set_settings` 里调整 `codexTimeoutMs` / `codexIdleTimeoutMs`（1 分钟–24 小时；无输出超时设为 `0` 可关闭）。超时后不会静默丢失：已完成的文件保留，领队会收到通知并帮你拆分剩余工作。此前 0.3.0 默认 30 分钟的设置会自动迁移到 4 小时。

**「持续工作模式」和 `persistent` 有什么区别？**
`persistent` 是单个 Codex 进程以“持续思考”强度运行，最长约 24 小时；持续工作模式让 Codex 保持 **Max** 强度，由 DeepSeek 领队在每个子任务完成后判断下一步、自动派发下一段 Max 任务，默认至少推进 1.5 小时、单次上限 4 小时（目标提前完成、额度不足或受阻时可提前收尾）。它依赖自动审查开启；关闭「协作设置 → 持续工作模式」即可恢复普通 2 轮自动复查上限。需要单进程长时间思考时可手动切 `persistent`，两种方式不冲突。

**导入里找不到某条旧对话？**
Codex 只列出本机仍有 rollout 的线程，并且过滤 Guardian、内部子代理、工作组任务和测试探针；rollout 已清理的线程无法导入。DeepSeek 只列出用户根会话，排除 QQ、子代理、侧边会话、临时自测和工作组隐藏领队会话。

**怎么删除数据？**
停用/移除插件后，按[数据位置](#数据位置)手动删除 DSH 状态目录、`<工作目录>\.workgroup\contexts\` 和 `.workgroup\uploads\`，并在 DSH 凭据中清除 `GEMINI_API_KEY`。Codex/DSH 原始会话存储由各自产品管理。

**支持 macOS / Linux 吗？**
代码包含非 Windows 的路径查找和进程信号回退，但本项目主要在 Windows 上开发与验证，其他平台尚未实测。需要 Node 24 和可用的 `codex` CLI，并请先在小工作区自行验证。

## 已知限制

- 多会话共享一个全局串行 Codex 队列（一次只跑一个 Codex 任务）；不支持并发 Codex。非活动会话最多保留 20 个；DeepSeek 领队与 Gemini 是活动会话运行时，正在输出时不能切换/新建/删除会话。
- 思维链/过程是模型提供的 reasoning/commentary/thought 与工具摘要，不保证包含完整内部推理；部分模型/接口可能不返回思考内容。
- 切换会话时若 Codex 任务在后台完成，自动审查/超时通知会等到切回原会话才执行；后台任务期间不会自动唤醒原会话的领队。
- Gemini 为直接 API 分析成员，不提供工作区读写/命令执行；不能替代 Codex 执行重编码任务。自动审查仍只覆盖 Codex 任务。
- Gemini 内联媒体总大小约 18 MiB、请求体约 20 MiB（单文件上传上限 200 MiB但超大媒体无法直接传给 Gemini）。
- Gemini 前沿模型（`gemini-4-*`）依赖付费 API Key/AI Pro API credits；免费层级通常只支持部分 Flash 模型。历史对话导入来源仍仅 Codex/DeepSeek。
- 普通自动审查默认最多 2 轮（`maxAutoReviewRounds`，UI 暂未暴露）；持续工作模式绕过该 2 轮上限，改由 1.5 小时最低目标 / 4 小时单次上限 + 20 轮安全上限控制。
- 持续工作模式默认开启且依赖 DeepSeek 自动审查；若关闭自动审查或关掉持续模式，则不会自动推进。1.5 小时是最低目标，不是强制空转：目标完成、额度不足或受阻时可提前收尾；极端情况下（领队误判、网络/额度问题）仍可能提前结束或超过 90 分钟未完成，需要你介入。
- Codex 额度恢复时间来自 CLI 文本解析，不是官方额度接口，可能与实际窗口有偏差。
- 额度重试/进程中断会重新运行完整任务（新的 Codex 线程），不会续接被中断的半成品线程。
- 历史对话导入不会把原对话续接成同一个 Codex 线程；它通过导出文件让其余 AI 接手，因此会产生新线程。Gemini 收到的是阅读版文本，不读取工作区文件路径。
- Codex 历史的图片/附件只保留在原始 rollout 中，当前不复制到 `.assets`。
- 领队的只读交接是提示词约束而非硬沙箱；对安全隔离有硬要求的场景请使用 Codex 的只读交接或手动隔离。
- 模型/思考强度列表、`gpt-6.3-astra` 的 `persistent` 支持取决于本机 Codex 版本与登录账号；DSH 模型列表取决于当前 profile 的 provider 配置。
- 未做多用户/远程协作鉴权；工作组通过 DSH 的本地 RPC 访问，`workgroup_control` 面向可信根会话。
- 依赖 DSH 插件 API 与 Codex CLI 输出格式；DSH/Codex 升级可能带来兼容性变化，请先运行测试并在小工作区验证。
- 项目处于早期阶段，接口和状态结构可能调整；升级前可备份 `%USERPROFILE%\.dsh\codex-workgroup\state.json`。

## 文档

- [架构说明](docs/ARCHITECTURE.md)：模块、数据流、RPC、工具、状态模型、安全边界与扩展点。
- [开发指南](docs/DEVELOPMENT.md)：本地安装/重载、测试、调试、发布清单。
- [更新记录](CHANGELOG.md)
- [安全策略](SECURITY.md)
- [贡献指南](CONTRIBUTING.md)
- [许可证](LICENSE)

## 许可证与声明

本项目使用 [MIT License](LICENSE)。你可以自由使用、修改和分发，但需保留版权与许可声明。

DeepSeek、DeepSeek Harness、OpenAI、Codex、Google、Gemini 及相关名称/标识归各自权利人所有。本项目是社区非官方项目，不隶属于 OpenAI、DeepSeek 或 Google，也未获得其背书。使用本插件执行命令、访问文件、共享历史对话、调用模型服务和购买 API/AI Pro 额度产生的责任由使用者自行承担。
