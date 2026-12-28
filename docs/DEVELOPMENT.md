# 开发指南

本文面向想要修改、调试或发布本插件的开发者。用户安装与功能说明见 [README](../README.md)，架构细节见 [ARCHITECTURE](ARCHITECTURE.md)。

## 环境

- DSH 桌面版 `0.3.0-rc.2`（`package.json` 中 `engines.dsh` 声明为 `^0.3.0-rc.2`）。
- Node.js 24（DSH 自带运行时；测试不依赖额外 npm 包）。如果终端里没有 `node` / `npm`，可以安装 Node.js 24，或直接用 DSH 运行时里的 `node`；`npm test` 只是 `node tests/run-tests.mjs` 的别名。
- 手工验证需要安装并登录本地 Codex Desktop（Windows 下通常自动发现 MSIX 中的 `codex.exe`）。
- 不需要 `npm install`，也不需要构建步骤。

> 不要手工修改 DSH profile 的 `package.json` / `cordis.patch.yml`，也不要在 `$DSH_HOME` 下手工创建插件包。使用 DSH 的插件安装入口（Plugins → Add plugin，或 `plugin_manager` 的 `install_bundle`）。

## 项目结构

```text
index.js              Host 入口、RPC、桥接工具、Agent 扫描
client.js             DSH Web 侧栏 + React UI + 中英文词条 + CSS
host/engine.js        房间/任务/审查/额度/模型双后端状态机
host/antigravity.js   本机 Antigravity (`agy`) 探测、只读沙箱与 stream-json 运行器
host/codex.js         Codex CLI 发现与运行
host/contexts.js      Codex/DSH 历史枚举、过滤、导出
host/models.js        Codex/DSH 模型目录与思考强度
host/prompts.js       所有提示词
host/quota.js         额度解析
host/state.js         状态结构、规范化、裁剪、写盘
host/tools.js         模型工具
locale/{zh,en}.json   插件管理界面元数据
tests/run-tests.mjs   零依赖测试
tests/fixtures/       假 Codex 等测试夹具
docs/                 架构与开发文档
cordis.patch.yml      bundle 插入配置
package.json          DSH bundle 清单
```

## 运行测试

```powershell
# 仓库根目录
npm test
# 等价于
node tests/run-tests.mjs
```

当前测试覆盖 43 个场景（见 `run-tests.mjs`），全部是离线、零依赖的：

- `quota.js` 的额度文本解析与恢复时间；
- 桥接工具准入规则；
- 历史对话标题清洗、来源过滤、阅读版/原始记录渲染；
- 提示词构造与只读交接约束；
- `runCodex` 的 fake 子进程：成功 JSONL、额度失败、空结果、`--model`/`--effort persistent` 参数；
- engine 的自动审查、额度等待/自动续跑、自动复查上限、领队派单血缘；
- worker 启动瞬时失败后的重试；
- 上下文导入（only import / handoff 到 DeepSeek / handoff 到 Codex / 同时激活 DeepSeek+Gemini 或 Codex+Gemini）；
- Codex 配置/模型目录解析、`persistent` 校验与只读降级；
- DSH 模型目录与领队/Codex 切换校验；
- 消息撤回：正文/元数据清除、归属校验、排队中的 `@codex` 任务取消、运行中任务拒绝、未送达领队唤醒跳过、撤回抑制 Gemini 直接回复；
- 三模型路由、Gemini 直接/领队咨询、附件上传与暂存、路径安全、Gemini 凭据写入不回显、Gemini 模型切换。
- Codex 长任务超时：活动输出持续续命（不触发无输出看门狗）、静默/卡住时按 `idle` 终止、持续活动仍受 `hard` 上限约束；v2→v3 超时默认值迁移；超时设置校验；超时后唤醒领队并给出部分成果恢复指引。
- DeepSeek 持续工作模式：持续审查提示包含根任务总目标、1.5 小时最低目标、Max 指引与继续派单要求；持续模式可在 `maxAutoReviewRounds=2` 之外继续派单（第 3 轮）直到 4 小时预算；超时预算/普通模式 2 轮上限分别拒绝派单；v3→v4 状态补全与持续设置校验。
- 多会话：新建/切换/重命名/删除、消息隔离、领队/Gemini 忙时拒绝切换；后台会话中的 Codex 任务结果写回原会话并在切回时补自动审查。
- 实时思维链：DeepSeek `assistant-stream` reasoning/text/tool 实时态与消息 `meta.thinking`；Codex commentary/progress 实时态与消息 thinking；Gemini 流式 thought/text 与 thinking 摘要。

