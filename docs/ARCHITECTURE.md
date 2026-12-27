# 架构说明

本文面向维护者和想要扩展插件的开发者。用户安装与使用请看仓库根目录的 [README](../README.md)。

## 设计目标

1. **把正确的任务交给正确的 AI**：DeepSeek 领队先分流，小任务自己处理；Codex 只接需要本地代码执行和验证的任务。
2. **可信的闭环**：Codex 的结果必须经过领队基于文件和测试的审查，而不是直接把“完成”贴给用户。
3. **不丢任务**：串行队列、持久状态、额度等待与自动续跑、重启后的任务重新排队。
4. **上下文可交接**：老对话不得直接变成新的执行命令；默认先只读阅读、整理和确认。
5. **模型可控**：两个 AI 的模型和思考强度都可以从界面切换，但切换必须可验证、可恢复，且不覆盖用户的全局配置。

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
        CONTEXTS["contexts.js"]
        MODELS["models.js"]
        STATE["state.js"]
        TOOLS["tools.js"]
    end

    UI -->|"POST /api/workgroup/*"| IDX
    IDX --> ENG
    ENG --> PROMPTS
    ENG --> CODEX
    ENG --> CONTEXTS
    ENG --> MODELS
    ENG --> STATE
    ENG --> TOOLS
    TOOLS --> AGENTS["普通 DSH 会话 / 领队 / 其他 Agent"]
    CODEX --> CLI["codex exec --json"]
    CLI --> WORKSPACE["用户工作区"]
    AGENTS --> WORKSPACE
