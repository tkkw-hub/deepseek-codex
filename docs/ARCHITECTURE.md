# 架构说明

本文面向维护者和想要扩展插件的开发者。用户安装与使用请看仓库根目录的 [README](../README.md)。

## 设计目标

1. **把正确的任务交给正确的 AI**：DeepSeek 领队先分流，小任务自己处理；Codex 只接需要本地代码执行和验证的任务。
2. **可信的闭环**：Codex 的结果必须经过领队基于文件和测试的审查，而不是直接把“完成”贴给用户。
3. **不丢任务**：串行队列、持久状态、额度等待与自动续跑、重启后的任务重新排队。
4. **上下文可交接**：老对话不得直接变成新的执行命令；默认先只读阅读、整理和确认。
5. **模型可控**：三个 AI 的模型和思考强度（适用时）都可以从界面切换，但切换必须可验证、可恢复，且不覆盖用户的全局配置。

非目标：

- 多房间、多租户或公网远程协作；
- 多个 Codex 任务并发；
- 在 Codex 运行中途同步调用领队；
- 替代 DSH 或 Codex 的权限系统/沙箱。

## 总览

```mermaid
flowchart LR
    subgraph Browser["DSH Web Client"]
        UI["工作组 UI (client.js)"]
    end

    subgraph Host["DSH Host 插件"]
        IDX["index.js（入口 / RPC / 桥接工具）"]
        ENG["WorkgroupEngine"]
        PROMPTS["prompts.js"]
        CODEX["codex.js"]
        GEMINI["gemini.js"]
        CONTEXTS["contexts.js"]
        MODELS["models.js"]
        STATE["state.js"]
        UPLOADS["uploads.js"]
        TOOLS["tools.js"]
    end

    UI -->|"POST /api/workgroup/*"| IDX
    IDX --> ENG
    ENG --> PROMPTS
    ENG --> CODEX
    ENG --> GEMINI
    ENG --> CONTEXTS
    ENG --> MODELS
    ENG --> STATE
    ENG --> UPLOADS
    ENG --> TOOLS
    TOOLS --> AGENTS["普通 DSH 会话 / 领队 / 其他 Agent"]
    CODEX --> CLI["codex exec --json"]
    GEMINI --> GAPI["generativelanguage.googleapis.com"]
    CLI --> WORKSPACE["用户工作区"]
    AGENTS --> WORKSPACE
```

插件由两个半边组成：

- **Host 半边**（`index.js`）：注册浏览器 RPC、把桥接工具挂到受信任的 DSH 根会话、启动 `WorkgroupEngine` 并管理生命周期。
- **Client 半边**（`client.js`）：在 DSH 侧边栏注册「工作组」面板，渲染群聊、任务、模型选择和上下文导入；通过同源 `POST api/workgroup/<method>` 与 Host 通信。

## 模块清单

| 文件 | 职责 |
| --- | --- |
| `index.js` | 插件入口；注册 18 个 RPC 路由（含 `cancelGemini`）和 2 个上传/资源 HTTP 路由（`/api/workgroup/upload`、`/api/workgroup/asset`）；向符合条件的 Agent 附加桥接工具；监听 `agent/created`、`agent/disposed` 并周期扫描；启动/释放 engine |
| `client.js` | React（通过 DSH 的 `react` 运行时）界面：侧栏布局、消息 markdown、过程与中文思维链展开、任务操作、模型双后端分组与本机额度卡片、导入交接目标选择、设置、中英文词条和样式 |
| `host/engine.js` | 核心状态机：房间消息、领队单模型分流、Codex 队列与防重复派单、Gemini 双后端调度（`agy:*` 本机 Antigravity 与 Gemini API）、自动审查、额度、模型切换、上下文导入、RPC 分发、状态读写 |
| `host/antigravity.js` | 本机 Antigravity (`agy`) 运行器：CLI 自动探测、`agy models`/`agy usage` 解析、每次运行独立的临时只读 `permissions.deny` 文件与 `--sandbox`、`stream-json` stdin/stdout 流式解析、`<thinking>` 中文思维链分离、超时/取消与进程树清理 |
| `host/codex.js` | 定位 Codex CLI；`codex exec --json` 参数和进程管理；解析 JSONL 进度、最终文本、错误和额度；**活动感知超时**（硬上限 + 无输出看门狗）/中止/进程树清理 |
| `host/gemini.js` | 直接 Gemini API 客户端：模型清单、curl 传输（Key/代理只在临时 config 文件）、内联图片/视频/音频/PDF、文本附件、18MiB 媒体/20MiB 请求体限制、错误映射与超时/中止 |
| `host/uploads.js` | 附件分类（image/video/audio/pdf/text/file）、安全文件名、工作区 `.workgroup/uploads/` 流式暂存、路径校验、展示安全 Content-Type |
| `host/contexts.js` | 列出 Codex 线程和 DSH 会话；过滤不可见记录；导出阅读版和原始记录；解析 Codex rollout 与 DSH 事件；复制 DeepSeek 图片 |
| `host/models.js` | 读取 Codex 配置/模型目录与 DSH provider 模型；解析、校验模型与思考强度；只读交接的强度降级 |
| `host/prompts.js` | 领队与 Gemini 角色提示词；用户唤醒、审查、Codex 任务、Gemini 直接/领队咨询/上下文交接、只读交接与上下文简报 |
| `host/quota.js` | 从错误文本中提取额度限制与恢复时间；计算等待/回退时间 |
| `host/state.js` | 状态默认值、规范化、裁剪和原子写盘 |
| `host/tools.js` | 给模型调用的桥接工具：`workgroup_send`、`workgroup_inspect`、`workgroup_control`，以及只给领队的 `workgroup_dispatch_codex`、`workgroup_ask_gemini` |
| `tests/run-tests.mjs` | 零依赖测试，覆盖纯函数和 engine 的队列/审查/模型/导入链路 |

