# Changelog

本项目的重要变更记录在该文件中。版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [0.6.0] - 2026-12-29

### 新增

- **接入本机 Antigravity / Google AI Pro 模型（`host/antigravity.js`）**：
  - Gemini 成员新增「本机 · Antigravity (Google AI Pro)」模型组，自动探测本机 `agy.exe`（支持配置项、`WORKGROUP_AGY_PATH`、`%LOCALAPPDATA%\agy\bin\agy.exe` 与 `PATH`），动态读取 `agy models` 全部模型（包括 **Gemini 4 Neon / Carbon / Helium / Hydrogen**、**Orchestrator** 与 **Claude Opus / Sonnet 5.5**），对外使用 `agy:<slug>` 模型 ID（如 `agy:gemini-4-neon-high`），无需配置 `GEMINI_API_KEY`。
  - 保留原有 Gemini API（Google AI Studio）全部模型与 `setGeminiKey` / `clearGeminiKey` 逻辑，可随时在「本机 · Antigravity」与「Gemini API」之间切换；本机模型调用失败时给出清晰中文错误，**绝不静默回退**到 API 或私自换模型。
  - **严格只读沙箱边界**：每次运行动态生成私有临时 `--settings` 文件并配合 `--sandbox`、`--disable-slash-commands`，通过 `permissions.deny` 拦截写入/修改文件、命令执行、浏览器/外网访问、MCP、工作流与子代理工具，仅保留本地只读查看与多模态 `read_file`；进程结束自动清理临时文件，且自动屏蔽 `~/.dsh`、`~/.gemini`、`~/.ssh` 等敏感目录进入 `--add-dir`。
  - **长上下文 stdin 传输与额度可视化**：统一通过 `--input-format stream-json --output-format stream-json` 从 `stdin` 发送请求（支持 500k+ 字符交接材料，不进命令行参数）；模型卡片自动展示 Antigravity CLI 版本与 Google AI Pro 剩余额度摘要（Gemini / Claude 5h 与周额度），并在选中本机模型时自动折叠 API Key 表单。
  - **即时中止与进程清理**：新增 `cancelGemini` RPC 与实时动态面板「停止」按钮；撤回 `@gemini` 消息、手动停止或插件卸载（`dispose`）时立即中止运行中的 `agy` / `curl` 子进程树。

### 优化

- **领队统一判断单模型分流，杜绝双模型重复执行同一任务**：
  - 无点名消息（包括拖入图片/PDF/文件的消息）统一先交由 DeepSeek 领队判断任务性质，选定唯一最合适的执行者（领队自己、Codex 或 Gemini/Antigravity），不再绕过领队抢跑只读 Gemini。
  - 导入历史对话默认仅唤醒 DeepSeek 领队一人做只读梳理并推荐下一步交接模型（避免多个模型同时重复阅读同一份长历史浪费时间与额度）；导入卡片新增「交接阅读方」下拉框，支持按需显式指定 Codex 或 Gemini。
  - 为领队唤醒与自动审查提示词注入实时 `Gemini 成员状态`（当前后端、具体模型名如 Gemini Neon / Claude Opus 5.5 及忙闲状态）；新增同会话活动 Codex 任务去重拦截与工具返回防重做提醒。
- **全员中文思维链强化**：
  - 为 DeepSeek 领队、Codex 与 Gemini（含本机 Antigravity 与 API）统一注入简体中文推理/思考链规范；全量中文化工具流式摘要。
  - 本机 Antigravity 运行器同时兼容原生 `thinking_delta` 与流式 `<thinking>...</thinking>` 中文思考块分离器：实时将模型真实的中文思考推送到「思考链」面板、正式回答推送到「输出」面板（无思考内容时绝不伪造）。
- 消息气泡标题栏新增本机/具体模型徽标（如 `本机 · Gemini Neon (High)`、`本机 · Claude Opus 5.5 (Medium)`）及 Gemini 耗时展示。
- 离线测试从 37 项扩展至 **43 项**（含客户端中英文 269/269 词条对齐校验）；`STATE_VERSION` 保持 `v5` 无缝兼容。

## [0.5.0] - 2026-12-29

### 新增

- **工作组多会话（类似侧边栏）**：左侧新增会话列表，可新建、切换、重命名、删除会话；每个会话独立保存消息、上下文、工作目录、领队会话与任务视图。会话列表显示未读/运行/等待额度状态。
- **Codex 后台继续**：切换会话时，正在运行/排队/等待额度的 Codex 任务继续执行，结果写回原会话；DeepSeek 自动审查与超时通知延迟到切回该会话时执行（仍受 `autoReview` 控制）。DeepSeek 领队或 Gemini 正在处理当前会话时暂不能切换，避免打断正在生成的回复。
- **AI 实时思维链**：
  - DeepSeek 领队：通过 `agent/assistant-stream` 实时显示思考增量、回复增量与工具调用；最终消息保留可折叠的 `meta.thinking` 思维链。
  - Codex：实时显示 commentary/思考、进度与命令/工具摘要；最终消息保留可折叠思维链。
  - Gemini：启用 SSE 流式响应与 `thinkingConfig.includeThoughts`，实时显示 thought/text 增量，最终消息保留思考摘要；失败时自动回退到非流式。
  - 输入区上方显示三成员的实时「思维链/过程」面板（可折叠），完成后折叠进对应消息。