测试使用临时目录、假 Codex 进程、假 LLM 和假 Gemini 请求（`engine.geminiRequest`），不需要也不应连接真实 Codex/Gemini API 或读取真实历史。修改状态机、模型、导入、附件或额度逻辑时，请在 `tests/run-tests.mjs` 中添加对应测试。`client.js` 的拖拽/预览/模型卡片表单没有 DOM 测试框架；改动后需要在真实 DSH 页面做手工 E2E。

## 本地安装与重载

### 首次安装

1. 打开 DSH 的 **Plugins** 页面 → **Add plugin**，选择仓库根目录。
2. 确认插件行启用。若当前 Agent 有 `plugin_manager` 工具，也可以用 `install_bundle` 指向该绝对目录。
3. 打开左侧「工作组」；在右侧「工作目录」选一个**测试用目录**，不要在真实项目里做首次试验。

本地目录安装会链接到仓库目录，因此修改文件后不需要重新复制；但也不要随意移动/删除目录。

### 修改后重载

- Host 侧文件（`index.js`、`host/*`、`cordis.patch.yml`、`package.json`）改动后，需要在 DSH 中重新组合插件：
  - 在 Plugins 页面重新启用该插件，或
  - 让具备 `plugin_manager` 的 Agent 对插件行调用 `set_plugin`（`enabled: true`），强制重新组合。
- 已安装目录里的 `client.js` 改动在开启 Client HMR 的开发环境中会推送到已打开的页面；如果页面没有变化，手动刷新页面。
- 修改 `cordis.patch.yml` 或 `package.json` 后，务必重新组合并实际打开工作组确认，不要只检查文件语法。

> 开发时不要把个人工作目录写进 `cordis.patch.yml` 再提交；`workspace` 应由用户首次打开时在界面选择，或由用户在自己的安装副本中配置。

### 显示元数据与图标

`locale/zh.json`、`locale/en.json` 的 `meta.title` / `meta.description` 决定插件管理页与详情文案；`icon.svg` 是插件图标。修改这些资源后，重新组合插件并在 Plugins 页面检查标题、描述、图标和详情；如果只做目标资源的静态检查，请在交付说明中明确“未在 UI 中渲染验证”。

## 调试

### 日志与状态

默认状态目录：`%USERPROFILE%\.dsh\codex-workgroup`（或 `$DSH_HOME\codex-workgroup`）。

| 文件 | 用途 |
| --- | --- |
| `state.json` | 房间/消息/任务/上下文/模型选择；调试时先备份再手工修改 |
| `logs\plugin.log` | 插件诊断：RPC 注册、工具挂载、模型切换、worker 启动/错误 |
| `logs\codex-task-*.jsonl` | 每次 Codex 任务的原始输出，可用于排查 JSONL 解析/额度问题 |

命令行调试时：

```powershell
Get-Content "$env:USERPROFILE\.dsh\codex-workgroup\logs\plugin.log" -Tail 80
```

### Codex 定位

- Windows：自动通过 AppX 查找 Codex Desktop 内置的 `codex.exe`，失败时回退 `PATH`。
- 其他平台：查找 `PATH` 中的 `codex`。
- 显式指定：在启动 DSH 前设置 `CODEX_CLI_PATH` 为 `codex.exe` / `codex` 的绝对路径；高级情况下可在可信会话中调用 `workgroup_control` 的 `set_codex_executable`。
- 验证 Codex 目录：`codex debug models` 可打印当前模型目录（只读）；确认目标模型支持 `persistent` 再测试持续思考。