## 运行时生命周期

1. DSH 加载 bundle 的 `cordis.patch.yml`，激活 `@local/codex-workgroup`。
2. `index.js` 的 `apply`：
   - 创建 `WorkgroupEngine`，读取 `state.json`（不存在时按默认状态创建）；
   - 注册 `/api/workgroup/*` RPC、流式上传路由和附件预览/下载路由；
   - 为当前已存在的根会话挂载桥接工具，并监听后续 `agent/created`；
   - 在 `ctx.effect` 中启动 engine 和每 5 秒一次的在线 Agent 扫描。
3. `WorkgroupEngine.start()`：
   - 订阅 session/agent 事件；
   - 每 10 秒执行一次 `tick()`；
   - 把上次进程中断遗留的 `running` 任务重新置为 `queued`；
   - 解析 Codex 可执行文件、启动领队 worker（失败时按退避重试）、刷新 Gemini 凭据可用性、启动队列泵。
4. 领队 worker 就绪后：
   - 只允许领队工具白名单 + `workgroup_dispatch_codex`；
   - 若用户保存了领队模型选择，则校验并应用到领队 Session；
   - 领队 Session 标题被固定为「Codex 工作组领队」，方便在 DSH Session 列表里识别。
5. 插件卸载/DSH 关闭时，`dispose` 会中止正在运行的 Codex 子进程、清理定时器、移除工具并释放领队 Session。

### 领队 worker 的启动保护

- worker 创建后会检查实际工具名，只允许 `LEAD_ALLOWED_TOOLS` + `workgroup_dispatch_codex`。若发现隔离未生效（例如预设工具尚未挂载完），会释放 worker 并按退避重试，避免领队拿到过宽的权限。
- 若 DSH 重启时 worker Session 已恢复，会用 `agentOptions` + `agent.model.select` 重新应用保存的模型选择。

## 消息、任务和审查流程

```mermaid
sequenceDiagram
    participant U as 用户
    participant UI as 工作组 UI
    participant E as WorkgroupEngine
    participant L as DeepSeek 领队
    participant C as Codex CLI

    U->>UI: 消息 / @codex
    UI->>E: POST /api/workgroup/send
    alt 仅 @codex
        E->>E: 创建 Codex 任务并排队
    else 普通消息或同时点名
        E->>L: 入队唤醒提示（含工作目录、额度、任务摘要、上下文路径）
        L->>E: workgroup_dispatch_codex({ task, title })
        E->>E: 创建 Codex 任务并排队
    end
    E->>C: codex exec --json（每次一个任务）
    C-->>E: JSONL 进度 / 结果 / 错误
    E->>UI: 更新消息与任务状态
    opt 自动审查开启且非 handoff
        E->>L: 自动审查唤醒（任务说明 + Codex 汇报 + 证据要求）
        L->>E: 审查结论 / 修复任务 / 主动建议
    end
```

### 路由规则（领队统一单模型分流）

- 只出现 `@codex`：直接创建 `source: user` 的 Codex 任务，不先唤醒领队；完成后（若自动审查开启）再唤醒领队审查。
- 只出现 `@gemini`：直接交给当前选中的 Gemini 成员模型（`agy:*` 走本机 Antigravity 只读运行器，其余走 Gemini API）；不唤醒领队。
- 没有点名（包括附带图片/视频/音频/PDF/文件的消息）、只出现 `@deepseek` / `@lead`，或同时点名多个成员：统一唤醒领队（注入实时 `Codex 状态` 与 `Gemini 成员状态`），由领队判断并选定唯一最合适的模型处理（自己完成、调用 `workgroup_dispatch_codex` 或调用 `workgroup_ask_gemini`），避免两个模型同时干同一件任务。仅当领队自身处于错误离线状态且消息带媒体附件时，才降级直达已就绪的 Gemini 成员。
- 历史对话导入（`importContext`）：默认仅唤醒 DeepSeek 领队（`targets: ['deepseek']`）做只读阅读并推荐下一步交接对象，避免多个模型同时重复阅读同一份长历史；调用方仍可通过 `targets` 显式指定 `codex` 或 `gemini`。
- 消息中的 `[WG_INTERNAL kind=...]` 是由系统附加在领队消息末尾的内部标记，解析时取最后一个，用户输入无法覆盖。

### 三模型分工与 Gemini 成员

| 成员 | 运行方式 | 职责 | 触发 |
| --- | --- | --- | --- |
| DeepSeek 领队 | 隐藏 DSH Agent Session（`openWorker`） | 统筹、拆解、小任务、直接工具操作、自动审查、上下文接手/汇总 | 默认消息、`@deepseek`、多成员点名、Codex 完成后的回顾 |
| Codex | `codex exec --json` 串行队列 | 重编码、多文件改动、真实运行验证、只读交接任务 | `@codex`、`workgroup_dispatch_codex`、DeepSeek 来源上下文交接 |
| Gemini | 直接 Gemini API 调用（`ctx.geminiQueue` 串行、不与 Codex 共享队列） | 多模态（图/视频/音频/PDF）、长上下文、资料研究、第二意见/交叉复核 | `@gemini`、带媒体附件且无点名的消息、`workgroup_ask_gemini`、Codex 来源上下文交接 |