- 新增 RPC：`sessionCreate`、`sessionSwitch`、`sessionRename`、`sessionDelete`；状态版本升级到 v5，旧状态自动迁移到主会话。
- 测试从 32 项增加到 37 项（会话创建/切换/隔离/重命名/删除、后台任务与延迟审查、DeepSeek 实时思维链、Codex 实时过程、Gemini 流式思考）。

### 说明

- 会话不是安全隔离边界：同一 DSH 用户可在各会话间切换，工作目录/文件权限仍由 DSH 与 Codex 沙箱决定。
- 实时思维链显示的是模型提供的 reasoning/commentary/thought 摘要与工具过程，不保证包含全部内部推理；部分模型可能不返回思考内容。
- 会话列表最多保留 20 个非活动会话；每个会话消息/上下文仍受 600/40 条限制。
- 需要重启/重载插件使 v0.5.0 生效；当前等待额度的任务会保留。

## [0.4.0] - 2026-12-29

### 新增

- **DeepSeek 持续工作模式（continuous mode，默认开启）**：Codex 继续以 **Max** 思考强度工作，不切 `persistent`；由 DeepSeek 领队判断下一步并自动派发下一段可验收的 Codex 子任务，达到类似持续模式的长跑效果。
- 持续任务链以**根任务**为总目标：每轮自动审查都会带上根任务的完整目标、已运行时间、剩余预算和第几轮跟进，避免领队在多轮后丢失总目标。
- 时间预算：默认最低目标 **1.5 小时**、单次连续上限 **4 小时**（`continuousMinMs` / `continuousMaxMs` 可调，10 分钟–24 小时）；在最低目标前，只要总目标未完成且额度正常，领队会被要求继续推进，不要停下来等用户确认；总目标提前完成、额度不足或受阻时可正常收尾。
- 持续模式不再受普通 `maxAutoReviewRounds`（默认 2 轮）限制，改用时间预算加 20 轮安全上限；超出 4 小时或 20 轮后，领队会被要求收尾并汇报。
- 新增 `continuousMode` 设置与界面开关（「协作设置 → 持续工作模式」）；可通过 `workgroup_control` 的 `set_settings` 调整 `continuousMode` / `continuousMinMs` / `continuousMaxMs`。
- 状态版本升级到 v4；旧状态自动补全持续模式默认值（开启、90 分钟、4 小时）。测试从 30 项增加到 32 项。

### 说明

- 持续模式依赖「自动审查」开启（`autoReview`）；关闭自动审查时不会自动推进。
- 这是「多段 Max 任务 + DeepSeek 调度」的持续效果，不是把单个 Codex 进程改成 `persistent`；每条子任务仍受单任务 4 小时上限与 30 分钟无输出看门狗约束。
- 1.5 小时是最低目标而非强制空转：总目标完成、额度不足、用户取消或领队判断受阻时可以提前结束。

## [0.3.1] - 2026-12-29

### 修复

- **长任务不再被 30 分钟硬切**：普通 Codex 任务单次运行上限从 30 分钟提高到 **4 小时**；新增 **30 分钟无输出看门狗**（任何 stdout/stderr 输出都会重置计时），真正卡住的任务才会被提前终止并给出明确原因。
- `persistent`（持续思考）保持约 24 小时上限，并关闭无输出看门狗，避免长时间推理被误杀。
- 旧状态（v2，曾保存 30 分钟默认值）会自动迁移到新默认值；新设置 `codexTimeoutMs` / `codexIdleTimeoutMs` 可通过 `workgroup_control` 的 `set_settings` 调整（1 分钟–24 小时）。
- **超时不再静默失败**：超时后系统会说明已完成的改动会保留、建议重试/拆分任务或切到 persistent，并自动唤醒 DeepSeek 领队检查部分成果、向用户说明原因并拆分剩余工作；`autoReview` 关闭时不会额外唤醒。
- 任务失败记录补充 `timeoutKind`（`hard` / `idle`），重试时清除；状态版本升级到 v3。
- 测试从 24 项增加到 30 项，新增活动续命、无输出看门狗、硬上限、状态迁移、超时领队通知与设置校验。

## [0.3.0] - 2026-12-28

### 新增