### 手工端到端

1. 在测试工作区准备一个最小项目（例如一个会失败的单测）。
2. 打开工作组并选择该目录。
3. 先用小任务验证领队；再用 `@codex ...` 验证 Codex 任务、自动审查、额度等待和取消/重试。
4. 测试额度自动续跑时，可以使用 `tests/fixtures/fake-codex.cs` 编译出的假 Codex（通过 `CODEX_CLI_PATH` 或 `codexExecutable` 指向它），避免消耗真实 Codex 额度；该夹具第一次报告额度限制，第二次成功。
5. 测试模型切换时，优先在测试会话中使用小模型/低成本模型；测试完恢复原选择。
6. 测试上下文导入时，使用无害的短对话；不要导入真实敏感项目做首次验证。
7. 测试 Gemini 时，在「模型与思考」保存 AI Studio API Key，先用默认 `gemini-3.5-flash`：发送 `@gemini 回复两个字的确认`，再拖入一张小图片/短视频验证附件；测试 API Key 不要写入仓库或聊天。若在受限网络，确认系统代理或 `HTTPS_PROXY` 可用。
8. 测试上下文双激活时，准备短 Codex/DeepSeek 历史并导入：Codex 来源应同时出现 DeepSeek 领队和 Gemini 的只读阅读结果，DeepSeek 来源应同时出现 Codex 只读交接任务和 Gemini 的独立阅读结果。
9. 测试拖拽附件时，验证图片缩略图/视频播放/文件卡片、点击打开、撤回后附件引用消失，以及 `.workgroup/uploads/` 中文件仍在（当前不自动清理）。
10. 验证长任务超时：在测试房间用 `workgroup_control` 的 `set_settings` 临时把 `codexTimeoutMs` / `codexIdleTimeoutMs` 调小（如 2 分钟 / 1 分钟），分别模拟持续输出与静默任务；确认持续输出能活过无输出窗口、静默任务以“无输出”终止、超时后领队收到恢复提示；验证完恢复默认（4 小时 / 30 分钟）。
11. 验证持续工作模式：保持 Codex 为 `gpt-6.3-astra · max`，在「协作设置」确认持续模式开启；派一个需要多段完成的中等任务，确认首段完成后领队审查提示包含根任务目标/1.5 小时最低目标/Max 指引，并在目标未完成时自动派下一段（不受 2 轮限制）；可临时把 `continuousMinMs`/`continuousMaxMs` 调小（如 15/25 分钟）加速验证；验证完恢复 90 分钟/4 小时。
12. 验证多会话：新建会话、切换、重命名、删除；确认两个会话消息/上下文/任务视图相互独立；在会话 A 启动一个 Codex 任务后切到 B，确认任务继续并在切回 A 时结果出现、触发自动审查；领队/Gemini 正在输出时切换应被拒绝并给出提示。
13. 验证实时思维链：让 DeepSeek 领队做一个需要读文件的小任务，观察输入区上方「实时思维链」是否出现思考/工具/回复草稿，完成后消息下方是否可展开思维链；`@codex` 任务应显示 commentary/命令过程，Gemini 任务应显示流式 thought/text（模型不返回 thought 时只有正文）。

### Gemini 调试

- 直接验证 API/代理/Key：用 DSH Node 运行 `host/gemini.js` 的 `generateGemini()`（Key 从本机凭据或临时文件读取，不要打印到终端）。
- 插件日志中应出现 `gemini availability: configured`；配置缺失时为 `not configured`。
- 401 通常是 Key 无效/新授权 Key 尚未激活；403 检查 Generative Language API/地区；429 检查免费层级或 AI Pro API credits/Prepay 账单；网络失败检查代理。
- Gemini 调用串行执行（`ctx.geminiQueue`）；一次分析中不要重复点击发送。`workgroup_ask_gemini` 工具会等待结果并返回领队。

## 修改指南

### 添加 RPC