- **不是 DSH Agent**：Gemini 没有工作区写工具或命令执行能力，不会出现在 DSH Session 列表；其 `author: "gemini"` 消息由 `addMessage` 直接写入房间。
- **队列与状态**：`geminiQueue`/`geminiPending`/`geminiActive`/`geminiError`/`geminiConfigured`；`geminiRequest` 是测试替换缝。`members.gemini` 暴露 `status: idle|working|error|unconfigured`、`model`、`configured`、`queued`、`error`。
- **API Key**：`resolveGeminiKey()` 依次读 `config.geminiApiKey`（测试用）、DSH 凭据 `GEMINI_API_KEY`、进程环境 `GEMINI_API_KEY`；`setGeminiKey` RPC 通过 `ctx.credentials.set` 写入，`clearGeminiKey` 清除；`publicState()`/消息/客户端均不返回 Key。真实调用由 `gemini.js` 通过本机 `curl` 发往 Gemini，Key 与代理只写 private 临时 config 文件并清理，不出现在 argv/日志。
- **模型**：`GEMINI_MODELS`（默认 `gemini-3.5-flash`，另含 lite/3.8/4-*）；`setModel({target:"gemini"})` 校验并写入 `settings.geminiModel`；Gemini 分析中拒绝切换。`gemini-4-*` 等模型依赖付费 API Key/AI Pro API credits，免费层级会返回 429。
- **网络**：直连中国大陆通常不可用；`resolveSystemProxy()` 读取 `HTTPS_PROXY`/`HTTP_PROXY`/`ALL_PROXY`，否则 Windows 注册表 `ProxyEnable/ProxyServer`。Gemini 调用在 `ctx.geminiQueue` 中异步执行；`send` RPC 立即返回，回复稍后以 `author:"gemini"` 消息出现；`workgroup_ask_gemini` 工具会等待并把答复返回领队。
- **上下文交接**：来源为 Codex 时交接给 DeepSeek + Gemini；来源为 DeepSeek 时交接给 Codex + Gemini。Gemini 交接把阅读版正文（裁剪）内联进提示（它不能读本机路径），要求只读、给出独立观察、风险、证据缺口和下一步建议；不会把 Gemini 结果自动送进 Codex 自动审查。
- **撤回**：直接 `@gemini` 的用户消息在排队/执行检查 `isMessageRecalled`；撤回后不再写入 Gemini 回复。已产生的 Gemini 回复、领队记忆和 API 侧日志不回滚。

### 消息撤回

- `recallMessage({ messageId })` 只接受 `author: "user"` 的消息；其他作者返回 `workgroup/not-own`。
- 撤回时清空 `text` 和敏感 `meta`，设置 `recalled: true` / `recalledAt`，并在 `messages` 中原位保留一条标记（UI 显示「你撤回了一条消息」）；状态规范化也会对已撤回消息执行同样的清理。
- 直接 `@codex` 的用户消息在创建任务后会记录 `meta.taskId`：
  - 任务处于 `queued` / `waiting_quota` 时，撤回会调用 `cancelTask` 自动取消；
  - 任务处于 `running` 或已请求取消时，撤回被拒绝，并提示先在任务栏取消任务；
  - 任务已完成/失败/取消时只移除消息内容，任务记录、结果与日志保留。
- 领队路由的用户消息在 `enqueueWorkerWake(prompt, sourceMessageId)` 时携带消息 ID；排队中的唤醒会在 `ensureWorker` 前后检查 `isMessageRecalled`，若消息已撤回则跳过投递。已经调用 `agent.followup` 送达领队的消息无法收回。
- 撤回不改变领队 Session 记忆、Codex 任务内容/日志或工作区中已经产生的改动；这是显示层与排队层的撤回，不是语义回滚。

### 队列与状态

- 一个 Codex 串行队列；任务状态：`queued`、`running`、`waiting_quota`、`done`、`failed`、`cancelled`。
- 创建任务时保存：标题、完整任务说明、来源、父/根任务、轮次、创建/开始/结束时间、尝试次数、错误、进度、命令摘要、日志路径、Codex thread id、原始请求、审查时间等。
- 完成 Codex 任务后：
  - 把最终文本作为 Codex 消息写回房间；
  - 非 `handoff` 且 `autoReview` 开启时，将审查提示入队给领队；
  - `handoff` 跳过自动审查；
  - 记录审查轮次；普通模式（`continuousMode=false`）领队继续派单时受 `maxAutoReviewRounds`（默认 2）限制。
- **长任务超时**：
  - `runCodex` 使用两个计时器：`timeoutMs` 硬上限（默认 4 小时）和 `idleTimeoutMs` 无输出看门狗（默认 30 分钟；任意 stdout/stderr 输出会重置）；`timeoutKind` 为 `hard` 或 `idle`。
  - `persistent`（仅普通任务、非 `handoff`）使用 `max(codexTimeoutMs, 24h + 5m)` 硬上限并关闭无输出看门狗；`handoff` 仍会降级为 `high` 并使用普通超时。
  - 超时后 `finishTaskFailure` 写入错误（附带“已完成的改动会保留 + 重试/拆分/persistent”提示）；若 `autoReview` 开启且任务非 `handoff`，`notifyLeadOfTimeout` 会以 `buildTimeoutPrompt` 唤醒领队一次，要求检查部分成果、向用户解释原因并优先把剩余工作拆成更小任务；关闭自动审查时不额外唤醒。
  - `retryTask` 清除 `task.timeoutKind` 并重新排队；任务原有工作区改动保留。
