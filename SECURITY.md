# Security Policy

## 支持的版本

| 版本 | 是否支持安全修复 |
| --- | --- |
| 0.3.x | 是 |
| 0.1.x–0.2.x | 否（建议升级） |

## 报告安全问题

请不要在公开 Issue 中粘贴真实对话、工作区文件、Token、Cookie 或其他敏感信息。

推荐通过本仓库 GitHub 的 **Security → Report a vulnerability** 私下报告。如果仓库尚未启用 Private vulnerability reporting，请先由维护者在仓库设置中启用；在私下渠道建立之前，请只提交不含敏感细节的说明。

报告时尽量包含：

- 受影响的版本、DSH 版本、Codex 版本与操作系统。
- 问题类型与影响（例如权限绕过、命令注入、跨会话数据读取、敏感信息写入工作区）。
- 最小复现步骤，以及必要的脱敏日志或截图。
- 你建议的修复方向（可选）。

## 安全模型与边界

本插件是一个本地 DSH 扩展，不是安全沙箱，也不提供额外的租户隔离。

- **Codex 执行**：任务通过本地 Codex CLI 运行，使用 `--ask-for-approval never` 和用户选择的沙箱级别。默认是 `workspace-write`；`danger-full-access` 会让 Codex 在较高权限下运行。普通任务最长约 4 小时，连续 30 分钟无输出会被终止；持续思考（`persistent`）放宽到约 24 小时并关闭无输出看门狗，请谨慎与高权限沙箱组合使用；超时后工作区里已产生的改动不会自动回滚。
- **DeepSeek 领队**：领队是插件创建的独立 DSH Session，继承当前 profile 的权限；工具被限制在白名单内，但这不等于沙箱。它可以把任务派给 Codex，但不能直接调用 `workgroup_control`。
- **Gemini 成员**：直接调用 Google Gemini API，没有工作区写入或命令执行工具；但消息正文、附件媒体/文本、导入的阅读版上下文和上下文简报会发送给 Google Gemini API。API Key 存于 DSH 凭据 `GEMINI_API_KEY`，不写状态/客户端；curl 的 Key 与代理只在私有临时配置文件中，不进入命令行参数或日志。Gemini 返回内容也属于不可信模型输出，不应直接执行其中的指令。
- **桥接工具**：`workgroup_send`、`workgroup_inspect`、`workgroup_control` 会附加到受信任的根 DSH 会话（排除 QQ 预设、子代理和工作组领队）。`workgroup_control` 能修改本地设置、取消/重试任务、导入历史对话和切换模型；只应在可信会话中使用。
- **历史对话导入**：插件会读取本机 Codex/DSH 的历史记录，并把阅读版、原始记录（可能包含完整工具输出、推理、系统信息和图片）写入当前工作区的 `.workgroup/contexts/`。这些文件可能包含密钥或隐私数据，请勿提交到公开仓库，也不要导入你不想交给另一位 AI 的对话。
- **上传附件**：拖入的文件/图片/视频写入 `<workspace>/.workgroup/uploads/`（已在 `.gitignore` 中忽略），并可在群聊中由同源资源路由预览/下载；路由只解析当前消息引用过的附件 ID，限制在 uploads 目录内并拒绝符号链接。撤回消息只移除引用，不删除磁盘文件；附件可能含敏感数据，请手动清理。
- **网络与数据流**：插件自身不发送遥测。群消息、任务说明、历史上下文、附件和审查提示词会发送给当前配置的 DeepSeek、Codex 和/或 Google Gemini 服务以生成协作内容。
- **数据留存**：状态文件保留最近消息、任务、模型选择、上下文元数据与附件引用；原始对话/附件文件由用户保留在工作区，卸载插件不会自动删除。

如果你怀疑自己的 Token、Cookie 或 API Key 已经通过本插件写入的文件泄露，请立即在对应服务撤销或轮换凭据（Gemini Key 可在 AI Studio 删除重建，并通过模型卡片重新保存），并检查 `.workgroup/contexts/`、`.workgroup/uploads/`、DSH 状态目录与 Git 历史。