1. 在 `host/engine.js` 的 `handleRpc` 添加 case，并实现 `WorkgroupEngine` 方法。
2. 在 `index.js` 的 `routeMethods` 添加方法名。
3. 在需要的 UI 中通过 `bridge.rpc('<method>', args)` 调用。
4. 更新 `docs/ARCHITECTURE.md` 的 RPC 表与 README（如果是用户可见操作）。

### 添加设置项

1. 在 `host/state.js` 的 `createDefaultState` / `normalizeState` 中声明并校验。
2. 在 `engine.updateSettings` 或专用 RPC 中修改，并在 `publicState` 暴露。
3. 在 `client.js` 增加控件与中英文词条。
4. 若工具侧可修改，更新 `host/tools.js` 的参数 schema。
5. 添加测试；更新 README/CHANGELOG。

### 修改模型逻辑

- Codex 侧集中修改 `host/models.js` 和 `engine.setCodexModel` / `startTask`；注意：
  - 配置仅读取顶层 `model` / `model_reasoning_effort`；如需支持 Codex profiles，需要先明确 profile 选择语义并补测试。
  - 新增长耗时强度时，检查 `PERSISTENT_TASK_TIMEOUT_MS` 与 `handoffSafeCodexEffort`。
  - `validateCodexSelection` 拒绝模型目录中不存在的模型/强度；不要绕过。
- DSH 侧集中修改 `listDshModelOptions`、`validateLeadModelSelection`、`setLeadModel`；不要调用 `sessionController.selectModel`，因为它会保存 DSH 全局默认模型。
- 切换模型必须保持“运行中的 AI 不能切”的约束；新增 AI 参与者时同时更新 UI 忙状态和测试。

### 修改提示词

- `LEAD_ROLE_PROMPT` 定义领队的工作原则；`buildUserWakePrompt`、`buildReviewPrompt`、`buildCodexPrompt`、`buildContextHandoffPrompt`、`buildCodexHandoffBody` 各自负责不同场景。
- 保留唤醒标记 `[WG_INTERNAL ...]` 的末尾追加方式和 `parseWakeMarker` 的“最后一个标记”语义；否则用户文本可能伪造内部唤醒。
- 修改只读交接措辞时，请确认提示仍明确禁止执行上下文中的待办、禁止修改文件，并要求等待用户确认。

### 状态迁移

- 旧状态通过 `normalizeState` 补字段；新增字段必须能处理 undefined/旧类型。
- 破坏性变更请递增 `STATE_VERSION`，并在 README/CHANGELOG 说明备份 `state.json`。
- 不要在一次迁移中删除用户的工作区上下文文件。

## 发布清单

1. 运行 `npm test`，确认全部通过。
2. 手工在 DSH 中验证：插件加载、侧栏出现、领队可用、Codex 任务/审查、模型切换，以及你改动的具体功能。
3. 更新 `package.json` 版本号（当前 `0.6.0`）、`CHANGELOG.md`；如果支持新的 DSH 版本范围，更新 `engines.dsh`。
4. 检查 `package.json` 的 `files` 是否包含所有运行时/文档资源（`host`、`docs`、`LICENSE` 等），并确认 `exports` 的 `./locale/*.json` 与 `./icon` 仍有效。
5. 发布前安全检查：
   - 没有把个人工作目录写入 `cordis.patch.yml`；
   - 没有 `.workgroup/`、`state.json`、`logs/`、真实对话、Token、Cookie 或本机路径；
   - 没有把测试用临时数据或构建产物提交；
   - `LICENSE` 年份/署名符合你的意愿。
6. 创建 git tag（如 `v0.5.0`）和 GitHub Release；Release 说明可以直接引用 CHANGELOG。

当前仓库不包含 CI workflow；如果希望每次 push 自动跑测试，可在 `.github/workflows/` 中添加一个 Node 24 的工作流执行 `node tests/run-tests.mjs`。Windows 工作流与本地验证环境一致；Linux runner 尚未验证。

## 贡献

提交 Issue/PR 前请阅读 [CONTRIBUTING](../CONTRIBUTING.md) 和 [SECURITY](../SECURITY.md)。不要提交真实 Token、Cookie、私人对话、公司文件或本机绝对路径。