- 取消运行中任务会中止子进程并清理进程树（Windows 使用 `taskkill /T /F`）。
- 进程中断恢复：`start()` 会把遗留的 `running` 任务改为 `queued` 并重新运行整个任务；不续接旧 Codex 线程。

### 持续工作模式（DeepSeek 调度 + Codex Max）

- **目标**：Codex 保持当前 **Max** 思考强度，不依赖 `persistent`；由 DeepSeek 领队在每个子任务完成后判断下一步并派发下一段 Max 任务，达到类似 persistent 的连续推进效果。
- **链**：初始任务为根任务（`rootTaskId` = 自身）；审查后派发的跟进任务继承 `rootTaskId`，`round` 递增（`parentTaskId` 指向刚审查的任务）。链开始时间取根任务 `startedAt`；`reviewContinuousInfo(task)` 计算已运行时间、最低目标、单次上限与 Codex 当前强度。
- **审查提示**（`buildReviewPrompt`）：持续模式下附加根任务完整目标（非首轮）、已运行时间、`continuousMinMs` / `continuousMaxMs`、剩余时间、第几轮跟进与安全轮次；明确要求领队保持 Codex 当前 Max 强度、不要切 persistent；总目标未完成且额度正常时立即派下一项可验收子任务，不要停下等用户确认；目标完成/额度不足/受阻时收尾。
- **派单限制**（`dispatchFromLead`）：持续模式忽略 `maxAutoReviewRounds`，允许在 `elapsed < continuousMaxMs` 且 `round < CONTINUOUS_MAX_ROUNDS`（20）时继续派单；超时或超轮次返回 `workgroup/review-limit`，要求领队收尾。普通模式仍按 `maxAutoReviewRounds`。
- **默认值**：`continuousMode=true`、`continuousMinMs=90min`（1.5 小时）、`continuousMaxMs=4h`（4 小时）。可通过 `set_settings` 调整（10 分钟–24 小时，max ≥ min）；界面「协作设置」提供开关。
- **依赖与边界**：持续模式只在 `autoReview` 开启且任务非 `handoff` 时触发；`autoReview=false` 时不自动推进。最低 1.5 小时是“只要总目标未完成且额度正常就不要提前收工”的目标，不是强制空转；总目标提前完成、额度不足、用户取消或领队判断受阻时可以提前收尾。每个子任务仍受 4 小时硬上限和 30 分钟无输出看门狗约束；持续模式只通过提示词要求领队保持 Max、不自动切 persistent；若用户手动选择 persistent，子任务仍按 24 小时规则运行。

### 额度等待与自动续跑

- `codex.js` 从 JSONL 错误、stderr 和退出状态解析 usage limit / quota 文案。
- `quota.js` 支持绝对时间、相对时间等文本；解析失败时使用 `quotaRetryFallbackMs`（默认 30 分钟）。
- 等待中的任务置为 `waiting_quota`，保存 `resumeAt` 和错误信息；到点由 `tick()` 重新入队（`autoResume` 开启时）。
- 关闭自动续跑时，用户可在任务列表手动继续；`clearQuotaManually()` 会清除额度状态，并根据 `autoResume` 决定是否立即重新排队。
- 限额状态来自工作组自己的 Codex 任务输出，不是 Codex 官方额度 API；在 Codex Desktop 里单独耗尽额度，要到下一次工作组运行 Codex 时才会被识别。

## 多会话与实时思维链

### 会话模型

- 活动会话 = 顶层 `state.room/messages/contexts/nextSeq`；非活动会话 = `state.sessions[]` 快照。`room.id` 是会话 ID（旧状态为 `main`，新会话为 `conv-N`）。
- **任务全局**：`state.tasks` 所有会话共享，`task.sessionId` 标记归属；全局串行 Codex 队列仍一次只运行一个任务，跨会话不并行。
- **切换流程**：`switchSession()` → 检查领队/Gemini 空闲 → `releaseLeadWorkerForSwitch()`（释放当前隐藏领队 Agent 句柄，保留其 Session 以便恢复）→ 保存当前快照 → 提升目标快照 → 清理实时态/待上传附件 → `startWorkerWithRetry()` 打开目标会话领队 → `resumePendingForActiveSession()`。
- **后台执行**：切走后运行中任务继续；`startTask()` 使用 `task.sessionId` 对应会话的工作目录与上下文；完成/失败/取消/额度消息通过 `addMessage(..., task.sessionId)` 写入原会话。后台任务完成时 `autoReviewPending=true`（非 `handoff` 且开启自动审查）；超时 `timeoutNoticePending=true`，切回时补发。DeepSeek 领队或 Gemini 正在当前会话运行时阻止切换，避免打断正在生成的回复。
- **会话操作**：`sessionCreate/sessionSwitch/sessionRename/sessionDelete`；删除会拒绝有活动任务（`queued/running/waiting_quota`）的会话，并清理该会话终态任务。最多保留 20 个非活动快照。

### 实时思维链

