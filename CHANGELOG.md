# Changelog

本项目的重要变更记录在该文件中。版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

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