- **Gemini 第三成员**：通过 Google AI Studio / Gemini API 直接接入工作组，默认 `gemini-3.5-flash`，可在模型卡片中切换；支持图片、视频、音频、PDF 与长上下文分析。
- **三模型分工**：DeepSeek 领队统筹/小任务/审查；Codex 负责重编码和本地执行；Gemini 负责多模态、长文档、第二意见与交叉复核。领队新增 `workgroup_ask_gemini` 工具。
- **路由**：`@gemini` 直达 Gemini；`@codex` 直达 Codex；`@deepseek`/多成员点名/纯文本默认给领队；无点名但带图片/视频/音频/PDF 的消息自动交给 Gemini。多成员点名时由领队统筹。
- **历史对话多 AI 交接**：导入并开启 handoff 时，同时激活除上下文所属方之外的另外两个 AI（Codex 来源 → DeepSeek + Gemini；DeepSeek 来源 → Codex + Gemini），各自只读阅读并给出结论。
- **拖拽附件**：输入框支持拖拽/粘贴文件、图片、视频，带预览与移除；消息中以缩略图/视频/文件卡片展示；附件暂存在工作区 `.workgroup/uploads/`，DeepSeek/Codex 可按路径读取，Gemini 直接接收媒体内容。
- **API Key 设置**：模型卡片中可设置/清除 Gemini API Key；密钥保存在 DSH 凭据（`GEMINI_API_KEY`），不进入群聊、状态文件或客户端回显。
- 新增 Gemini API 客户端、上传/资源路由与 24 项离线测试（含三成员路由、附件、上下文双激活、密钥存储等）。

### 已知限制

- Gemini 当前为直接 API 成员，不在本机执行文件写入或命令；改文件/跑测试仍由 DeepSeek 领队或 Codex 负责。
- Gemini 内联媒体总大小约 18 MiB、请求体约 20 MiB；更大的视频需压缩或拆分（上传文件本身上限 200 MiB，仍可作为普通附件保存）。
- 使用 `gemini-4-*` 等前沿模型需要可用的付费 API Key / AI Pro API credits；免费层级通常只能用 `gemini-3.5-flash` 等 Flash 模型。
- 历史对话导入来源仍为 Codex 与 DeepSeek；尚不支持导入 Gemini/Antigravity 历史记录。

## [0.2.0] - 2026-12-27

### 新增

- 消息撤回：在群聊中撤回自己发送的消息；二次确认后清除消息内容并保留「你撤回了一条消息」标记。
- 撤回时自动取消由该消息直接创建且尚未开始的 `@codex` 任务；尚未送达领队的排队唤醒会被跳过。
- 运行中的直接 Codex 任务拒绝撤回（提示先在任务栏取消）；已经开始/已完成的 AI 处理不会回滚。
- 消息撤回的新增测试，测试总数增至 20 项；README 与架构文档补充撤回语义、限制与 RPC。

### 变更

- 直接 `@codex` 的用户消息会记录对应任务 ID，便于撤回时联动取消排队任务。
- 新增 RPC `recallMessage`；状态规范化会清除已撤回消息的正文和敏感元数据。

## [0.1.0] - 2026-12-27

首个公开版本，包含：

### 新增

- DSH 侧边栏「Codex 工作组」双 AI 房间：DeepSeek 领队与本地 Codex CLI 协作。
- DeepSeek 领队负责分流、小任务处理、任务派发和 Codex 结果自动审查；Codex 使用串行任务队列执行复杂任务。
- Codex 完成后自动把结果贴回群聊，并默认最多自动复查 2 轮；支持取消、重试和 `waiting_quota` 等待。
- 从 Codex CLI 错误文本识别限时额度，保存恢复时间；到点自动续跑（可关闭），失败时使用保守的 30 分钟回退间隔。
- 右侧「模型与思考」卡片：可分别切换 DeepSeek 领队与 Codex 的模型和思考强度。
- Codex 模型目录中的 `gpt-6.3-astra` + `persistent`（「持续思考」）快捷启用；普通任务超时放宽到约 24 小时，只读交接任务自动降为 `high`。
- 历史对话导入：支持 Codex 与 DeepSeek 会话，导出阅读版 Markdown、完整原始记录和 DeepSeek 图片资源到工作区 `.workgroup/contexts/`。
- 交接默认只读：Codex 对话交给领队进行只读整理；DeepSeek 对话交给 Codex 的 `read-only` handoff 任务；用户确认后再执行下一步。
- `workgroup_send`、`workgroup_inspect`、`workgroup_control` 桥接工具，以及只提供给领队的 `workgroup_dispatch_codex`。
- 中文/英文 UI，本地状态持久化、任务日志和零依赖测试套件。

### 已知限制

- 单房间、Codex 串行队列；不支持多房间或 Codex 并发。
- 主要在 Windows + Codex Desktop（MSIX）上开发与验证；其他平台只有部分回退逻辑，尚未实测。
- 自动续跑依赖 DSH 进程持续运行；DSH 重启、机器休眠或中断会打断正在运行的 Codex 任务。
- 模型目录、思考强度和额度都以本机 DSH/Codex 配置为准。