- `engine.live`（内存，不持久化）包含三成员状态；`publicState().live` 裁剪后给客户端轮询。
- **DeepSeek**：`onSessionEvent` 维护轮次/工具；`onAssistantStream` 消费 `agent/assistant-stream` 的 `start/chunk/end` 帧，累积 `reasoning-delta`、`text-delta`、`tool-call-delta`；`turn/end` 时把 `thinking` 写入 `meta.thinking`。非流式/未发 delta 时从 `assistant/message` 的 `reasoning` block 兜底。
- **Codex**：`codex.js` 把 `agent_message` commentary 与 `reasoning` item 收集为 `thinking`，并通过 `onUpdate({kind:'thinking'})` 流式更新；`onCodexUpdate` 同步 `live.codex` 并保存到最终 Codex 消息的 `meta.thinking`；仍保留 `meta.process`。
- **Gemini**：`gemini.js` 流式走 `streamGenerateContent?alt=sse`，`onDelta({kind:'thought'|'text'})` 驱动 `live.gemini`；返回 `thinking` 摘要写入 `meta.thinking`；流式早失败自动回退非流式，部分文本后中断抛 `gemini/stream-interrupted`。

## 状态与持久化

`state.json` 的主要结构：

```text
version            状态版本（STATE_VERSION = 5）
revision           单调递增修订号，供 UI 对比
room               id/name/workspace/workerSessionId/workerPreset/createdAt
quota              limitedUntil/message/updatedAt/lastResetText/fallback
settings           autoReview/autoResume/codexSandbox/codexExecutable
                   leadProvider/leadModel/leadReasoningEffort
                   codexModel/codexReasoningEffort/geminiModel
                   quotaRetryFallbackMs/codexTimeoutMs/codexIdleTimeoutMs/maxAutoReviewRounds
                   continuousMode/continuousMinMs/continuousMaxMs
messages           最近消息（最多 600 条）
tasks              Codex 任务（最多 80 个；活动任务优先保留）
contexts           已导入上下文元数据（最多 40 条）
sessions           非活动会话快照（最多 20 个；含各自 room/messages/contexts/nextSeq）
nextSessionNumber  下一个会话编号
nextSeq            下一条消息序号
nextTaskNumber     下一个任务编号
```

- 状态目录：`$DSH_HOME/codex-workgroup`（未设置时为 `~/.dsh/codex-workgroup`）；可用插件 `config.stateDir` 覆盖。
- 写盘采用同目录临时文件 + rename；遇到文件被短暂锁定时回退到直接写入。
- 撤回的消息保留 `recalled: true`、`recalledAt` 和最少元数据（`via` / `taskId`），正文与其余元数据会清空；`normalizeState` 会再次执行同样的清洗。
- 用户消息的 `meta.attachments` 保存 `{id,name,kind,mime,size,relPath}`；`normalizeState` 校验并保留该形状；撤回时整段 `meta` 清空，因此附件引用会移除（磁盘文件保留）。
- 上下文条目保存 `owner`（归属成员，默认 `source`）、`targets`（实际接收方数组）和兼容字段 `target`（`targets[0]`）。旧状态的 `target` 会迁移为 `targets: [target]`，不会追加以往未参与的成员。
- 普通任务默认 `codexTimeoutMs=4h`、`codexIdleTimeoutMs=30m`；v2 状态里保存的旧默认 30 分钟（`1800000`）在升级到 v3 时迁移为 4 小时，显式设置的新值（含 30 分钟、`0` 关闭看门狗）在后续加载中保留。超时/看门狗可在 `workgroup_control` 的 `set_settings` 中调整并校验（1 分钟–24 小时，`0` 仅用于关闭无输出看门狗）。
- 持续工作模式默认 `continuousMode=true`、`continuousMinMs=90m`、`continuousMaxMs=4h`；v4 升级会为旧状态自动补全这三个字段；`continuousMinMs` / `continuousMaxMs` 允许 10 分钟–24 小时，且上限不能小于最低目标。
- **多会话**：活动会话使用顶层 `room/messages/contexts/nextSeq`；切换时把当前会话写入 `sessions` 快照，并把目标快照提升为顶层；任务为全局列表，每条带 `sessionId`（旧任务迁移为当时活动会话）。`sessions` 不包含活动会话，UI 通过 `sessionSummaries()` 得到「活动 + 非活动」列表。
- **后台 Codex**：任务执行按 `task.sessionId` 选择工作目录/上下文与消息落点；切走后任务继续执行，完成后消息写入原会话并置 `autoReviewPending`（超时则 `timeoutNoticePending`），切回时 `resumePendingForActiveSession()` 唤醒领队补审查/通知。DeepSeek 领队与 Gemini 属于活动会话运行时，正在运行时阻止切换/新建/删除。
- **实时思维链**：`live` 为内存态（不写状态），`publicState().live` 包含 `deepseek` / `codex` / `gemini`。DeepSeek 订阅 `agent/assistant-stream` 的 `reasoning-delta` / `text-delta` / `tool-call-delta`；Codex 的 `thinking`/进度/过程通过 `onCodexUpdate` 更新；Gemini 通过 `onDelta` 更新。消息完成时写入 `meta.thinking`，供客户端折叠展示。
- 裁剪只影响状态中的消息/任务/上下文元数据，不删除工作区里的 `.workgroup/contexts/` 文件，也不删除 DSH/Codex 的原始会话。
- `normalizeState` 为旧状态补全字段、修正类型和排序；升级状态结构时应递增 `STATE_VERSION` 并保持向后兼容。

## 模型与思考强度

### Codex