```

插件由两个半边组成：

- **Host 半边**（`index.js`）：注册浏览器 RPC、把桥接工具挂到受信任的 DSH 根会话、启动 `WorkgroupEngine` 并管理生命周期。
- **Client 半边**（`client.js`）：在 DSH 侧边栏注册「工作组」面板，渲染群聊、任务、模型选择和上下文导入；通过同源 `POST api/workgroup/<method>` 与 Host 通信。

## 模块清单

| 文件 | 职责 |
| --- | --- |
| `index.js` | 插件入口；注册 11 个 RPC 路由；向符合条件的 Agent 附加桥接工具；监听 `agent/created`、`agent/disposed` 并周期扫描；启动/释放 engine |
| `client.js` | React（通过 DSH 的 `react` 运行时）界面：侧栏布局、消息 markdown、过程展开、任务操作、模型卡片、导入卡片、设置、中英文词条和样式 |
| `host/engine.js` | 核心状态机：房间消息、领队会话、Codex 队列、自动审查、额度、模型切换、上下文导入、RPC 分发、状态读写 |
| `host/codex.js` | 定位 Codex CLI；`codex exec --json` 参数和进程管理；解析 JSONL 进度、最终文本、错误和额度；超时/中止/进程树清理 |
| `host/contexts.js` | 列出 Codex 线程和 DSH 会话；过滤不可见记录；导出阅读版和原始记录；解析 Codex rollout 与 DSH 事件；复制 DeepSeek 图片 |
| `host/models.js` | 读取 Codex 配置/模型目录与 DSH provider 模型；解析、校验模型与思考强度；只读交接的强度降级 |
| `host/prompts.js` | 领队角色提示词；用户唤醒、审查、Codex 任务、只读交接与上下文简报 |
| `host/quota.js` | 从错误文本中提取额度限制与恢复时间；计算等待/回退时间 |
| `host/state.js` | 状态默认值、规范化、裁剪和原子写盘 |
| `host/tools.js` | 给模型调用的桥接工具：`workgroup_send`、`workgroup_inspect`、`workgroup_control`，以及只给领队的 `workgroup_dispatch_codex` |
| `tests/run-tests.mjs` | 零依赖测试，覆盖纯函数和 engine 的队列/审查/模型/导入链路 |

## 运行时生命周期

1. DSH 加载 bundle 的 `cordis.patch.yml`，激活 `@local/codex-workgroup`。
2. `index.js` 的 `apply`：
   - 创建 `WorkgroupEngine`，读取 `state.json`（不存在时按默认状态创建）；
   - 注册 `/api/workgroup/*` RPC；
   - 为当前已存在的根会话挂载桥接工具，并监听后续 `agent/created`；
   - 在 `ctx.effect` 中启动 engine 和每 5 秒一次的在线 Agent 扫描。
3. `WorkgroupEngine.start()`：
   - 订阅 session/agent 事件；
   - 每 10 秒执行一次 `tick()`；
   - 把上次进程中断遗留的 `running` 任务重新置为 `queued`；
   - 解析 Codex 可执行文件、启动领队 worker（失败时按退避重试）、启动队列泵。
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

### 路由规则

- 只出现 `@codex`：直接创建 `source: user` 的 Codex 任务，不先唤醒领队；完成后（若自动审查开启）再唤醒领队审查。
- 只出现 `@deepseek` / `@lead` 或没有点名：唤醒领队，提示中包含原消息、工作目录、额度状态、任务摘要和已导入上下文路径。
- 同时点名两者：交给领队判断，提示明确说明“系统没有直接派给 Codex”，由领队决定自己做、拆分或派单。
- 消息中的 `[WG_INTERNAL kind=...]` 是由系统附加在领队消息末尾的内部标记，解析时取最后一个，用户输入无法覆盖。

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
  - 记录审查轮次，领队继续派单时受 `maxAutoReviewRounds`（默认 2）限制。
- 取消运行中任务会中止子进程并清理进程树（Windows 使用 `taskkill /T /F`）。
- 进程中断恢复：`start()` 会把遗留的 `running` 任务改为 `queued` 并重新运行整个任务；不续接旧 Codex 线程。

### 额度等待与自动续跑

- `codex.js` 从 JSONL 错误、stderr 和退出状态解析 usage limit / quota 文案。
- `quota.js` 支持绝对时间、相对时间等文本；解析失败时使用 `quotaRetryFallbackMs`（默认 30 分钟）。
- 等待中的任务置为 `waiting_quota`，保存 `resumeAt` 和错误信息；到点由 `tick()` 重新入队（`autoResume` 开启时）。
- 关闭自动续跑时，用户可在任务列表手动继续；`clearQuotaManually()` 会清除额度状态，并根据 `autoResume` 决定是否立即重新排队。
- 限额状态来自工作组自己的 Codex 任务输出，不是 Codex 官方额度 API；在 Codex Desktop 里单独耗尽额度，要到下一次工作组运行 Codex 时才会被识别。

## 状态与持久化

`state.json` 的主要结构：

```text
version            状态版本（STATE_VERSION = 1）
revision           单调递增修订号，供 UI 对比
room               id/name/workspace/workerSessionId/workerPreset/createdAt
quota              limitedUntil/message/updatedAt/lastResetText/fallback
settings           autoReview/autoResume/codexSandbox/codexExecutable
                   leadProvider/leadModel/leadReasoningEffort
                   codexModel/codexReasoningEffort
                   quotaRetryFallbackMs/codexTimeoutMs/maxAutoReviewRounds
messages           最近消息（最多 600 条）
tasks              Codex 任务（最多 80 个；活动任务优先保留）
contexts           已导入上下文元数据（最多 40 条）
nextSeq            下一条消息序号
nextTaskNumber     下一个任务编号
```

- 状态目录：`$DSH_HOME/codex-workgroup`（未设置时为 `~/.dsh/codex-workgroup`）；可用插件 `config.stateDir` 覆盖。
- 写盘采用同目录临时文件 + rename；遇到文件被短暂锁定时回退到直接写入。
- 撤回的消息保留 `recalled: true`、`recalledAt` 和最少元数据（`via` / `taskId`），正文与其余元数据会清空；`normalizeState` 会再次执行同样的清洗。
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
6. 普通任务如果生效强度是 `persistent`，超时取 `max(codexTimeoutMs, 24h + 5min)`；`handoff` 只读任务会自动把 `persistent`/`ultra` 降到 `high`，且使用常规 30 分钟超时。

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

- **Codex → DeepSeek**：`importContext` 写入导出文件，然后构造 `buildContextHandoffPrompt` 唤醒领队；提示词要求只读、核实、汇报目标/进展/风险/下一步，不得执行待办。`handoff: false` 时只写文件，不唤醒。
- **DeepSeek → Codex**：创建 `kind: handoff`、`source: handoff`、`sandboxMode: read-only` 的 Codex 任务；任务说明来自 `buildCodexHandoffBody`；跳过自动审查；完成后直接显示摘要。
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
| `send` | `{ text }` | 发送用户消息；触发领队唤醒或 `@codex` 直接派单 |
| `recallMessage` | `{ messageId }` | 撤回自己发送的消息；清除正文并保留标记；按规则取消排队任务/唤醒 |
| `setWorkspace` | `{ workspace }` | 切换工作目录（无活动任务时） |
| `setSettings` | `{ autoReview?, autoResume?, codexSandbox? }` | 修改协作设置 |
| `cancelTask` | `{ taskId }` | 取消运行中任务或正在等待的任务 |
| `retryTask` | `{ taskId }` | 重试失败/取消的任务 |
| `contextSources` | `{ source: "codex" \| "deepseek" }` | 列出可导入对话 |
| `importContext` | `{ source, id, handoff? }` | 导出上下文；按需触发只读交接 |
| `modelOptions` | `{}` | 返回领队/Codex 可选模型、强度与当前选择 |
| `setModel` | `{ target: "lead" \| "codex", provider?, model, reasoningEffort? }` | 校验并切换模型/强度；`lead` 需要 `provider` |

UI 每 1.2 秒轮询 `state`，使用 `revision`/时间信息更新界面。模型目录在模型卡片挂载时读取一次，可点「刷新模型列表」重新读取。

## 模型可用的工具

| 工具 | 注册位置 | 说明 |
| --- | --- | --- |
| `workgroup_dispatch_codex` | 领队 Agent 的 setup | 领队专用；创建 Codex 任务并受自动审查轮次限制 |
| `workgroup_send` | 受信任根会话 | 发送消息到工作组 |
| `workgroup_inspect` | 受信任根会话 | 只读摘要 |
| `workgroup_control` | 受信任根会话 | 设置、任务、上下文导入、模型切换等维护操作 |

准入规则（`index.js` 的 `bridgeToolEligibility`）：

- 不是工作组 worker 自身；
- `origin !== "subagent"`；
- `delegationDepth` 不大于 0（注意：某些 Desktop 重启后根会话的 depth 可能为 0，因此不能简单要求 `delegationDepth === 0` 的严格相等）；
- preset 不以 `qq` 开头；
- 领队只拿到 `workgroup_dispatch_codex`，不会拿到维护工具。

`workgroup_control` 的 action 与参数见 [README](../README.md#给-ai-的工具)。`set_model` 走与界面相同的 `engine.setModel` 校验和持久化路径。

## 领队工具限制

`LEAD_ALLOWED_TOOLS`（`host/engine.js`）：

```text
read, write, edit, apply_patch, glob, grep, pwsh,
read_image, web_search, web_fetch, skill, load_workspace_dependencies
```

再加上 `workgroup_dispatch_codex`。领队不能使用 QQ 消息、Agent Teams、Workflow、Subagent、计划任务、插件管理等工具。该限制通过 `agentCtx.tools.restrict({ allow })` 生效，并在 worker 启动后再次核对实际工具名；若不符合预期会停止该 worker，而不是带着过宽权限继续运行。

## 安全边界

- **Codex**：以 `--ask-for-approval never` 运行；`--sandbox` 控制可写范围。默认 `workspace-write`，`read-only` 和 `danger-full-access` 可由用户切换。插件不额外实现系统调用过滤。
- **DeepSeek 领队**：使用 DSH 当前权限预设；白名单是能力限制，不是沙箱。`handoff` 轮次只读靠提示词保证。
- **RPC**：没有自建鉴权/多租户；依赖 DSH Connection 的本地认证；不要把 DSH Web 暴露给不可信来源。
- **桥接工具**：任何符合条件的根会话都能发送任务、查看房间、修改设置；`workgroup_control` 是特权入口，QQ 会话和子代理被排除，但普通 DSH 根会话仍在信任范围内。
- **上下文文件**：工作区里的 `.workgroup/contexts/` 是普通文件，权限由操作系统/用户控制；不要提交到公开仓库。
- **状态和日志**：包含消息、任务、路径、模型选择及可能的结果文本；在共享机器上应保护 `~/.dsh/codex-workgroup`。
- **外部服务**：请求和内容会发给 DeepSeek 和/或 Codex 服务；插件不实现脱敏或内容审查。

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