1. 读取 `~/.codex/config.toml` 顶层 `model` / `model_reasoning_effort`（忽略 profile/插件段）；可用 `CODEX_HOME` 改变 Codex 主目录。
2. 读取 `~/.codex/models_cache.json`，只向 UI 展示 `visibility != hide` 的模型；当前的配置/显式模型即使隐藏也会保留在选项里。模型携带 `supported_reasoning_levels` 和 `default_reasoning_level`。
3. 未手动选择时跟随顶层配置；手动选择保存在 `settings.codexModel` / `codexReasoningEffort`。显式选择优先于配置。
4. 任务启动时把生效的模型/强度写入 `codex exec` 参数：
   `--model <model> --effort <effort>`；未选择时也解析配置后传入，使 UI 显示的当前选择与实际运行一致。
5. `validateCodexSelection` 在切换时校验模型存在、强度受支持；`gpt-6.3-astra` 支持 `low/medium/high/xhigh/max/ultra/persistent`。
6. 普通任务如果生效强度是 `persistent`，超时取 `max(codexTimeoutMs, 24h + 5min)` 且关闭无输出看门狗；`handoff` 只读任务会自动把 `persistent`/`ultra` 降到 `high`，并使用常规 4 小时上限 + 30 分钟无输出看门狗。

### DeepSeek 领队

1. `modelOptions` 通过 DSH `llm.listProviders()` / `listModels()` / `resolveModelInfo()` 读取当前 profile 的 provider、模型和推理强度；模型列表可能包含 `deepseek-account`、`openai-codex`、`local-ollama` 等。
2. 当前选择优先取领队 Agent 的 `agent.model.current()`；否则取保存的显式设置，再否则取 `agentDefaultModel.currentSelection()`。
3. 切换时：
   - 校验 provider、模型和强度；
   - 调用 `llm.resolveCallConfig(selection)` 验证调用配置；
   - 用 `agent.model.select(selection)` 应用到领队 Session（不调用 session-controller 的默认模型保存逻辑，因此不改 DSH 全局默认）；
   - 保存到 `settings.leadProvider/leadModel/leadReasoningEffort`，并在重启恢复 Session 时重新应用。
4. `agent.model.select` 从下一个模型步生效；领队运行中会拒绝切换。Codex 运行中不阻止领队切换。

### 为什么 `persistent` 只在 Codex 分组

验证环境中 DSH 的 `openai-codex` 目录包含 GPT-6 Astra 等模型，但它们的推理强度最高为 `max`；`persistent` 出现在 Codex CLI 的模型目录（`gpt-6.3-astra`）中。因此界面不做伪造映射：需要 GPT-6.3-Astra + `persistent` 时使用 Codex 分组；领队分组只展示 DSH 实际声明的强度。

### Gemini

- `GEMINI_MODELS` 为插件内置的 7 个模型（默认 `gemini-3.5-flash`，另含 `gemini-3.5-flash-lite`、`gemini-3.8-flash` 与 `gemini-4-neon/carbon/hydrogen/helium`）；`modelOptions` 返回 `gemini` 分组，`setModel target:"gemini"` 校验后保存 `settings.geminiModel`。
- 不接入 DSH `llm` 路由：Gemini 由 `gemini.js` 直接调用 Google Generative Language API；DSH 的 `google` provider 未配置，也不要求配置。
- 免费层级通常只允许 Flash 模型；`gemini-4-*` 需要付费 API Key 或 AI Pro 的 Gemini API credits。插件只负责转发请求并呈现错误（401/403/429 等）。
- 运行中（`geminiActive > 0`）拒绝切模型；切换从下一条 Gemini 消息/交接生效。

## 历史对话导入

### 来源枚举

- **Codex**（`listCodexContexts`）：
  - 读取 `~/.codex/state_*.sqlite`（优先 `state_5.sqlite`）的 `threads` 表；需要 rollout 文件仍存在；
  - 过滤 Guardian review、内部子代理、工作组自己派出的任务、测试探针等；
  - 按更新时间倒序，限制返回数量。
- **DeepSeek**（`listDeepSeekContexts`）：
  - 通过 DSH `sessionQuery` / `sessionController` 列出 Session；
  - 只保留与 DSH 侧边栏一致的用户根会话，过滤 QQ 预设、子代理、侧边会话、临时目录下的自测会话、工作组隐藏领队会话；
  - 标题清洗后展示。

### 导出

导出到 `<workspace>/.workgroup/contexts/`：

- `<name>.md`：可读 Markdown。包含统计、用户消息索引、正文、工具调用（名称、参数、输出摘要）、DeepSeek 压缩摘要、图片引用。工具参数 > 6000 字符或输出 > 8000 字符时截断并标注原始位置。
- `<name>.raw.jsonl`：完整原始记录。Codex 使用原始 rollout；DeepSeek 使用 Session 事件逐行 JSONL。
- `<name>.assets/`：DeepSeek 历史引用的图片二进制。

文件名由时间、清洗后的标题、短 id 组成，避免冲突并限制路径长度。旧的上下文元数据超过 40 条时从状态中裁剪，但文件仍保留，需要手动清理。

### 交接

- `importContext` 写入导出文件后，按 `targets` 逐成员激活；默认（`handoff: true` 且 Gemini 已配置）激活**除 `source` 之外的所有成员**：
  - **Codex → DeepSeek + Gemini**：DeepSeek 通过 `buildContextHandoffPrompt` 被唤醒（只读准备）；Gemini 通过 `buildGeminiContextHandoffPrompt` 读取内联阅读版并给出独立观察；不创建 Codex 任务。
  - **DeepSeek → Codex + Gemini**：创建 `kind: handoff`、`source: handoff`、`sandboxMode: read-only` 的 Codex 任务（`buildCodexHandoffBody`，跳过自动审查）；同时 Gemini 独立阅读；不唤醒 DeepSeek。
  - 旧/未配置 Gemini 时只激活原来的单个 AI，保持兼容。
- `args.targets` 可显式指定接收方子集；`handoff: false` 时只写文件，不激活任何 AI。
- Gemini 的交接输出直接写入房间，不进入 Codex 自动审查循环；DeepSeek 的交接提示会说明 Gemini 正在并行阅读。
- 后续普通任务/审查提示词会附带 `contextBriefingLines` 中最近的上下文路径，供 AI 自行决定是否读取。

安全说明：

- 只读交接是“降低误操作风险”，不是通用的数据防泄漏方案；
- 领队的只读准备是提示词约束，工具白名单仍包含写工具；
- 导入内容可能包含提示词注入，提示词明确要求把历史对话当作资料，但无法百分百保证模型不遵循其中内容；
- 导入文件可能很大，操作会占用内存/磁盘；建议一次只导入相关对话。

## RPC API

所有路由为 `POST /api/workgroup/<method>`，请求体 `{ "args": { ... } }`，响应为：

```json
{ "ok": true, "value": { } }
// 或
{ "ok": false, "error": { "code": "workgroup/...", "message": "...", "details": {} } }
```

路由通过 DSH 的 `ctx.connection.fetch.register` 注册，沿用 DSH Connection 的本地认证（不是独立公网 API）。UI 使用同源相对路径 `api/workgroup/<method>`。

| method | args | 说明 |
| --- | --- | --- |
| `state` | `{}` | 返回 `publicState()`：房间、设置、成员、额度、消息、任务、上下文、模型与运行时标记 |
| `send` | `{ text, attachments?: string[] }` | 发送用户消息（`attachments` 为上传返回的附件 ID）；按规则路由到领队、Codex 或 Gemini；文本可为空但必须带附件 |
| `recallMessage` | `{ messageId }` | 撤回自己发送的消息；清除正文并保留标记；按规则取消排队任务/唤醒 |
| `sessionCreate` | `{ name? }` | 新建会话并切换过去；领队/Gemini 忙时拒绝；Codex 任务继续后台运行 |
| `sessionSwitch` | `{ sessionId }` | 切换会话；保存当前快照、释放/恢复各自领队 Session、触发原会话延迟审查（Codex 运行中仍可切） |
| `sessionRename` | `{ sessionId?, name }` | 重命名活动或非活动会话 |
| `sessionDelete` | `{ sessionId? }` | 删除会话；活动任务或领队/Gemini 忙时拒绝；移除其消息/上下文/终态任务 |
| `setGeminiKey` | `{ apiKey }` | 通过 DSH `ctx.credentials.set` 保存 `GEMINI_API_KEY`；Key 不返回、不写状态 |
| `clearGeminiKey` | `{}` | 清除 DSH 凭据中的 `GEMINI_API_KEY` |
| `setWorkspace` | `{ workspace }` | 切换工作目录（无活动任务时） |
| `setSettings` | `{ autoReview?, autoResume?, codexSandbox?, codexTimeoutMs?, codexIdleTimeoutMs? }` | 修改协作设置与 Codex 超时/无输出看门狗（下一任务生效） |
| `cancelTask` | `{ taskId }` | 取消运行中任务或正在等待的任务 |
| `retryTask` | `{ taskId }` | 重试失败/取消的任务 |
| `contextSources` | `{ source: "codex" \| "deepseek" }` | 列出可导入对话 |
| `importContext` | `{ source, id, handoff? }` | 导出上下文；按需触发只读交接 |
| `modelOptions` | `{}` | 返回领队/Codex/Gemini 可选模型、强度与当前选择 |
| `setModel` | `{ target: "lead" \| "codex" \| "gemini", provider?, model, reasoningEffort? }` | 校验并切换模型/强度；`lead` 需要 `provider` |

### 上传与附件资源路由

除 JSON RPC 外，`index.js` 还注册两个同源 HTTP 路由（同样经 DSH Connection 认证）：

- `POST /api/workgroup/upload?name=<encoded>`：`requestBody: 'streaming'`；原样接收文件字节，`engine.registerUpload()` 调用 `saveUpload()` 校验/分类并写入 `<workspace>/.workgroup/uploads/<id>-<safeName>`；返回 `{ id, name, kind, mime, size, relPath }` 的公开子集，并暂存在 `engine.pendingUploads` 供下一次 `send` 消费。单文件上限 200 MiB，最多 8 个/消息。
- `GET /api/workgroup/asset?id=<attachmentId>`：只解析当前消息 `meta.attachments` 中出现过的 ID；校验路径必须位于 `.workgroup/uploads/` 且是普通文件；支持 Range（视频拖动进度），按 `kind` 给出安全的 `Content-Type`、`nosniff` 与 inline/attachment `Content-Disposition`。已撤回/被裁剪的消息无法再解析附件。

UI 每 1.2 秒轮询 `state`，使用 `revision`/时间信息更新界面。模型目录在模型卡片挂载时读取一次，可点「刷新模型列表」重新读取。

## 模型可用的工具

| 工具 | 注册位置 | 说明 |
| --- | --- | --- |
| `workgroup_dispatch_codex` | 领队 Agent 的 setup | 领队专用；创建 Codex 任务并受自动审查轮次限制 |
| `workgroup_ask_gemini` | 领队 Agent 的 setup | 领队专用；按问题/附件 ID 调用 Gemini，回复进群并作为工具结果返回；可默认最近用户附件 |
| `workgroup_send` | 受信任根会话 | 发送消息到工作组 |
| `workgroup_inspect` | 受信任根会话 | 只读摘要 |
| `workgroup_control` | 受信任根会话 | 设置、任务、上下文导入、模型切换等维护操作 |

准入规则（`index.js` 的 `bridgeToolEligibility`）：

- 不是工作组 worker 自身；
- `origin !== "subagent"`；
- `delegationDepth` 不大于 0（注意：某些 Desktop 重启后根会话的 depth 可能为 0，因此不能简单要求 `delegationDepth === 0` 的严格相等）；
- preset 不以 `qq` 开头；
- 领队只拿到 `workgroup_dispatch_codex`、`workgroup_ask_gemini`，不会拿到维护工具。

`workgroup_control` 的 action 与参数见 [README](../README.md#给-ai-的工具)。`set_model` 走与界面相同的 `engine.setModel` 校验和持久化路径。

## 领队工具限制

`LEAD_ALLOWED_TOOLS`（`host/engine.js`）：

```text
read, write, edit, apply_patch, glob, grep, pwsh,
read_image, web_search, web_fetch, skill, load_workspace_dependencies
```

再加上 `workgroup_dispatch_codex`、`workgroup_ask_gemini`。领队不能使用 QQ 消息、Agent Teams、Workflow、Subagent、计划任务、插件管理等工具。该限制通过 `agentCtx.tools.restrict({ allow })` 生效，并在 worker 启动后再次核对实际工具名；若不符合预期会停止该 worker，而不是带着过宽权限继续运行。

## 安全边界

- **Codex**：以 `--ask-for-approval never` 运行；`--sandbox` 控制可写范围。默认 `workspace-write`，`read-only` 和 `danger-full-access` 可由用户切换。插件不额外实现系统调用过滤。
- **DeepSeek 领队**：使用 DSH 当前权限预设；白名单是能力限制，不是沙箱。`handoff` 轮次只读靠提示词保证。
- **Gemini**：没有工作区/命令工具；但会把消息正文、附件媒体/文本、导入阅读版正文和上下文简报发送给 Google Gemini API。API Key 存于 DSH 凭据（`GEMINI_API_KEY`），不写状态/客户端；curl 的 Key/代理只在 private 临时 config 文件，不出现在 argv、日志或错误文本中。大媒体以 base64 内联，受 18MiB/20MiB 限制。
- **RPC**：没有自建鉴权/多租户；依赖 DSH Connection 的本地认证；不要把 DSH Web 暴露给不可信来源。
- **桥接工具**：任何符合条件的根会话都能发送任务、查看房间、修改设置；`workgroup_control` 是特权入口，QQ 会话和子代理被排除，但普通 DSH 根会话仍在信任范围内。
- **上下文文件**：工作区里的 `.workgroup/contexts/` 是普通文件，权限由操作系统/用户控制；不要提交到公开仓库。
- **上传附件**：工作区 `.workgroup/uploads/` 可供领队/Codex 通过文件工具读取；由 `uploads.js` 限制路径在目录内、文件名清洗、单文件 200MiB；资源路由只解析当前消息引用过的 ID，并拒绝符号链接/非普通文件。附件和 `.workgroup/` 已被 `.gitignore` 忽略；撤回只移除引用，不删除磁盘文件。
- **状态和日志**：包含消息、任务、路径、模型选择及可能的结果文本；在共享机器上应保护 `~/.dsh/codex-workgroup`。
- **外部服务**：请求和内容会发给 DeepSeek、Codex 和/或 Google Gemini 服务（取决于路由）；插件不实现脱敏或内容审查。

## 扩展点

- **新增模型能力**：Codex 方向依赖模型目录，DSH 方向依赖 provider；通常不需要改插件。若需自定义排序/可见性，修改 `host/models.js`。
- **新增工具**：在 `host/tools.js` 添加工具并在 `index.js` 的 `attach` 或领队 setup 中注册；更新 `README` 和测试。
- **新增 RPC**：在 `engine.handleRpc` 加分支，在 `index.js` 的 `routeMethods` 加名称，在 `client.js` 的 bridge 中调用；更新本文档。
- **新增状态字段/迁移**：改 `host/state.js` 的 defaults/normalize/trim；递增 `STATE_VERSION` 并兼容旧状态；更新 UI 和测试。
- **调整提示词**：修改 `host/prompts.js`；注意保留只读交接的安全约束与唤醒标记。
- **调整 UI**：`client.js` 是单文件 React/h 组件；新增 DOM 文案必须同时补 `zh`/`en` 词典。Styles 和 CSS 也在此文件。
- **新增上下文来源**：实现来源枚举和转录器并接入 `host/contexts.js`、`engine.contextSources/importContextInternal`；注意过滤内部会话和隐私。

## 已知取舍

- 使用轮询而不是 WebSocket/SSE 推送状态，换来实现简单、跨 DSH 客户端版本稳定；代价是约 1.2 秒延迟和少量重复请求。
- 领队 Session 是隐藏的 DSH Session，但会出现在 Session 列表并被固定标题；这样用户可以打开查看其推理/工具过程。
- 任务中断后重跑完整任务，换取实现简单与不依赖 Codex 线程恢复；代价是可能重复工作。
- 自动审查提醒领队“基于证据”，但无法在代码层面阻止模型跳过检查；提示词中还要求不声称未做过的验证。
- 模型目录/强度只做存在性和兼容性校验，不保证 provider 配额、速率限制或实际输出质量。
