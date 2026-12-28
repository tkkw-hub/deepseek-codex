window.__ModuleLoader__.load({
  id: '@local/codex-workgroup',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useMemo, useRef, useState } = React

    const NS = 'workgroup'
    const zh = {
      'panel.title': '工作组',
      'page.title.fallback': 'Codex 工作组',
      'page.subtitle': 'DeepSeek × Codex × Gemini 协作窗口',
      'page.loading': '正在连接工作组…',
      'page.reconnect': '连接暂时中断，正在重试…',
      'page.retry': '重试',
      'author.you': '我',
      'author.deepseek': 'DeepSeek',
      'author.codex': 'Codex',
      'author.gemini': 'Gemini',
      'author.system': '系统',
      'role.lead': '领队',
      'assistant.messages': '工作群消息',
      'status.idle': '待命',
      'status.working': '工作中',
      'status.starting': '启动中',
      'status.error': '异常',
      'status.unconfigured': '未配置',
      'status.offline': '离线',
      'status.limited': '额度受限',
      'status.queued': '排队',
      'member.queued': '排队 {n}',
      'member.waiting': '待继续 {n}',
      'status.until': '预计 {time} 恢复',
      'status.untilManual': '预计 {time} 恢复 · 需手动继续',
      'banner.quota': 'Codex 额度受限，预计 {time} 自动继续等待中的任务。',
      'banner.quota.fallback': 'Codex 额度受限，未解析到明确恢复时间；预计约 {time} 再试。',
      'banner.quotaManual': 'Codex 额度受限，预计 {time} 恢复。自动续跑已关闭，等待中的任务需要手动继续。',
      'banner.quota.fallbackManual': 'Codex 额度受限，未解析到明确恢复时间；自动续跑已关闭，预计约 {time} 后再试。',
      'banner.deepseekError': 'DeepSeek 领队暂时不可用：{error}',
      'banner.codexExecutable': '找不到可用的 Codex 程序：{error}',
      'banner.geminiError': 'Gemini 暂时不可用：{error}',
      'tasks.title': '任务',
      'tasks.empty': '还没有 Codex 任务。复杂任务会由领队交给 Codex。',
      'tasks.retry': '重试',
      'tasks.cancel': '取消',
      'tasks.resume': '继续',
      'task.status.queued': '排队中',
      'task.status.running': '工作中',
      'task.status.waiting_quota': '等额度恢复',
      'task.status.waiting_manual': '待继续',
      'task.status.done': '已完成',
      'task.status.failed': '失败',
      'task.status.cancelled': '已取消',
      'task.resumeAt': '预计 {time} 续跑',
      'task.quotaManual': '预计 {time} 恢复 · 需手动继续',
      'task.duration': '用时 {s} 秒',
      'task.progress': '{progress}',
      'task.reviewed': '已自动审查',
      'task.reviewPending': '待自动审查',
      'workspace.title': '工作目录',
      'workspace.change': '更换',
      'workspace.picking': '选择目录…',
      'workspace.busy': '任务进行中，暂时不能更换目录',
      'settings.title': '协作设置',
      'settings.autoReview': '自动审查 Codex 结果',
      'settings.autoReviewHint': 'Codex 完成后，DeepSeek 领队会自动核对并汇报。',
      'settings.autoResume': '额度恢复后自动续跑',
    'settings.autoResumeHint': 'Codex 额度窗口恢复后，自动继续等待中的任务。',
    'settings.continuousMode': '持续工作模式（DeepSeek 自动推进）',
    'settings.continuousModeHint': 'Codex 保持当前 Max 强度；由 DeepSeek 判断下一步并自动继续，总目标未完成时单次至少推进约 1.5 小时（额度不足除外；默认最长 4 小时）。',
      'settings.sandbox': 'Codex 沙箱权限',
      'settings.sandboxHint': '只读不改文件；仅工作区可写是推荐值；完全访问会关闭 Codex 的文件沙箱。',
      'sandbox.read-only': '只读',
      'sandbox.workspace-write': '仅工作区可写（推荐）',
      'sandbox.danger-full-access': '完全访问（谨慎）',
      'settings.busy': '正在保存…',
      'import.title': '导入历史对话',
      'import.summary': '把一段原有 Codex 或 DeepSeek 对话完整导入工作区，默认由 DeepSeek 领队只读阅读并判断下一步适合交接给哪个模型（避免多模型同时阅读浪费时间）。',
      'import.open': '选择对话',
      'import.collapse': '收起',
      'import.tab.codex': 'Codex 对话',
      'import.tab.deepseek': 'DeepSeek 对话',
      'import.hint.codex': '选中 Codex 对话 → 导出到工作区，默认由 DeepSeek 领队统一阅读并判断下一步交接对象（只列出本机仍有原始记录的对话）。',
      'import.hint.deepseek': '选中 DeepSeek 对话 → 导出到工作区，默认由 DeepSeek 领队统一阅读并判断下一步交接对象（只列出 DSH 侧边栏可见的用户会话）。',
      'import.search': '搜索标题或目录',
      'import.refresh': '刷新',
      'import.loading': '正在读取对话列表…',
      'import.empty': '没有匹配的对话。',
      'import.loadError': '读取列表失败：{message}',
      'import.retry': '重试',
      'import.action': '导入',
      'import.importing': '导入中…',
      'import.handoff': '导入后立即让 {target} 阅读并准备接手',
      'import.handoffHint': '只读准备：读完给出进展摘要和下一步模型交接建议，不会改动文件；等你确认后再执行。关闭则只写入工作区。',
      'import.targetLabel': '交接阅读方',
      'import.targetOption.lead': 'DeepSeek 领队统筹判断（推荐，免重复阅读）',
      'import.targetOption.codex': '仅交给 Codex（只读准备）',
      'import.targetOption.gemini': '仅交给 Gemini / 本机模型（只读分析）',
      'import.privacy': '会写入 .workgroup/contexts：阅读版、完整原始记录、工具记录和图片；可能含敏感信息，请勿提交到公开仓库。',
      'import.noteHandoff': '已导入「{title}」，交给 {target} 先阅读并整理下一步。',
      'import.noteOnly': '已导入「{title}」；未自动唤醒，下一次任务时 AI 可读取。',
      'import.error': '导入失败：{message}',
      'import.archived': '归档',
      'import.count': '已导入 {n} 份上下文',
      'import.more': '仅显示前 {n} 条，输入关键词缩小范围。',
      'import.target.deepseek': 'DeepSeek 领队',
      'import.target.codex': 'Codex',
      'import.target.gemini': 'Gemini',
      'import.targetJoin': '、',
      'task.source.handoff': '只读交接',
      'models.title': '模型与思考',
      'models.open': '切换',
      'models.collapse': '收起',
      'models.refresh': '刷新模型列表',
      'models.loading': '正在读取可用模型…',
      'models.loadError': '读取模型失败：{message}',
      'models.switchError': '切换失败：{message}',
      'models.retry': '重试',
      'models.lead': 'DeepSeek 领队',
      'models.codex': 'Codex',
      'models.gemini': 'Gemini',
      'models.leadTag': 'DSH 模型',
      'models.codexTag': 'Codex 模型',
      'models.geminiTag': 'Gemini API',
      'models.geminiLocalTag': '本机 · Antigravity',
      'models.geminiClaudeTag': '本机 · Claude',
      'models.geminiOrchestratorTag': '本机 · Orchestrator',
      'models.geminiGroupLocal': '本机 · Antigravity (Google AI Pro)',
      'models.geminiGroupApi': 'Gemini API (Google AI Studio)',
      'models.model': '模型',
      'models.effort': '思考强度',
      'models.noEffort': '该模型不提供思考强度',
      'models.leadBusy': '领队正在处理消息，暂时不能切换',
      'models.codexBusy': 'Codex 正在工作，任务结束后才能切换',
      'models.leadHint': '领队切换从下一轮对话生效；未手动切换时跟随 DSH 默认模型。',
      'models.codexHint': 'Codex 切换从下一个任务生效；未手动切换时跟随 Codex 配置。',
      'models.geminiHint': 'Gemini API 直连 Google AI Studio；切换从下一条消息生效；需要先配置 API Key。',
      'models.geminiLocalHint': '使用本机 Antigravity 登录与 Google AI Pro 额度（严格只读沙箱，无需 API Key）；切换从下一条消息生效。',
      'models.geminiLocalReady': '本机已就绪',
      'models.geminiLocalUnavailable': '本机不可用',
      'models.geminiLocalQuota': '本机额度：{summary}',
      'models.geminiLocalCli': 'Antigravity CLI v{version} · 只读沙箱',
      'models.geminiKeyToggleShow': '管理 Gemini API 密钥（本机模式无需配置）',
      'models.geminiKeyToggleHide': '收起 API 密钥设置',
      'models.geminiBusy': 'Gemini 正在处理消息，结束后才能切换',
      'models.geminiNoModels': '暂无可用 Gemini 模型',
      'models.geminiKey': 'Gemini API Key',
      'models.geminiKeyConfigured': '已配置密钥',
      'models.geminiKeyUnconfigured': '未配置密钥',
      'models.geminiKeyMissing': '未配置密钥',
      'models.geminiKeyPlaceholder': '粘贴 Google AI Studio API Key',
      'models.geminiKeySave': '保存密钥',
      'models.geminiKeySaving': '保存中…',
      'models.geminiKeyClear': '清除密钥',
      'models.geminiKeyClearing': '清除中…',
      'models.geminiKeyHint': '未配置密钥时 Gemini 不可用。密钥保存在本机 DSH 凭据中，界面不会回显，也不会写入群聊或状态文件。',
      'models.geminiKeyError': '保存密钥失败：{message}',
      'models.geminiKeyClearError': '清除密钥失败：{message}',
      'models.astraPreset': 'GPT-6.3-Astra · 持续思考',
      'models.astraActive': 'gptAstra 持续思考已启用',
    'models.persistentHint': '持续思考（persistent）适合长任务：普通任务最长约 4 小时，persistent 模式放宽到约 24 小时；连续 30 分钟无输出会提前终止；只读交接任务固定使用高强度，避免空跑。',
      'models.noReasoningHint': '该模型没有可选思考强度；选中后按模型默认行为运行。',
      'models.warning': '模型提示：{message}',
      'models.warningJoin': '；',
      'models.sourceExplicit': '手动选择',
      'models.sourceConfig': '跟随 Codex 配置',
      'models.sourceDefault': '跟随 DSH 默认',
      'effort.off': '关闭',
      'effort.minimal': '极低',
      'effort.low': '低',
      'effort.medium': '中',
      'effort.high': '高',
      'effort.xhigh': '超高',
      'effort.max': '最大',
      'effort.ultra': '极限',
      'effort.persistent': '持续思考',
      'effort.default': '默认',
      'help.title': '群聊提示',
      'help.body': '直接发需求或拖入图片/文件，DeepSeek 领队会统一判断并只交接给最合适的一个模型（避免两个模型同时干同一件任务浪费时间）；用 @codex 或 @gemini 可直接点名。',
      'help.tip': '例如：“按这张截图修改首页布局”（领队判断交接）、“@codex 修复测试失败”或“@gemini 深度复核这份方案”。',
      'composer.placeholder': '发消息给工作组…  输入 @Codex / @DeepSeek / @Gemini 点名',
      'composer.send': '发送',
      'composer.sending': '发送中…',
      'composer.uploading': '正在上传附件并发送…',
      'composer.hint': 'Enter 发送 · Shift+Enter 换行 · 支持拖入、粘贴或选择图片/视频/文件',
      'composer.mentionCodex': '@Codex',
      'composer.mentionDeepseek': '@DeepSeek',
      'composer.mentionGemini': '@Gemini',
      'composer.label': '输入发到工作组的消息',
      'composer.attach': '添加图片、视频或文件',
      'composer.attachments': '待发送附件',
      'composer.removeAttachment': '移除附件 {name}',
      'composer.dropTitle': '添加附件',
      'composer.dropHint': '松开即可添加图片、视频或文件',
      'sessions.title': '会话',
      'sessions.toggle': '会话',
      'sessions.close': '关闭会话列表',
      'sessions.new': '新会话',
      'sessions.creating': '创建中…',
      'sessions.unnamed': '未命名会话',
      'sessions.messages': '{n} 条消息',
      'sessions.badge.running': '运行中',
      'sessions.badge.waiting': '待继续',
      'sessions.badge.queued': '排队',
      'sessions.rename': '重命名',
      'sessions.renameNamed': '重命名会话 {name}',
      'sessions.renamePlaceholder': '输入会话名称',
      'sessions.delete': '删除',
      'sessions.deleteNamed': '删除会话 {name}',
      'sessions.deleteConfirm': '删除会话「{name}」？此操作不可恢复。',
      'sessions.deleting': '删除中…',
      'sessions.saving': '保存中…',
      'sessions.save': '保存',
      'sessions.cancel': '取消',
      'sessions.switchTo': '切换到会话 {name}',
      'sessions.current': '当前会话：{name}',
      'sessions.error': '会话操作失败：{message}',
      'sessions.errorBusy': '会话正忙：{message}',
      'sessions.busyHint': '当前 DeepSeek 领队或 Gemini 正在处理中；切换、新建或删除会话已暂时禁用，请等待处理结束。',
      'sessions.busySwitch': 'DeepSeek 领队或 Gemini 正在处理中，暂时不能切换',
      'sessions.empty': '还没有会话。',
      'sessions.nameRequired': '会话名称不能为空',
      'live.region': 'AI 实时动态',
      'live.sectionLabel': '{name} 实时动态',
      'live.thinking': '思考链',
      'live.tools': '工具 / 命令',
      'live.answer': '输出',
      'live.waiting': '等待输出…',
      'live.collapse': '收起',
      'live.expand': '展开',
      'live.stop': '停止',
      'live.status.codex': '执行中',
      'live.status.thinking': '思考中',
      'live.status.tool': '调用工具',
      'live.status.responding': '生成回复',
      'live.status.waiting': '等待中',
      'process.show': '查看过程',
      'process.hide': '收起过程',
      'message.duration': '用时 {s} 秒',
      'message.localBadge': '本机',
      'message.reviewBadge': '审查 #{n}',
      'message.roundBadge': '第 {n} 轮修复',
      'message.recall': '撤回',
      'message.recalling': '撤回中…',
      'message.recallConfirmYes': '确认撤回',
      'message.recallCancel': '取消',
      'message.recallHint': '撤回后消息内容会从群聊记录中移除。已经开始的 AI 处理不会回滚；尚未开始的排队任务或唤醒会一并取消。',
      'message.recalled': '你撤回了一条消息',
      'message.thinking': '思考过程',
      'message.thinkingShow': '展开思考过程',
      'message.thinkingHide': '收起思考过程',
      'message.thinkingChars': '{n} 字',
      'attachments.label': '附件',
      'attachment.kind.image': '图片',
      'attachment.kind.video': '视频',
      'attachment.kind.audio': '音频',
      'attachment.kind.pdf': 'PDF',
      'attachment.kind.text': '文本',
      'attachment.kind.file': '文件',
      'attachment.unnamed': '附件',
      'attachment.openImage': '查看图片 {name}',
      'attachment.openFile': '打开附件 {name}',
      'attachment.videoLabel': '视频 {name}',
      'attachment.uploadError': '附件上传失败：{message}',
      'messages.jumpBottom': '回到底部',
      'rail.toggle': '任务与设置',
      'rail.close': '关闭任务与设置',
      'empty.title': '开始协作',
      'empty.body': '直接发送需求或拖入附件，由 DeepSeek 领队统一判断并交接给单一最合适的模型：小任务领队直出，复杂工程派给 Codex 并自动审查，多模态/长文档/第二意见交接给本机 Antigravity（Gemini 4 / Claude 5.5）或 Gemini API。',
      'empty.exampleHint': '点一个示例填进输入框',
      'empty.example1': '帮我通读这个项目，列出最值得先做的 3 项修改',
      'empty.example2': '@codex 修复当前项目里失败的测试，并汇报验证结果',
      'empty.example3': '@gemini 看看这张截图，指出最值得先改的 3 个界面问题',
      'error.actionFailed': '操作失败：{message}',
      'error.noWorkspace': '找不到可用的目录选择器。',
      'status.workgroupError': '工作组暂时不可用',
      'status.workgroupErrorDetail': '工作组暂时不可用：{error}',
      'time.justNow': '刚刚',
    }
    const en = {
      'panel.title': 'Workgroup',
      'page.title.fallback': 'Codex Workgroup',
      'page.subtitle': 'DeepSeek × Codex × Gemini group chat',
      'page.loading': 'Connecting to the workgroup…',
      'page.reconnect': 'Connection interrupted, retrying…',
      'page.retry': 'Retry',
      'author.you': 'You',
      'author.deepseek': 'DeepSeek',
      'author.codex': 'Codex',
      'author.gemini': 'Gemini',
      'author.system': 'System',
      'role.lead': 'Lead',
      'assistant.messages': 'Workgroup messages',
      'status.idle': 'Idle',
      'status.working': 'Working',
      'status.starting': 'Starting',
      'status.error': 'Error',
      'status.unconfigured': 'Not configured',
      'status.offline': 'Offline',
      'status.limited': 'Limit reached',
      'status.queued': 'Queued',
      'member.queued': '{n} queued',
      'member.waiting': '{n} waiting',
      'status.until': 'resets around {time}',
      'status.untilManual': 'resets around {time} · manual resume',
      'banner.quota': 'Codex hit its usage limit. Waiting tasks resume automatically around {time}.',
      'banner.quota.fallback': 'Codex hit its usage limit without a clear reset time. It retries around {time}.',
      'banner.quotaManual': 'Codex hit its usage limit. Tasks reset around {time}; automatic resume is off, so waiting tasks need a manual continue.',
      'banner.quota.fallbackManual': 'Codex hit its usage limit without a clear reset time. Automatic resume is off; it retries around {time}.',
      'banner.deepseekError': 'The DeepSeek lead is temporarily unavailable: {error}',
      'banner.codexExecutable': 'No usable Codex executable was found: {error}',
      'banner.geminiError': 'Gemini is temporarily unavailable: {error}',
      'tasks.title': 'Tasks',
      'tasks.empty': 'No Codex tasks yet. The lead hands complex work to Codex.',
      'tasks.retry': 'Retry',
      'tasks.cancel': 'Cancel',
      'tasks.resume': 'Continue',
      'task.status.queued': 'Queued',
      'task.status.running': 'Working',
      'task.status.waiting_quota': 'Waiting for quota',
      'task.status.waiting_manual': 'Waiting to continue',
      'task.status.done': 'Done',
      'task.status.failed': 'Failed',
      'task.status.cancelled': 'Cancelled',
      'task.resumeAt': 'resumes around {time}',
      'task.quotaManual': 'resets around {time} · manual resume',
      'task.duration': '{s}s',
      'task.progress': '{progress}',
      'task.reviewed': 'Auto-reviewed',
      'task.reviewPending': 'Awaiting auto-review',
      'workspace.title': 'Workspace',
      'workspace.change': 'Change',
      'workspace.picking': 'Choosing…',
      'workspace.busy': 'Tasks are running; the workspace cannot change now',
      'settings.title': 'Collaboration settings',
      'settings.autoReview': 'Auto-review Codex results',
      'settings.autoReviewHint': 'When Codex finishes, the DeepSeek lead checks and reports automatically.',
      'settings.autoResume': 'Auto-resume after quota resets',
    'settings.autoResumeHint': 'Waiting tasks continue automatically once Codex quota is restored.',
    'settings.continuousMode': 'Continuous mode (DeepSeek drives next steps)',
    'settings.continuousModeHint': 'Codex keeps its current Max effort while DeepSeek decides the next task and keeps dispatching; if the goal is unfinished, one continuous run should last at least 1.5 hours unless quota runs out (default cap 4 hours).',
      'settings.sandbox': 'Codex sandbox',
      'settings.sandboxHint': 'Read-only makes no changes; workspace-write is recommended; full access disables Codex file sandboxing.',
      'sandbox.read-only': 'Read only',
      'sandbox.workspace-write': 'Workspace write (recommended)',
      'sandbox.danger-full-access': 'Full access (risky)',
      'settings.busy': 'Saving…',
      'import.title': 'Import a conversation',
      'import.summary': 'Import an existing Codex or DeepSeek conversation into the workspace; by default the DeepSeek lead reads it once and recommends which single model should take over next.',
      'import.open': 'Choose conversation',
      'import.collapse': 'Collapse',
      'import.tab.codex': 'Codex chats',
      'import.tab.deepseek': 'DeepSeek chats',
      'import.hint.codex': 'Selected Codex chat → exported to the workspace for the DeepSeek lead to read and triage next steps (only chats whose raw records still exist locally are listed).',
      'import.hint.deepseek': 'Selected DeepSeek chat → exported to the workspace for the DeepSeek lead to read and triage next steps (only user sessions visible in the DSH sidebar are listed).',
      'import.search': 'Search title or folder',
      'import.refresh': 'Refresh',
      'import.loading': 'Loading conversations…',
      'import.empty': 'No matching conversations.',
      'import.loadError': 'Could not load: {message}',
      'import.retry': 'Retry',
      'import.action': 'Import',
      'import.importing': 'Importing…',
      'import.handoff': 'Let {target} read it and prepare a handoff immediately',
      'import.handoffHint': 'Read-only: reports progress and recommends which single model should take the next step without changing files. When off, the context is only written to the workspace.',
      'import.targetLabel': 'Handoff reader',
      'import.targetOption.lead': 'DeepSeek lead triages & recommends (recommended)',
      'import.targetOption.codex': 'Codex only (read-only prep)',
      'import.targetOption.gemini': 'Gemini / local model only (read-only analysis)',
      'import.privacy': 'Writes to .workgroup/contexts: readable transcript, complete raw archive, tool records, and images. This can contain sensitive data; do not commit it to a public repository.',
      'import.noteHandoff': 'Imported “{title}”; {target} will read it and prepare the handoff.',
      'import.noteOnly': 'Imported “{title}”. No AI was woken; the next task can read it.',
      'import.error': 'Import failed: {message}',
      'import.archived': 'Archived',
      'import.count': '{n} context(s) imported',
      'import.more': 'Showing the first {n}; type a keyword to narrow the list.',
      'import.target.deepseek': 'DeepSeek lead',
      'import.target.codex': 'Codex',
      'import.target.gemini': 'Gemini',
      'import.targetJoin': ' and ',
      'task.source.handoff': 'Read-only handoff',
      'models.title': 'Models & reasoning',
      'models.open': 'Change',
      'models.collapse': 'Collapse',
      'models.refresh': 'Refresh models',
      'models.loading': 'Loading available models…',
      'models.loadError': 'Could not load models: {message}',
      'models.switchError': 'Switch failed: {message}',
      'models.retry': 'Retry',
      'models.lead': 'DeepSeek lead',
      'models.codex': 'Codex',
      'models.gemini': 'Gemini',
      'models.leadTag': 'DSH model',
      'models.codexTag': 'Codex model',
      'models.geminiTag': 'Gemini API',
      'models.geminiLocalTag': 'Local · Antigravity',
      'models.geminiClaudeTag': 'Local · Claude',
      'models.geminiOrchestratorTag': 'Local · Orchestrator',
      'models.geminiGroupLocal': 'Local · Antigravity (Google AI Pro)',
      'models.geminiGroupApi': 'Gemini API (Google AI Studio)',
      'models.model': 'Model',
      'models.effort': 'Reasoning effort',
      'models.noEffort': 'This model exposes no reasoning effort',
      'models.leadBusy': 'The lead is busy; switch again when it is idle',
      'models.codexBusy': 'Codex is working; switch after the current task ends',
      'models.leadHint': 'A lead switch applies from the next turn; without a manual choice the DSH default applies.',
      'models.codexHint': 'A Codex switch applies from the next task; without a manual choice the Codex config applies.',
      'models.geminiHint': 'Gemini API calls Google AI Studio directly; applies from the next message and requires an API key.',
      'models.geminiLocalHint': 'Uses your local Antigravity login and Google AI Pro quota (strictly read-only sandbox, no API key needed); applies from the next message.',
      'models.geminiLocalReady': 'Local ready',
      'models.geminiLocalUnavailable': 'Local unavailable',
      'models.geminiLocalQuota': 'Local quota: {summary}',
      'models.geminiLocalCli': 'Antigravity CLI v{version} · Read-only sandbox',
      'models.geminiKeyToggleShow': 'Manage Gemini API key (not needed for local models)',
      'models.geminiKeyToggleHide': 'Hide API key settings',
      'models.geminiBusy': 'Gemini is working; switch again when it is idle',
      'models.geminiNoModels': 'No Gemini models available',
      'models.geminiKey': 'Gemini API key',
      'models.geminiKeyConfigured': 'Key configured',
      'models.geminiKeyUnconfigured': 'No key configured',
      'models.geminiKeyMissing': 'Key needed',
      'models.geminiKeyPlaceholder': 'Paste a Google AI Studio API key',
      'models.geminiKeySave': 'Save key',
      'models.geminiKeySaving': 'Saving…',
      'models.geminiKeyClear': 'Clear key',
      'models.geminiKeyClearing': 'Clearing…',
      'models.geminiKeyHint': 'Gemini is unavailable without a key. The key is stored in your local DSH credentials; the UI never echoes it and it is not written to chat or the workgroup state file.',
      'models.geminiKeyError': 'Could not save key: {message}',
      'models.geminiKeyClearError': 'Could not clear key: {message}',
      'models.astraPreset': 'GPT-6.3-Astra · Persistent',
      'models.astraActive': 'gptAstra persistent thinking enabled',
    'models.persistentHint': 'Persistent is for long tasks: ordinary tasks may run up to about 4 hours, persistent runs up to about 24 hours, and a run with no output for 30 minutes is terminated early. Read-only handoff tasks are clamped to high to avoid idle runs.',
      'models.noReasoningHint': 'This model exposes no selectable reasoning effort; it runs with the adapter default.',
      'models.warning': 'Model note: {message}',
      'models.warningJoin': '; ',
      'models.sourceExplicit': 'Manual',
      'models.sourceConfig': 'Following Codex config',
      'models.sourceDefault': 'Following DSH default',
      'effort.off': 'Off',
      'effort.minimal': 'Minimal',
      'effort.low': 'Low',
      'effort.medium': 'Medium',
      'effort.high': 'High',
      'effort.xhigh': 'Extra high',
      'effort.max': 'Max',
      'effort.ultra': 'Ultra',
      'effort.persistent': 'Persistent',
      'effort.default': 'Default',
      'help.title': 'Group chat tips',
      'help.body': 'State your need or drop images/files directly; the DeepSeek lead triages and hands work to the single best-suited model so two models never duplicate the same task. Mention @codex or @gemini to address one directly.',
      'help.tip': 'Examples: “update the navbar based on this screenshot” (lead triages), “@codex fix the failing tests”, or “@gemini review this architecture”.',
      'composer.placeholder': 'Message the workgroup…  type @Codex / @DeepSeek / @Gemini to address one',
      'composer.send': 'Send',
      'composer.sending': 'Sending…',
      'composer.uploading': 'Uploading attachments and sending…',
      'composer.hint': 'Enter sends · Shift+Enter adds a line · drag, paste, or pick images, videos, and files',
      'composer.mentionCodex': '@Codex',
      'composer.mentionDeepseek': '@DeepSeek',
      'composer.mentionGemini': '@Gemini',
      'composer.label': 'Message the workgroup',
      'composer.attach': 'Attach images, videos, or files',
      'composer.attachments': 'Attachments to send',
      'composer.removeAttachment': 'Remove attachment {name}',
      'composer.dropTitle': 'Add attachments',
      'composer.dropHint': 'Drop to attach images, videos, or files',
      'sessions.title': 'Sessions',
      'sessions.toggle': 'Sessions',
      'sessions.close': 'Close sessions',
      'sessions.new': 'New session',
      'sessions.creating': 'Creating…',
      'sessions.unnamed': 'Untitled session',
      'sessions.messages': '{n} messages',
      'sessions.badge.running': 'Working',
      'sessions.badge.waiting': 'Waiting',
      'sessions.badge.queued': 'Queued',
      'sessions.rename': 'Rename',
      'sessions.renameNamed': 'Rename session {name}',
      'sessions.renamePlaceholder': 'Session name',
      'sessions.delete': 'Delete',
      'sessions.deleteNamed': 'Delete session {name}',
      'sessions.deleteConfirm': 'Delete session “{name}”? This cannot be undone.',
      'sessions.deleting': 'Deleting…',
      'sessions.saving': 'Saving…',
      'sessions.save': 'Save',
      'sessions.cancel': 'Cancel',
      'sessions.switchTo': 'Switch to session {name}',
      'sessions.current': 'Current session: {name}',
      'sessions.error': 'Session action failed: {message}',
      'sessions.errorBusy': 'Session is busy: {message}',
      'sessions.busyHint': 'The DeepSeek lead or Gemini is working; switching, creating, or deleting sessions is disabled until it finishes.',
      'sessions.busySwitch': 'The DeepSeek lead or Gemini is working; switching is unavailable',
      'sessions.empty': 'No sessions yet.',
      'sessions.nameRequired': 'Session name cannot be empty',
      'live.region': 'Live AI activity',
      'live.sectionLabel': '{name} live activity',
      'live.thinking': 'Thinking',
      'live.tools': 'Tools / commands',
      'live.answer': 'Answer',
      'live.waiting': 'Waiting for output…',
      'live.collapse': 'Collapse',
      'live.expand': 'Expand',
      'live.stop': 'Stop',
      'live.status.codex': 'Running',
      'live.status.thinking': 'Thinking',
      'live.status.tool': 'Running tools',
      'live.status.responding': 'Responding',
      'live.status.waiting': 'Waiting',
      'process.show': 'View process',
      'process.hide': 'Hide process',
      'message.duration': '{s}s',
      'message.localBadge': 'Local',
      'message.reviewBadge': 'Review #{n}',
      'message.roundBadge': 'Fix round {n}',
      'message.recall': 'Recall',
      'message.recalling': 'Recalling…',
      'message.recallConfirmYes': 'Recall message',
      'message.recallCancel': 'Cancel',
      'message.recallHint': 'Recalling removes the message content from the workgroup history. AI work that already started is not rolled back; queued tasks or wakes that have not started are cancelled.',
      'message.recalled': 'You recalled a message',
      'message.thinking': 'Thinking',
      'message.thinkingShow': 'Show thinking',
      'message.thinkingHide': 'Hide thinking',
      'message.thinkingChars': '{n} chars',
      'attachments.label': 'Attachments',
      'attachment.kind.image': 'Image',
      'attachment.kind.video': 'Video',
      'attachment.kind.audio': 'Audio',
      'attachment.kind.pdf': 'PDF',
      'attachment.kind.text': 'Text',
      'attachment.kind.file': 'File',
      'attachment.unnamed': 'Attachment',
      'attachment.openImage': 'View image {name}',
      'attachment.openFile': 'Open attachment {name}',
      'attachment.videoLabel': 'Video {name}',
      'attachment.uploadError': 'Attachment upload failed: {message}',
      'messages.jumpBottom': 'Back to latest',
      'rail.toggle': 'Tasks & settings',
      'rail.close': 'Close tasks and settings',
      'empty.title': 'Start collaborating',
      'empty.body': 'Send your request or drop files directly. The DeepSeek lead triages work to the single best model: quick tasks stay with the lead, complex coding goes to Codex with auto-review, and multimodal/long-context/second-opinion tasks go to local Antigravity (Gemini 4 / Claude 5.5) or Gemini API.',
      'empty.exampleHint': 'Click an example to fill the composer',
      'empty.example1': 'Read this project and list the 3 changes most worth doing first',
      'empty.example2': '@codex fix the failing tests in this project and report verification results',
      'empty.example3': '@gemini review this screenshot and point out the 3 UI issues most worth fixing first',
      'error.actionFailed': 'Action failed: {message}',
      'error.noWorkspace': 'No directory picker is available.',
      'status.workgroupError': 'The workgroup is temporarily unavailable',
      'status.workgroupErrorDetail': 'The workgroup is temporarily unavailable: {error}',
      'time.justNow': 'just now',
    }

    const STATUS_KEYS = {
      idle: 'status.idle',
      running: 'status.working',
      working: 'status.working',
      starting: 'status.starting',
      error: 'status.error',
      unconfigured: 'status.unconfigured',
      offline: 'status.offline',
      limited: 'status.limited',
      queued: 'status.queued',
    }
    const TASK_STATUS_KEYS = {
      queued: 'task.status.queued',
      running: 'task.status.running',
      waiting_quota: 'task.status.waiting_quota',
      done: 'task.status.done',
      failed: 'task.status.failed',
      cancelled: 'task.status.cancelled',
    }
    const LIVE_STATUS_KEYS = {
      running: 'status.working',
      working: 'status.working',
      starting: 'status.starting',
      idle: 'status.idle',
      queued: 'status.queued',
      waiting: 'live.status.waiting',
      thinking: 'live.status.thinking',
      tool: 'live.status.tool',
      tools: 'live.status.tool',
      responding: 'live.status.responding',
      speaking: 'live.status.responding',
      writing: 'live.status.responding',
      streaming: 'live.status.responding',
      error: 'status.error',
    }
    const EFFORT_KEYS = {
      off: 'effort.off',
      minimal: 'effort.minimal',
      low: 'effort.low',
      medium: 'effort.medium',
      high: 'effort.high',
      xhigh: 'effort.xhigh',
      max: 'effort.max',
      ultra: 'effort.ultra',
      persistent: 'effort.persistent',
    }

    function effortText(t, id, fallback = '') {
      const key = EFFORT_KEYS[String(id ?? '')]
      return key === undefined ? (fallback || String(id ?? '')) : t(key)
    }

    function pad(value) { return String(value).padStart(2, '0') }

    function clock(time) {
      const date = new Date(time)
      if (!Number.isFinite(date.getTime())) return ''
      return `${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    function durationSeconds(ms) {
      return Math.max(1, Math.round(Number(ms || 0) / 1000))
    }

    function formatDayTime(time, reference = Date.now()) {
      const date = new Date(time)
      if (!Number.isFinite(date.getTime())) return ''
      const ref = new Date(reference)
      const sameDay = date.getFullYear() === ref.getFullYear()
        && date.getMonth() === ref.getMonth()
        && date.getDate() === ref.getDate()
      if (sameDay) return clock(time)
      return `${date.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' })} ${clock(time)}`
    }

    function fullDateTime(time) {
      const date = new Date(time)
      return Number.isFinite(date.getTime()) ? date.toLocaleString() : ''
    }

    function formatSystemTime(time) {
      const date = new Date(time)
      if (!Number.isFinite(date.getTime())) return ''
      return `${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    function folderLabel(cwd) {
      const parts = String(cwd ?? '').replace(/[\\/]+$/, '').split(/[\\/]/).filter(part => part !== '')
      if (parts.length === 0) return ''
      return parts.slice(-2).join('/')
    }

    function groupModelsByProvider(models) {
      const groups = []
      const index = new Map()
      for (const item of models) {
        let group = index.get(item.provider)
        if (group === undefined) {
          group = { provider: item.provider, providerName: item.providerName || item.provider, models: [] }
          index.set(item.provider, group)
          groups.push(group)
        }
        group.models.push(item)
      }
      return groups
    }

    function safeUrl(url) {
      const value = String(url || '').trim()
      return /^(https?:\/\/|mailto:)/i.test(value) ? value : null
    }

    function errorMessage(error) {
      return error instanceof Error ? error.message : String(error)
    }

    function formatBytes(size) {
      const value = Number(size)
      if (!Number.isFinite(value) || value <= 0) return ''
      if (value < 1024) return `${Math.round(value)} B`
      const units = ['KB', 'MB', 'GB', 'TB']
      let amount = value / 1024
      let index = 0
      while (amount >= 1024 && index < units.length - 1) {
        amount /= 1024
        index += 1
      }
      const digits = amount >= 100 ? 0 : amount >= 10 ? 1 : 2
      return `${Number(amount.toFixed(digits))} ${units[index]}`
    }

    const ATTACHMENT_EXT_KINDS = {
      png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', bmp: 'image', svg: 'image', heic: 'image', avif: 'image',
      mp4: 'video', webm: 'video', mov: 'video', m4v: 'video', avi: 'video', mkv: 'video',
      mp3: 'audio', wav: 'audio', m4a: 'audio', ogg: 'audio', flac: 'audio', aac: 'audio',
      pdf: 'pdf',
      txt: 'text', md: 'text', markdown: 'text', json: 'text', csv: 'text', log: 'text', yaml: 'text', yml: 'text', xml: 'text',
      html: 'text', htm: 'text', css: 'text', js: 'text', mjs: 'text', cjs: 'text', ts: 'text', tsx: 'text', jsx: 'text',
      py: 'text', sql: 'text', toml: 'text', ini: 'text', sh: 'text', ps1: 'text',
    }

    const ATTACHMENT_MIME_EXT = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/gif': 'gif',
      'image/webp': 'webp',
      'video/mp4': 'mp4',
      'video/webm': 'webm',
      'video/quicktime': 'mov',
      'audio/mpeg': 'mp3',
      'audio/wav': 'wav',
      'audio/mp4': 'm4a',
      'application/pdf': 'pdf',
      'text/plain': 'txt',
      'text/markdown': 'md',
      'application/json': 'json',
    }

    function attachmentKind(name, mime) {
      const type = String(mime || '').toLowerCase()
      if (type.startsWith('image/')) return 'image'
      if (type.startsWith('video/')) return 'video'
      if (type.startsWith('audio/')) return 'audio'
      if (type === 'application/pdf') return 'pdf'
      if (type.startsWith('text/') || type === 'application/json' || type === 'application/xml' || type === 'application/javascript') return 'text'
      const ext = /\.([a-z0-9]+)$/i.exec(String(name || ''))
      return ext === null ? 'file' : (ATTACHMENT_EXT_KINDS[ext[1].toLowerCase()] || 'file')
    }

    function attachmentBadge(name, kind) {
      const match = /\.([a-z0-9]{1,5})$/i.exec(String(name || '').trim())
      if (match !== null) return match[1].toUpperCase()
      return { image: 'IMG', video: 'VID', audio: 'AUD', pdf: 'PDF', text: 'TXT', file: 'FILE' }[kind] || 'FILE'
    }

    function attachmentFallbackName(file, kind, seq = 0) {
      const type = String((file && file.type) || '').toLowerCase()
      const ext = ATTACHMENT_MIME_EXT[type]
        || { image: 'png', video: 'mp4', audio: 'mp3', pdf: 'pdf', text: 'txt' }[kind]
        || 'bin'
      return `pasted-${kind}-${Date.now()}${seq > 0 ? `-${seq}` : ''}.${ext}`
    }

    function attachmentDisplayName(attachment, t) {
      const name = attachment && typeof attachment.name === 'string' ? attachment.name.trim() : ''
      return name === '' ? t('attachment.unnamed') : name
    }

    function assetUrl(id) {
      return `api/workgroup/asset?id=${encodeURIComponent(String(id ?? ''))}`
    }

    function previewUrlFor(file) {
      try {
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') return URL.createObjectURL(file)
      } catch { /* preview is optional */ }
      return null
    }

    function revokeObjectUrls(items) {
      if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return
      for (const item of items || []) {
        if (item && item.previewUrl) {
          try { URL.revokeObjectURL(item.previewUrl) } catch { /* ignore */ }
        }
      }
    }

    function filesFromTransfer(transfer) {
      if (transfer === null || transfer === undefined) return []
      const files = []
      if (transfer.files && transfer.files.length > 0) {
        for (const file of Array.from(transfer.files)) {
          if (file) files.push(file)
        }
        if (files.length > 0) return files
      }
      if (transfer.items && transfer.items.length > 0) {
        for (const item of Array.from(transfer.items)) {
          if (item && item.kind === 'file') {
            let file = null
            try { file = item.getAsFile() } catch { file = null }
            if (file) files.push(file)
          }
        }
      }
      return files
    }

    function hasFilePayload(transfer) {
      if (transfer === null || transfer === undefined || transfer.types === null || transfer.types === undefined) return false
      try {
        const types = Array.from(transfer.types)
        return types.includes('Files') || types.includes('application/x-moz-file')
      } catch {
        return false
      }
    }

    async function uploadWorkgroupFile(file, name) {
      const uploadName = String(name || (file && file.name) || 'file')
      let response
      try {
        response = await fetch(`api/workgroup/upload?name=${encodeURIComponent(uploadName)}`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/octet-stream' },
          body: file,
        })
      } catch (error) {
        throw new Error(errorMessage(error))
      }
      let payload = null
      try { payload = await response.json() } catch { payload = null }
      const value = payload !== null && typeof payload === 'object' ? payload.value : null
      if (response.ok && payload !== null && payload.ok === true && value && value.id !== undefined && value.id !== null && String(value.id) !== '') {
        return value
      }
      if (payload !== null && payload.error && typeof payload.error.message === 'string' && payload.error.message !== '') {
        throw new Error(payload.error.message)
      }
      throw new Error(`HTTP ${response.status}`)
    }

    const INLINE_RE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\))/g

    function renderInline(text, keyPrefix) {
      const out = []
      let last = 0
      let match
      let index = 0
      INLINE_RE.lastIndex = 0
      const pushText = (value) => {
        if (value !== '') out.push(value)
      }
      while ((match = INLINE_RE.exec(String(text))) !== null) {
        pushText(String(text).slice(last, match.index))
        const token = match[0]
        const key = `${keyPrefix}-i${index++}`
        if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
          out.push(h('strong', { key }, token.slice(2, -2)))
        } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
          out.push(h('code', { key, className: 'wg-inline-code' }, token.slice(1, -1)))
        } else {
          const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)
          const href = link === null ? null : safeUrl(link[2])
          if (link !== null && href !== null) {
            out.push(h('a', {
              key, href, target: '_blank', rel: 'noreferrer noopener', className: 'wg-link',
            }, link[1]))
          } else {
            out.push(token)
          }
        }
        last = match.index + token.length
      }
      pushText(String(text).slice(last))
      return out
    }

    function Markdown({ text }) {
      const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n')
      const blocks = []
      let codeLines = null
      let codeLang = ''
      let key = 0
      const nextKey = (kind) => `${kind}-${key++}`
      let index = 0
      while (index < lines.length) {
        const line = lines[index]
        const fence = /^```\s*([^\s`]*)\s*$/.exec(line.trim())
        if (fence !== null) {
          if (codeLines === null) {
            codeLines = []
            codeLang = fence[1] || ''
          } else {
            blocks.push(h('pre', { key: nextKey('pre'), className: 'wg-code' },
              h('code', null, codeLines.join('\n'))))
            codeLines = null
            codeLang = ''
          }
          index += 1
          continue
        }
        if (codeLines !== null) {
          codeLines.push(line)
          index += 1
          continue
        }
        if (line.trim() === '') { index += 1; continue }
        const heading = /^(#{1,6})\s+(.*)$/.exec(line)
        if (heading !== null) {
          blocks.push(h('div', { key: nextKey('h'), className: 'wg-md-h' }, renderInline(heading[2], nextKey('hi'))))
          index += 1
          continue
        }
        const bullet = /^\s*[-*]\s+(.*)$/.exec(line)
        if (bullet !== null) {
          const items = []
          while (index < lines.length) {
            const item = /^\s*[-*]\s+(.*)$/.exec(lines[index])
            if (item === null) break
            items.push(h('li', { key: nextKey('li') }, renderInline(item[1], nextKey('lii'))))
            index += 1
          }
          blocks.push(h('ul', { key: nextKey('ul'), className: 'wg-md-list' }, items))
          continue
        }
        const ordered = /^\s*\d+[.)]\s+(.*)$/.exec(line)
        if (ordered !== null) {
          const items = []
          while (index < lines.length) {
            const item = /^\s*\d+[.)]\s+(.*)$/.exec(lines[index])
            if (item === null) break
            items.push(h('li', { key: nextKey('oli') }, renderInline(item[1], nextKey('olii'))))
            index += 1
          }
          blocks.push(h('ol', { key: nextKey('ol'), className: 'wg-md-list wg-md-ordered' }, items))
          continue
        }
        const quote = /^\s*>\s?(.*)$/.exec(line)
        if (quote !== null) {
          blocks.push(h('div', { key: nextKey('quote'), className: 'wg-md-quote' }, renderInline(quote[1], nextKey('quotei'))))
          index += 1
          continue
        }
        const paragraph = [line]
        index += 1
        while (index < lines.length) {
          const next = lines[index]
          if (next.trim() === '') break
          if (/^```/.test(next.trim())) break
          if (/^(#{1,6})\s+/.test(next)) break
          if (/^\s*[-*]\s+/.test(next)) break
          if (/^\s*\d+[.)]\s+/.test(next)) break
          if (/^\s*>\s?/.test(next)) break
          paragraph.push(next)
          index += 1
        }
        blocks.push(h('p', { key: nextKey('p'), className: 'wg-md-p' },
          paragraph.map((row, rowIndex) => h(React.Fragment, { key: `${rowIndex}` },
            rowIndex > 0 ? '\n' : null, renderInline(row, nextKey('pi'))))))
      }
      if (codeLines !== null) {
        blocks.push(h('pre', { key: nextKey('pre'), className: 'wg-code' },
          h('code', null, codeLines.join('\n'))))
      }
      return h('div', { className: 'wg-md' }, blocks)
    }

    function GroupIcon({ size = 22 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 32 32', fill: 'none', 'aria-hidden': true,
      },
      h('path', {
        d: 'M6.5 8.5h19A3.5 3.5 0 0 1 29 12v7.2a3.5 3.5 0 0 1-3.5 3.5h-7.2L12 27v-4.3H6.5A3.5 3.5 0 0 1 3 19.2V12a3.5 3.5 0 0 1 3.5-3.5Z',
        stroke: 'currentColor', strokeWidth: '1.6', strokeLinejoin: 'round',
      }),
      h('circle', { cx: '11', cy: '15.4', r: '1.6', fill: 'currentColor' }),
      h('circle', { cx: '18.1', cy: '15.4', r: '1.6', fill: 'currentColor' }),
      h('circle', { cx: '23.4', cy: '15.4', r: '1.3', fill: 'currentColor', opacity: '0.55' }))
    }

    function SendIcon({ size = 18 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M12 19V5M6.5 10.5 12 5l5.5 5.5', stroke: 'currentColor', strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function ClipIcon({ size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M20.5 11.5 12 20a5 5 0 0 1-7.07-7.07l8.5-8.5a3.3 3.3 0 0 1 4.67 4.67l-8.4 8.4a1.6 1.6 0 0 1-2.27-2.27l7.6-7.6',
          stroke: 'currentColor', strokeWidth: '1.7', strokeLinecap: 'round', strokeLinejoin: 'round',
        }))
    }

    function CloseIcon({ size = 12 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'm4 4 8 8M12 4l-8 8', stroke: 'currentColor', strokeWidth: '1.7', strokeLinecap: 'round' }))
    }

    function PencilIcon({ size = 12 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M11.3 2.8 13.2 4.7 5.4 12.5 2.8 13.2l.7-2.6 7.8-7.8Z', stroke: 'currentColor', strokeWidth: '1.4', strokeLinejoin: 'round' }))
    }

    function TrashIcon({ size = 12 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M3 4.5h10M6.2 4.5V3.2h3.6v1.3M4.4 4.5l.6 8.2h6l.6-8.2M6.6 6.8v3.6M9.4 6.8v3.6', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function ChevronIcon({ open }) {
      return h('svg', {
        width: 13, height: 13, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true,
        style: { transform: open ? 'rotate(90deg)' : 'rotate(0deg)', transition: 'transform 120ms ease' },
      }, h('path', { d: 'm5.5 3.5 4.5 4.5-4.5 4.5', stroke: 'currentColor', strokeWidth: '1.6', strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function authorLabelFor(author, t) {
      if (author === 'user') return t('author.you')
      if (author === 'deepseek') return t('author.deepseek')
      if (author === 'codex') return t('author.codex')
      if (author === 'gemini') return t('author.gemini')
      return t('author.system')
    }

    function liveStatusText(t, agent, item) {
      const raw = item && typeof item.status === 'string' ? item.status.trim() : ''
      if (raw !== '') {
        const key = LIVE_STATUS_KEYS[raw]
        return key === undefined ? raw : t(key)
      }
      return agent === 'codex' ? t('live.status.codex') : t('status.working')
    }

    function liveToolLabel(tool) {
      if (tool === null || tool === undefined) return ''
      if (typeof tool === 'string') return tool.trim()
      if (typeof tool === 'number' || typeof tool === 'boolean') return String(tool)
      if (typeof tool !== 'object') return String(tool)
      const name = typeof tool.name === 'string' ? tool.name.trim() : (typeof tool.tool === 'string' ? tool.tool.trim() : '')
      const rawDetail = tool.argument ?? tool.args ?? tool.command ?? tool.cmd ?? tool.detail ?? tool.input ?? tool.path ?? tool.description
      let detail = ''
      if (typeof rawDetail === 'string') detail = rawDetail.trim()
      else if (rawDetail !== undefined && rawDetail !== null) {
        try { detail = JSON.stringify(rawDetail) } catch { detail = String(rawDetail) }
      }
      if (name !== '' && detail !== '') return `${name} ${detail}`
      if (name !== '') return name
      if (detail !== '') return detail
      try { return JSON.stringify(tool) } catch { return String(tool) }
    }

    function sessionFlagCount(value) {
      if (value === true) return 1
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) return Math.floor(value)
      if (typeof value === 'string' && value.trim() !== '') {
        const n = Number(value)
        if (Number.isFinite(n) && n > 0) return Math.floor(n)
      }
      return 0
    }

    function resolveActiveSessionId(state) {
      if (state === null || state === undefined || typeof state !== 'object') return ''
      if (typeof state.activeSessionId === 'string' && state.activeSessionId.trim() !== '') return state.activeSessionId.trim()
      const list = Array.isArray(state.sessions) ? state.sessions : []
      for (const item of list) {
        if (item !== null && typeof item === 'object' && item.active === true && typeof item.id === 'string' && item.id.trim() !== '') return item.id.trim()
      }
      if (state.room !== null && typeof state.room === 'object' && typeof state.room.id === 'string' && state.room.id.trim() !== '') return state.room.id.trim()
      return ''
    }

    function normalizeSessionList(state, t) {
      const raw = state && Array.isArray(state.sessions) ? state.sessions : []
      const list = []
      const seen = new Set()
      for (const item of raw) {
        if (item === null || typeof item !== 'object') continue
        const id = typeof item.id === 'string' ? item.id.trim() : ''
        if (id === '' || seen.has(id)) continue
        seen.add(id)
        list.push({
          id,
          name: typeof item.name === 'string' && item.name.trim() !== '' ? item.name.trim() : t('sessions.unnamed'),
          active: false,
          createdAt: Number.isFinite(item.createdAt) ? item.createdAt : 0,
          updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : 0,
          messageCount: Number.isFinite(item.messageCount) ? Math.max(0, Math.floor(item.messageCount)) : 0,
          workspace: typeof item.workspace === 'string' ? item.workspace : '',
          running: item.running,
          queued: item.queued,
          waiting: item.waiting,
          synthetic: false,
        })
      }
      if (list.length === 0) {
        const room = state && state.room && typeof state.room === 'object' ? state.room : {}
        const messages = state && Array.isArray(state.messages) ? state.messages : []
        const fallbackId = resolveActiveSessionId(state) || 'main'
        const lastTime = messages.length > 0 && Number.isFinite(messages[messages.length - 1].time) ? messages[messages.length - 1].time : 0
        list.push({
          id: fallbackId,
          name: typeof room.name === 'string' && room.name.trim() !== '' ? room.name.trim() : t('page.title.fallback'),
          active: true,
          createdAt: Number.isFinite(room.createdAt) ? room.createdAt : 0,
          updatedAt: lastTime,
          messageCount: messages.length,
          workspace: typeof room.workspace === 'string' ? room.workspace : '',
          running: false,
          queued: false,
          waiting: false,
          synthetic: true,
        })
        return list
      }
      let resolved = resolveActiveSessionId(state)
      if (resolved === '' || !list.some(item => item.id === resolved)) {
        const flagged = raw.find(item => item !== null && typeof item === 'object' && item.active === true
          && typeof item.id === 'string' && list.some(entry => entry.id === item.id.trim()))
        resolved = flagged !== undefined ? flagged.id.trim() : list[0].id
      }
      for (const item of list) item.active = item.id === resolved
      return list
    }

    function sessionErrorText(result, t) {
      const error = result && typeof result === 'object' && result.error && typeof result.error === 'object' ? result.error : null
      const code = error && typeof error.code === 'string' ? error.code : ''
      const message = error && typeof error.message === 'string' && error.message.trim() !== ''
        ? error.message.trim()
        : (code !== '' ? code : 'unknown error')
      return t(code === 'workgroup/busy' ? 'sessions.errorBusy' : 'sessions.error', { message })
    }

    function AgentAvatar({ author }) {
      if (author === 'user') {
        return h('span', { className: 'wg-avatar wg-avatar-user', 'aria-hidden': true },
          h('svg', { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none' },
            h('circle', { cx: '12', cy: '8', r: '3.2', stroke: 'currentColor', strokeWidth: '1.7' }),
            h('path', { d: 'M5.5 20c.4-4 2.7-6 6.5-6s6.1 2 6.5 6', stroke: 'currentColor', strokeWidth: '1.7', strokeLinecap: 'round' })))
      }
      if (author === 'codex') return h('span', { className: 'wg-avatar wg-avatar-codex', 'aria-hidden': true }, 'C')
      if (author === 'gemini') return h('span', { className: 'wg-avatar wg-avatar-gemini', 'aria-hidden': true }, 'G')
      return h('span', { className: 'wg-avatar wg-avatar-deepseek', 'aria-hidden': true },
        h('svg', { width: 17, height: 17, viewBox: '0 0 24 24', fill: 'none' },
          h('path', { d: 'M12 3.2 14 9l5.8 2L14 13l-2 5.8L10 13l-5.8-2L10 9l2-5.8Z', stroke: 'currentColor', strokeWidth: '1.6', strokeLinejoin: 'round' }),
          h('circle', { cx: '19.2', cy: '5.1', r: '1.2', fill: 'currentColor' })))
    }

    function ProcessBlock({ id, items, t, open, onToggle }) {
      if (!Array.isArray(items) || items.length === 0) return null
      return h('div', { className: 'wg-process-wrap' },
        h('button', {
          type: 'button', className: 'wg-process-toggle', 'aria-expanded': open,
          'aria-controls': id, onClick: onToggle,
        }, h(ChevronIcon, { open }), h('span', null, open ? t('process.hide') : t('process.show'))),
        open && h('div', { className: 'wg-process', id },
          items.map((item, index) => h('div', { key: `${index}`, className: 'wg-process-line' }, item))))
    }

    function AttachmentList({ attachments, t }) {
      const items = Array.isArray(attachments)
        ? attachments.filter(item => item !== null && typeof item === 'object' && item.id !== undefined && item.id !== null && String(item.id) !== '')
        : []
      if (items.length === 0) return null
      return h('div', { className: 'wg-attachments', role: 'group', 'aria-label': t('attachments.label') },
        items.map((attachment, index) => {
          const id = String(attachment.id)
          const name = attachmentDisplayName(attachment, t)
          const kind = ['image', 'video', 'audio', 'pdf', 'text', 'file'].includes(attachment.kind)
            ? attachment.kind
            : attachmentKind(name, attachment.mime)
          const url = assetUrl(id)
          const meta = [t(`attachment.kind.${kind}`)]
          const sizeLabel = formatBytes(attachment.size)
          if (sizeLabel !== '') meta.push(sizeLabel)
          if (kind === 'image') {
            return h('a', {
              key: `${id}-${index}`,
              className: 'wg-attachment-image-link',
              href: url, target: '_blank', rel: 'noreferrer noopener',
              title: name, 'aria-label': t('attachment.openImage', { name }),
            }, h('img', { className: 'wg-attachment-image', src: url, alt: name, loading: 'lazy' }))
          }
          if (kind === 'video') {
            return h('div', { key: `${id}-${index}`, className: 'wg-attachment-video-wrap' },
              h('video', {
                className: 'wg-attachment-video', src: url, controls: true, preload: 'metadata', playsInline: true,
                'aria-label': t('attachment.videoLabel', { name }),
              }))
          }
          return h('a', {
            key: `${id}-${index}`,
            className: 'wg-attachment-file',
            href: url, target: '_blank', rel: 'noreferrer noopener',
            title: name, 'aria-label': t('attachment.openFile', { name }),
          },
          h('span', { className: 'wg-attachment-file-badge', 'aria-hidden': true }, attachmentBadge(name, kind)),
          h('span', { className: 'wg-attachment-file-text' },
            h('span', { className: 'wg-attachment-file-name' }, name),
            h('span', { className: 'wg-attachment-file-meta' }, meta.join(' · '))))
        }))
    }

    function PendingAttachment({ item, t, disabled, onRemove }) {
      const removeLabel = t('composer.removeAttachment', { name: item.name })
      const meta = [t(`attachment.kind.${item.kind}`)]
      const sizeLabel = formatBytes(item.size)
      if (sizeLabel !== '') meta.push(sizeLabel)
      let preview
      if (item.kind === 'image' && item.previewUrl !== null) {
        preview = h('img', { className: 'wg-pending-image', src: item.previewUrl, alt: '' })
      } else if (item.kind === 'video' && item.previewUrl !== null) {
        preview = h('video', {
          className: 'wg-pending-video', src: item.previewUrl, controls: true, muted: true,
          playsInline: true, preload: 'metadata', 'aria-label': t('attachment.videoLabel', { name: item.name }),
        })
      } else {
        preview = h('span', { className: 'wg-pending-badge', 'aria-hidden': true }, attachmentBadge(item.name, item.kind))
      }
      return h('div', { className: `wg-pending-item wg-pending-item-${item.kind}` },
        h('div', { className: 'wg-pending-preview' }, preview),
        h('div', { className: 'wg-pending-meta' },
          h('span', { className: 'wg-pending-name', title: item.name }, item.name),
          h('span', { className: 'wg-pending-sub' }, meta.join(' · '))),
        h('button', {
          type: 'button', className: 'wg-pending-remove', disabled,
          'aria-label': removeLabel, title: removeLabel, onClick: () => onRemove(item.key),
        }, h(CloseIcon, { size: 12 })))
    }

    function ThinkingBlock({ id, text, t, open, onToggle }) {
      const count = Array.from(text).length
      return h('div', { className: 'wg-thinking-wrap' },
        h('button', {
          type: 'button', className: 'wg-thinking-toggle',
          'aria-expanded': open === true, 'aria-controls': id,
          onClick: () => { if (typeof onToggle === 'function') onToggle() },
        },
        h(ChevronIcon, { open: open === true }),
        h('span', null, open === true ? t('message.thinkingHide') : t('message.thinkingShow')),
        h('span', { className: 'wg-thinking-count' }, t('message.thinkingChars', { n: count }))),
        h('div', {
          className: 'wg-thinking', id, role: 'group', 'aria-label': t('message.thinking'),
          hidden: open !== true,
        }, h('div', { className: 'wg-thinking-text' }, text)))
    }

    function LivePanel({ live, t, openMap, onToggle, onStopGemini }) {
      if (live === null || live === undefined || typeof live !== 'object') return null
      const order = ['deepseek', 'codex', 'gemini']
      const activeAgents = order.filter(agent => live[agent] && typeof live[agent] === 'object' && live[agent].active === true)
      if (activeAgents.length === 0) return null
      return h('div', { className: 'wg-live', role: 'region', 'aria-label': t('live.region') },
        h('div', { className: 'wg-live-region-head' },
          h('span', { className: 'wg-live-region-dot', 'aria-hidden': true }),
          h('span', null, t('live.region'))),
        activeAgents.map((agent) => {
          const item = live[agent]
          const open = openMap === null || openMap === undefined ? true : openMap[agent] !== false
          const thinking = typeof item.thinking === 'string' ? item.thinking : ''
          const text = typeof item.text === 'string' ? item.text : ''
          const tools = Array.isArray(item.tools)
            ? item.tools.map(tool => liveToolLabel(tool)).filter(label => label !== '')
            : []
          const title = typeof item.title === 'string' ? item.title.trim() : ''
          const progress = typeof item.progress === 'string' ? item.progress.trim() : ''
          const taskId = item.taskId !== undefined && item.taskId !== null ? String(item.taskId).trim() : ''
          const updatedAt = Number.isFinite(item.updatedAt) && item.updatedAt > 0 ? item.updatedAt : null
          const statusText = liveStatusText(t, agent, item)
          const bodyId = `wg-live-${agent}-body`
          const subItems = []
          if (agent === 'codex') {
            if (title !== '') subItems.push(h('span', { key: 'title', className: 'wg-live-title-text' }, title))
            if (progress !== '') subItems.push(h('span', { key: 'progress', className: 'wg-live-progress' }, progress))
          }
          if (updatedAt !== null) {
            subItems.push(h('time', { key: 'time', className: 'wg-live-time', title: fullDateTime(updatedAt) }, formatSystemTime(updatedAt)))
          }
          const bodyItems = []
          if (thinking !== '') {
            bodyItems.push(h('div', { key: 'thinking', className: 'wg-live-block wg-live-thinking' },
              h('div', { className: 'wg-live-label' }, t('live.thinking')),
              h('div', { className: 'wg-live-thinking-text' }, thinking)))
          }
          if (tools.length > 0) {
            bodyItems.push(h('div', { key: 'tools', className: 'wg-live-block wg-live-tools' },
              h('div', { className: 'wg-live-label' }, t('live.tools'), h('span', { className: 'wg-live-count' }, String(tools.length))),
              h('div', { className: 'wg-live-tool-list', role: 'list' },
                tools.map((label, index) => h('div', { key: `${index}`, className: 'wg-live-tool', role: 'listitem' },
                  h('span', { className: 'wg-live-tool-index', 'aria-hidden': true }, String(index + 1)),
                  h('code', { className: 'wg-live-tool-text' }, label))))))
          }
          if (text !== '') {
            bodyItems.push(h('div', { key: 'text', className: 'wg-live-block wg-live-answer' },
              h('div', { className: 'wg-live-label' }, t('live.answer')),
              h('div', { className: 'wg-live-answer-text' }, h(Markdown, { text }))))
          }
          if (bodyItems.length === 0) {
            bodyItems.push(h('div', { key: 'waiting', className: 'wg-live-waiting' }, t('live.waiting')))
          }
          return h('section', {
            key: agent,
            className: `wg-live-section wg-live-${agent}`,
            'aria-label': t('live.sectionLabel', { name: authorLabelFor(agent, t) }),
            'aria-busy': true,
          },
          h('div', { className: 'wg-live-head' },
            h(AgentAvatar, { author: agent }),
            h('div', { className: 'wg-live-heading' },
              h('div', { className: 'wg-live-name-row' },
                h('span', { className: 'wg-live-name' }, authorLabelFor(agent, t)),
                h('span', { className: 'wg-live-status', role: 'status', 'aria-live': 'polite' },
                  h('span', { className: 'wg-live-dots', 'aria-hidden': true }, h('span'), h('span'), h('span')),
                  h('span', null, statusText)),
                agent === 'codex' && taskId !== '' && h('span', { className: 'wg-tag' }, `#${taskId.replace(/^task-/, '')}`)),
              subItems.length > 0 && h('div', { className: 'wg-live-sub' }, subItems)),
            agent === 'gemini' && typeof onStopGemini === 'function' && h('button', {
              type: 'button', className: 'wg-live-stop',
              onClick: () => onStopGemini(),
            }, t('live.stop')),
            h('button', {
              type: 'button', className: 'wg-live-toggle',
              'aria-expanded': open, 'aria-controls': bodyId,
              onClick: () => { if (typeof onToggle === 'function') onToggle(agent) },
            }, h(ChevronIcon, { open }), h('span', null, open ? t('live.collapse') : t('live.expand')))),
          open && h('div', { className: 'wg-live-body', id: bodyId }, bodyItems))
        }))
    }

    function MessageRow({
      message, t, expanded, onToggleProcess,
      thinkingOpen = false, onToggleThinking = null,
      recallConfirm = false, recallBusy = false, onRecallRequest, onRecallCancel, onRecallConfirm,
    }) {
      const authorLabel = authorLabelFor(message.author, t)
      const processItems = message.meta && Array.isArray(message.meta.process) ? message.meta.process : []
      const processOpen = expanded === true

      if (message.recalled === true) {
        return h('div', { className: 'wg-recalled-row', role: 'note' },
          h('span', { className: 'wg-recalled-line' }, t('message.recalled')),
          h('time', { className: 'wg-recalled-time', title: fullDateTime(message.time) }, formatSystemTime(message.time)))
      }

      const rawAttachments = message.meta && Array.isArray(message.meta.attachments)
        ? message.meta.attachments
        : (Array.isArray(message.attachments) ? message.attachments : [])
      const attachments = rawAttachments.filter(item => item !== null && typeof item === 'object'
        && item.id !== undefined && item.id !== null && String(item.id) !== '')
      const text = typeof message.text === 'string' ? message.text : ''
      const hasText = text.trim() !== ''
      const hasAttachments = attachments.length > 0
      const isAI = message.author === 'deepseek' || message.author === 'codex' || message.author === 'gemini'
      const thinkingText = message.meta && typeof message.meta.thinking === 'string' ? message.meta.thinking : ''
      const hasThinking = isAI && thinkingText.trim() !== ''

      if (message.kind !== 'message' || message.author === 'system') {
        const error = message.kind === 'error'
        const prefix = message.author === 'system' ? '' : `${authorLabel} · `
        return h('div', { className: 'wg-system-row' },
          h('div', { className: `wg-system-line${error ? ' wg-system-error' : ''}` },
            h('span', { className: 'wg-system-dot', 'aria-hidden': true }),
            h('span', { className: 'wg-system-text' },
              prefix !== '' && h('span', { className: 'wg-system-author' }, prefix.trim()),
              message.text),
            h('time', { className: 'wg-system-time', title: fullDateTime(message.time) }, formatSystemTime(message.time))))
      }

      const isUser = message.author === 'user'
      const isCodex = message.author === 'codex'
      const isGemini = message.author === 'gemini'
      const hasDuration = (isCodex || isGemini) && message.meta && Number.isFinite(message.meta.durationMs)
      const geminiModelBadge = isGemini && message.meta
        ? (typeof message.meta.modelName === 'string' && message.meta.modelName.trim() !== ''
          ? message.meta.modelName.trim()
          : (typeof message.meta.model === 'string' && message.meta.model.trim() !== ''
            ? message.meta.model.trim().replace(/^agy:/, '')
            : null))
        : null
      const geminiIsLocal = isGemini && message.meta
        && (message.meta.provider === 'antigravity' || (typeof message.meta.model === 'string' && message.meta.model.startsWith('agy:')))
      const reviewTask = message.author === 'deepseek' && message.meta?.reviewTaskId
        ? String(message.meta.reviewTaskId).replace(/^task-/, '')
        : null
      const fixRound = isCodex && message.meta && message.meta.round > 0 ? message.meta.round : null
      return h('div', { className: `wg-message${isUser ? ' wg-message-user' : ''}` },
        !isUser && h(AgentAvatar, { author: message.author }),
        h('div', { className: 'wg-message-main' },
          h('div', { className: 'wg-message-head' },
            h('span', { className: 'wg-message-author' }, authorLabel),
            message.author === 'deepseek' && h('span', { className: 'wg-role-badge' }, t('role.lead')),
            geminiModelBadge !== null && h('span', { className: 'wg-tag' },
              `${geminiIsLocal ? `${t('message.localBadge')} · ` : ''}${geminiModelBadge}`),
            reviewTask !== null && h('span', { className: 'wg-tag' }, t('message.reviewBadge', { n: reviewTask })),
            fixRound !== null && h('span', { className: 'wg-tag' }, t('message.roundBadge', { n: fixRound })),
            hasDuration && h('span', { className: 'wg-message-meta' },
              t('message.duration', { s: durationSeconds(message.meta.durationMs) })),
            h('time', { className: 'wg-message-time', title: fullDateTime(message.time) }, formatSystemTime(message.time)),
            isUser && !recallConfirm && h('button', {
              type: 'button',
              className: 'wg-recall-trigger',
              title: t('message.recallHint'),
              'aria-label': t('message.recall'),
              onClick: () => onRecallRequest(message.id),
            }, t('message.recall'))),
          hasText && h('div', { className: `wg-bubble${isUser ? ' wg-bubble-user' : ''}${isCodex ? ' wg-bubble-codex' : ''}${isGemini ? ' wg-bubble-gemini' : ''}` },
            h(Markdown, { text })),
          hasAttachments && h(AttachmentList, { attachments, t }),
          hasThinking && h(ThinkingBlock, {
            id: `${message.id}-thinking`, text: thinkingText, t, open: thinkingOpen === true,
            onToggle: typeof onToggleThinking === 'function' ? () => onToggleThinking(message.id) : null,
          }),
          isUser && recallConfirm && h('div', { className: 'wg-recall-confirm', role: 'group', 'aria-label': t('message.recall') },
            h('div', { className: 'wg-recall-confirm-text' }, t('message.recallHint')),
            h('div', { className: 'wg-recall-confirm-actions' },
              h('button', {
                type: 'button', className: 'wg-recall-cancel', disabled: recallBusy,
                onClick: onRecallCancel,
              }, t('message.recallCancel')),
              h('button', {
                type: 'button', className: 'wg-recall-yes', disabled: recallBusy,
                onClick: () => onRecallConfirm(message.id),
              }, recallBusy ? t('message.recalling') : t('message.recallConfirmYes')))),
          h(ProcessBlock, {
            id: `${message.id}-process`, items: processItems, t, open: processOpen,
            onToggle: () => onToggleProcess(message.id),
          })),
        isUser && h(AgentAvatar, { author: 'user' }))
    }

    function MemberChip({ role, status, meta, autoResume, t }) {
      const effectiveStatus = role === 'gemini' && meta && meta.configured === false
        && status !== 'error' && status !== 'working' && status !== 'running'
        ? 'unconfigured'
        : status
      const statusKey = STATUS_KEYS[effectiveStatus] || 'status.idle'
      let extra = ''
      if (role === 'codex' && effectiveStatus === 'limited' && meta && Number.isFinite(meta.limitedUntil)) {
        extra = t(autoResume ? 'status.until' : 'status.untilManual', { time: formatDayTime(meta.limitedUntil) })
        if (meta.waiting > 0) extra = `${extra} · ${t('member.waiting', { n: meta.waiting })}`
      } else if (role === 'codex' && meta && meta.waiting > 0) {
        extra = t('member.waiting', { n: meta.waiting })
      } else if (meta && meta.queued > 0) {
        extra = t('member.queued', { n: meta.queued })
      }
      let label = t(statusKey)
      if (role === 'codex' && effectiveStatus === 'limited') label = t('status.limited')
      const dotTone = effectiveStatus === 'working' || effectiveStatus === 'running' ? 'brand'
        : effectiveStatus === 'limited' || effectiveStatus === 'starting' || effectiveStatus === 'unconfigured' ? 'warn'
          : effectiveStatus === 'error' ? 'error' : effectiveStatus === 'idle' ? 'success' : 'idle'
      const name = role === 'deepseek' ? t('author.deepseek') : role === 'codex' ? t('author.codex') : t('author.gemini')
      const glyph = role === 'codex' ? 'C' : role === 'gemini' ? 'G' : 'D'
      return h('div', { className: 'wg-member' },
        h('span', { className: `wg-avatar wg-avatar-${role}`, 'aria-hidden': true }, glyph),
        h('div', { className: 'wg-member-text' },
          h('div', { className: 'wg-member-name' },
            name,
            role === 'deepseek' && h('span', { className: 'wg-role-badge' }, t('role.lead'))),
          h('div', { className: 'wg-member-status' },
            h('span', { className: `wg-dot wg-dot-${dotTone}`, 'aria-hidden': true }),
            h('span', null, label),
            extra !== '' && h('span', { className: 'wg-member-extra' }, extra))))
    }

    function TaskRow({ task, t, actionBusy, onCancel, onRetry, autoResume, quotaLimited, reviewState }) {
      const manualWaiting = task.status === 'waiting_quota' && (!autoResume || !Number.isFinite(task.resumeAt))
      const statusKey = manualWaiting ? 'task.status.waiting_manual' : (TASK_STATUS_KEYS[task.status] || 'task.status.queued')
      const active = task.status === 'running' || task.status === 'queued' || task.status === 'waiting_quota'
      let subtitle = ''
      if (task.status === 'waiting_quota') {
        if (Number.isFinite(task.resumeAt)) {
          subtitle = autoResume
            ? t('task.resumeAt', { time: formatDayTime(task.resumeAt) })
            : t('task.quotaManual', { time: formatDayTime(task.resumeAt) })
        }
      }
      else if (task.status === 'running') subtitle = task.progress || t('task.status.running')
      else if (task.status === 'done' && Number.isFinite(task.durationMs)) subtitle = t('task.duration', { s: durationSeconds(task.durationMs) })
      else if (task.status === 'failed' && task.error) subtitle = task.error
      else if (task.status === 'queued') subtitle = task.source === 'lead' ? 'Codex' : ''
      const retryable = task.status === 'failed' || task.status === 'cancelled'
        || (task.status === 'waiting_quota' && quotaLimited !== true)
      const retryLabel = task.status === 'waiting_quota' ? t('tasks.resume') : t('tasks.retry')
      const busy = actionBusy === task.id
      return h('div', { className: 'wg-task' },
        h('div', { className: 'wg-task-top' },
          h('span', { className: `wg-task-status wg-task-${task.status}` }, t(statusKey)),
          h('span', { className: 'wg-task-id' },
            task.source === 'handoff' && h('span', { className: 'wg-tag' }, t('task.source.handoff')),
            `#${String(task.id).replace(/^task-/, '')}`)),
        h('div', { className: 'wg-task-title', title: task.title }, task.title),
        subtitle !== '' && h('div', { className: `wg-task-sub${task.status === 'failed' ? ' wg-task-sub-error' : ''}` }, subtitle),
        h('div', { className: 'wg-task-actions' },
          retryable && h('button', {
            type: 'button', className: 'wg-text-button', disabled: busy, onClick: () => onRetry(task.id),
          }, retryLabel),
          active && h('button', {
            type: 'button', className: 'wg-text-button', disabled: busy, onClick: () => onCancel(task.id),
          }, t('tasks.cancel'))),
        reviewState !== null && h('div', { className: `wg-task-review${reviewState === 'reviewed' ? '' : ' wg-task-review-pending'}` },
          reviewState === 'reviewed' ? t('task.reviewed') : t('task.reviewPending')))
    }

    function SwitchRow({ id, label, hint, checked, disabled, onToggle, t }) {
      const hintId = `${id}-hint`
      return h('div', { className: 'wg-switch-row' },
        h('div', { className: 'wg-switch-copy' },
          h('div', { className: 'wg-switch-label' }, label),
          h('div', { className: 'wg-switch-hint', id: hintId }, hint)),
        h('button', {
          type: 'button', role: 'switch', 'aria-checked': checked, 'aria-label': label, 'aria-describedby': hintId,
          disabled, className: `wg-switch${checked ? ' wg-switch-on' : ''}`, onClick: onToggle,
        }, h('span', { className: 'wg-switch-thumb', 'aria-hidden': true })))
    }

    function EmptyState({ t, onExample }) {
      return h('div', { className: 'wg-empty' },
        h('div', { className: 'wg-empty-glyph', 'aria-hidden': true }, h(GroupIcon, { size: 30 })),
        h('div', { className: 'wg-empty-title' }, t('empty.title')),
        h('div', { className: 'wg-empty-body' }, t('empty.body')),
        h('div', { className: 'wg-empty-hint' }, t('empty.exampleHint')),
        h('div', { className: 'wg-examples' },
          ['empty.example1', 'empty.example2', 'empty.example3'].map(key => h('button', {
            key, type: 'button', className: 'wg-example', onClick: () => onExample(t(key)),
          }, t(key)))))
    }

    const CSS = `
      .wg-root { --wg-gemini:#7a5cff; display:flex; flex-direction:column; width:100%; height:100%; min-width:0; min-height:0; overflow:hidden; color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-base); font-size:14px; line-height:1.6; }
      .wg-root *, .wg-root *::before, .wg-root *::after { box-sizing:border-box; }
      .wg-header { flex:none; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px 20px; padding:28px 22px 14px; border-bottom:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-base); }
      [data-platform='darwin'] .wg-header { padding-top:calc(28px + var(--dsh-frame-top-clearance, 0px)); }
      .wg-titlebar { display:flex; align-items:center; gap:12px; min-width:0; }
      .wg-title-mark { display:grid; place-items:center; width:38px; height:38px; flex:none; color:var(--dsw-alias-brand-primary); border:1px solid var(--dsw-alias-border-l1); border-radius:12px; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-1)); }
      .wg-title-copy { min-width:0; }
      .wg-title { margin:0; font-size:17px; font-weight:600; line-height:1.35; letter-spacing:.01em; }
      .wg-subtitle { margin-top:2px; color:var(--dsw-alias-label-secondary); font-size:12px; }
      .wg-header-right { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:8px; min-width:0; }
      .wg-rail-toggle, .wg-sessions-toggle { display:none; align-items:center; height:32px; padding:0 10px; border:1px solid var(--dsw-alias-border-l1); border-radius:9px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); font:inherit; font-size:12px; cursor:pointer; }
      .wg-rail-toggle:hover, .wg-sessions-toggle:hover { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, var(--dsw-alias-border-l1)); color:var(--dsw-alias-brand-primary); }
      .wg-members { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
      .wg-member { display:flex; align-items:center; gap:8px; min-height:38px; padding:5px 11px 5px 7px; border:1px solid var(--dsw-alias-border-l1); border-radius:12px; background:var(--dsw-alias-bg-layer-1); }
      .wg-member-text { min-width:0; }
      .wg-member-name { display:flex; align-items:center; gap:6px; font-size:13px; font-weight:600; line-height:1.3; }
      .wg-member-status { display:flex; flex-wrap:wrap; align-items:center; gap:5px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.35; }
      .wg-member-extra { color:var(--dsw-alias-label-secondary); }
      .wg-role-badge { display:inline-flex; align-items:center; padding:0 6px; min-height:18px; border-radius:999px; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); font-size:10px; font-weight:600; line-height:18px; white-space:nowrap; }
      .wg-dot { width:7px; height:7px; border-radius:50%; flex:none; background:var(--dsw-alias-state-idle-primary); }
      .wg-dot-brand { background:var(--dsw-alias-brand-primary); }
      .wg-dot-success { background:var(--dsw-alias-state-success-primary); }
      .wg-dot-warn { background:var(--dsw-alias-state-warn-primary); }
      .wg-dot-error { background:var(--dsw-alias-state-error-primary); }
      .wg-avatar { display:inline-grid; place-items:center; flex:none; width:28px; height:28px; border-radius:9px; border:1px solid var(--dsw-alias-border-l1); font-size:11px; font-weight:700; line-height:1; }
      .wg-avatar-deepseek { color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-layer-1)); }
      .wg-avatar-codex { color:var(--dsw-alias-state-warn-primary); background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 11%, var(--dsw-alias-bg-layer-1)); }
      .wg-avatar-gemini { color:color-mix(in srgb, var(--wg-gemini) 70%, var(--dsw-alias-label-primary)); background:color-mix(in srgb, var(--wg-gemini) 12%, var(--dsw-alias-bg-layer-1)); }
      .wg-avatar-user { color:var(--dsw-alias-label-secondary); background:var(--dsw-alias-bg-layer-2); }
      .wg-avatar-banner { width:34px; height:34px; border-radius:10px; font-size:13px; }
      .wg-banner { flex:none; margin:10px 22px 0; padding:8px 12px; display:flex; align-items:flex-start; gap:8px; border:1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 35%, var(--dsw-alias-border-l1)); border-radius:10px; background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, var(--dsw-alias-bg-layer-1)); color:var(--dsw-alias-label-primary); font-size:12px; }
      .wg-banner-error { border-color:color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, var(--dsw-alias-bg-layer-1)); }
      .wg-banner-dot { width:7px; height:7px; margin-top:5px; border-radius:50%; flex:none; background:var(--dsw-alias-state-warn-primary); }
      .wg-banner-error .wg-banner-dot { background:var(--dsw-alias-state-error-primary); }
      .wg-connect-note { flex:none; padding:5px 22px; color:var(--dsw-alias-label-secondary); font-size:11px; }
      .wg-sessions { flex:none; display:flex; flex-direction:column; width:232px; min-height:0; border-right:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); }
      .wg-sessions-inner { display:flex; flex:1; flex-direction:column; gap:7px; min-height:0; overflow-y:auto; padding:14px 10px 16px; scrollbar-width:thin; scrollbar-color:var(--dsw-alias-border-l2) transparent; }
      .wg-sessions-head { display:flex; align-items:center; gap:6px; padding:0 2px; }
      .wg-session-title { margin:0; color:var(--dsw-alias-label-secondary); font-size:11px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; }
      .wg-session-count { display:inline-flex; align-items:center; justify-content:center; min-width:18px; height:17px; padding:0 5px; border-radius:999px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary); font-size:10px; line-height:17px; }
      .wg-session-new { display:flex; align-items:center; justify-content:center; gap:5px; width:100%; height:30px; padding:0 8px; border:1px dashed color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, var(--dsw-alias-border-l2)); border-radius:9px; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-base)); color:var(--dsw-alias-brand-primary); font:inherit; font-size:11.5px; font-weight:600; cursor:pointer; }
      .wg-session-new:hover:not(:disabled) { background:color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-base)); border-color:var(--dsw-alias-brand-primary); }
      .wg-session-new:disabled { opacity:.5; cursor:default; }
      .wg-session-new-plus { font-size:14px; font-weight:500; line-height:1; }
      .wg-session-error { padding:6px 8px; border:1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, var(--dsw-alias-border-l1)); border-radius:8px; background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, var(--dsw-alias-bg-layer-1)); color:var(--dsw-alias-state-error-primary); font-size:10.5px; line-height:1.45; overflow-wrap:anywhere; }
      .wg-session-busy-hint { padding:1px 3px; color:var(--dsw-alias-state-warn-primary); font-size:10px; line-height:1.45; }
      .wg-session-list { list-style:none; display:flex; flex-direction:column; gap:5px; margin:0; padding:0; }
      .wg-session-item { position:relative; display:flex; align-items:center; gap:2px; min-width:0; border:1px solid transparent; border-radius:10px; background:transparent; transition:background 120ms ease, border-color 120ms ease; }
      .wg-session-item:hover { background:var(--dsw-alias-bg-layer-2); }
      .wg-session-item.wg-session-active { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 36%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-base)); box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary); }
      .wg-session-item.wg-session-active:hover { background:color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-base)); }
      .wg-session-main { flex:1; min-width:0; display:flex; flex-direction:column; align-items:flex-start; gap:2px; padding:7px 4px 7px 9px; border:0; border-radius:9px; background:transparent; color:var(--dsw-alias-label-primary); font:inherit; text-align:left; cursor:pointer; }
      .wg-session-main:disabled { cursor:default; opacity:.62; }
      .wg-session-name { max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:12px; line-height:1.4; }
      .wg-session-active .wg-session-name { font-weight:600; }
      .wg-session-sub { display:flex; flex-wrap:wrap; align-items:center; gap:4px 5px; min-width:0; color:var(--dsw-alias-label-secondary); font-size:10px; line-height:1.35; }
      .wg-session-meta { white-space:nowrap; }
      .wg-session-badge { display:inline-flex; align-items:center; gap:3px; min-height:16px; padding:0 5px; border-radius:999px; font-size:9.5px; font-weight:600; line-height:16px; white-space:nowrap; }
      .wg-session-badge-running { color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); }
      .wg-session-badge-waiting { color:var(--dsw-alias-state-warn-primary); background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); }
      .wg-session-badge-queued { color:var(--dsw-alias-label-secondary); background:color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); }
      .wg-session-badge-dot { width:5px; height:5px; border-radius:50%; background:currentColor; flex:none; }
      .wg-session-badge-running .wg-session-badge-dot { animation:wg-pulse 1.1s ease-in-out infinite; }
      .wg-session-actions { flex:none; display:flex; align-items:center; gap:0; padding-right:3px; opacity:.55; transition:opacity 120ms ease; }
      .wg-session-item:hover .wg-session-actions, .wg-session-item:focus-within .wg-session-actions, .wg-session-item.wg-session-active .wg-session-actions { opacity:1; }
      .wg-session-icon { display:grid; place-items:center; width:22px; height:22px; padding:0; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; }
      .wg-session-icon:hover:not(:disabled) { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-2); }
      .wg-session-icon-danger:hover:not(:disabled) { color:var(--dsw-alias-state-error-primary); background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }
      .wg-session-icon:disabled { opacity:.35; cursor:default; }
      .wg-session-editing { padding:6px; align-items:stretch; }
      .wg-session-rename-form { flex:1; min-width:0; display:flex; flex-direction:column; gap:5px; }
      .wg-session-rename-input { width:100%; height:28px; padding:0 7px; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 50%, var(--dsw-alias-border-l2)); border-radius:7px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font:inherit; font-size:11.5px; }
      .wg-session-rename-input::placeholder { color:var(--dsw-alias-label-secondary); opacity:.85; }
      .wg-session-rename-input:disabled { opacity:.6; cursor:default; }
      .wg-session-rename-actions, .wg-session-confirm-actions { display:flex; align-items:center; justify-content:flex-end; gap:5px; }
      .wg-session-save, .wg-session-cancel, .wg-session-danger { min-height:24px; padding:0 8px; border-radius:7px; font:inherit; font-size:10.5px; cursor:pointer; }
      .wg-session-save { border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, var(--dsw-alias-border-l2)); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-base)); color:var(--dsw-alias-brand-primary); font-weight:600; }
      .wg-session-save:hover:not(:disabled) { background:color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, var(--dsw-alias-bg-base)); }
      .wg-session-cancel { border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); }
      .wg-session-danger { border:1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, var(--dsw-alias-border-l2)); background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-base)); color:var(--dsw-alias-state-error-primary); font-weight:600; }
      .wg-session-danger:hover:not(:disabled) { background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, var(--dsw-alias-bg-base)); }
      .wg-session-save:disabled, .wg-session-cancel:disabled, .wg-session-danger:disabled { opacity:.5; cursor:default; }
      .wg-session-confirm { flex:1; min-width:0; display:flex; flex-direction:column; gap:6px; }
      .wg-session-confirm-text { color:var(--dsw-alias-label-primary); font-size:10.5px; line-height:1.45; overflow-wrap:anywhere; }
      .wg-session-empty { padding:8px 4px; color:var(--dsw-alias-label-secondary); font-size:10.5px; line-height:1.45; }
      .wg-sessions-backdrop { display:none; }
      .wg-layout { position:relative; display:flex; flex:1; min-height:0; min-width:0; }
      .wg-chat { position:relative; display:flex; flex:1; flex-direction:column; min-width:0; min-height:0; }
      .wg-jump { position:absolute; left:50%; bottom:88px; z-index:3; transform:translateX(-50%); height:28px; padding:0 12px; border:1px solid var(--dsw-alias-border-l2); border-radius:999px; background:var(--dsw-alias-bg-overlay); color:var(--dsw-alias-label-primary); font:inherit; font-size:11px; cursor:pointer; box-shadow:0 4px 14px color-mix(in srgb, var(--dsw-alias-label-primary) 14%, transparent); }
      .wg-jump:hover { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, var(--dsw-alias-border-l2)); color:var(--dsw-alias-brand-primary); }
      .wg-scroller { flex:1; min-height:0; overflow-y:auto; padding:16px 22px 10px; scrollbar-width:thin; scrollbar-color:var(--dsw-alias-border-l2) transparent; }
      .wg-messages { display:flex; flex-direction:column; gap:14px; width:100%; max-width:960px; margin:0 auto; }
      .wg-message { display:flex; align-items:flex-start; gap:9px; max-width:100%; }
      .wg-message-user { justify-content:flex-end; }
      .wg-message-main { min-width:0; max-width:min(84%, 760px); display:flex; flex-direction:column; align-items:flex-start; }
      .wg-message-user .wg-message-main { align-items:flex-end; }
      .wg-message-head { display:flex; flex-wrap:wrap; align-items:baseline; gap:7px; margin-bottom:4px; color:var(--dsw-alias-label-secondary); font-size:11px; }
      .wg-message-author { color:var(--dsw-alias-label-primary); font-size:12px; font-weight:600; }
      .wg-tag { display:inline-flex; align-items:center; min-height:17px; padding:0 5px; border:1px solid var(--dsw-alias-border-l1); border-radius:999px; color:var(--dsw-alias-label-secondary); background:var(--dsw-alias-bg-layer-1); font-size:10px; line-height:17px; white-space:nowrap; }
      .wg-message-meta, .wg-message-time { color:var(--dsw-alias-label-secondary); font-size:11px; white-space:nowrap; }
      .wg-bubble { max-width:100%; padding:9px 12px; border:1px solid var(--dsw-alias-border-l1); border-radius:4px 12px 12px 12px; background:var(--dsw-alias-bg-layer-1); overflow-wrap:anywhere; }
      .wg-bubble-user { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 25%, var(--dsw-alias-border-l1)); border-radius:12px 4px 12px 12px; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)); }
      .wg-bubble-codex { border-left:2px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 55%, var(--dsw-alias-border-l1)); }
      .wg-bubble-gemini { border-left:2px solid color-mix(in srgb, var(--wg-gemini) 58%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--wg-gemini) 5%, var(--dsw-alias-bg-layer-1)); }
      .wg-recall-trigger { appearance:none; border:0; background:transparent; padding:0 2px; color:var(--dsw-alias-label-secondary); font:inherit; font-size:10.5px; line-height:1.4; cursor:pointer; opacity:.72; }
      .wg-recall-trigger:hover { color:var(--dsw-alias-state-error-primary); opacity:1; }
      .wg-recall-confirm { margin-top:6px; width:min(100%, 420px); display:flex; flex-direction:column; gap:7px; padding:8px 10px; border:1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 38%, var(--dsw-alias-border-l1)); border-radius:9px; background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, var(--dsw-alias-bg-layer-1)); text-align:left; }
      .wg-recall-confirm-text { color:var(--dsw-alias-label-primary); font-size:11px; line-height:1.55; }
      .wg-recall-confirm-actions { display:flex; justify-content:flex-end; gap:6px; }
      .wg-recall-yes, .wg-recall-cancel { min-height:25px; padding:0 9px; border-radius:7px; font:inherit; font-size:11px; cursor:pointer; }
      .wg-recall-yes { border:1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, var(--dsw-alias-border-l2)); background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 9%, var(--dsw-alias-bg-base)); color:var(--dsw-alias-state-error-primary); font-weight:600; }
      .wg-recall-yes:hover:not(:disabled) { background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 15%, var(--dsw-alias-bg-base)); }
      .wg-recall-cancel { border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); }
      .wg-recall-yes:disabled, .wg-recall-cancel:disabled { opacity:.55; cursor:default; }
      .wg-recalled-row { display:flex; justify-content:center; align-items:center; gap:6px; color:var(--dsw-alias-label-secondary); font-size:11px; }
      .wg-recalled-line { padding:3px 9px; border:1px dashed var(--dsw-alias-border-l2); border-radius:999px; background:var(--dsw-alias-bg-layer-1); }
      .wg-recalled-time { color:var(--dsw-alias-label-secondary); font-size:11px; white-space:nowrap; }
      .wg-attachments { display:flex; flex-wrap:wrap; align-items:flex-end; gap:7px; min-width:0; max-width:100%; margin-top:6px; }
      .wg-message-user .wg-attachments { justify-content:flex-end; }
      .wg-attachment-image-link { display:block; flex:0 1 auto; min-width:0; max-width:100%; border-radius:10px; overflow:hidden; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-2); line-height:0; cursor:pointer; }
      .wg-attachment-image-link:hover { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, var(--dsw-alias-border-l1)); }
      .wg-attachment-image { display:block; max-width:min(100%, 340px); max-height:240px; object-fit:contain; }
      .wg-attachment-video-wrap { flex:0 1 auto; min-width:0; max-width:100%; border-radius:10px; overflow:hidden; border:1px solid var(--dsw-alias-border-l1); background:#000; line-height:0; }
      .wg-attachment-video { display:block; max-width:min(100%, 380px); max-height:280px; background:#000; }
      .wg-attachment-file { display:inline-flex; align-items:center; gap:7px; max-width:min(100%, 340px); padding:7px 10px; border:1px solid var(--dsw-alias-border-l1); border-radius:9px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); text-decoration:none; }
      .wg-attachment-file:hover { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); }
      .wg-attachment-file-badge { flex:none; display:inline-flex; align-items:center; justify-content:center; min-width:32px; height:24px; padding:0 5px; border-radius:6px; background:color-mix(in srgb, var(--dsw-alias-label-primary) 8%, var(--dsw-alias-bg-layer-2)); color:var(--dsw-alias-label-secondary); font-size:9.5px; font-weight:700; letter-spacing:.03em; }
      .wg-attachment-file-text { min-width:0; display:flex; flex-direction:column; line-height:1.35; }
      .wg-attachment-file-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:11.5px; }
      .wg-attachment-file-meta { color:var(--dsw-alias-label-secondary); font-size:10px; }
      .wg-md { min-width:0; }
      .wg-md-p { margin:0; white-space:pre-wrap; }
      .wg-md-p + .wg-md-p { margin-top:7px; }
      .wg-md-h { margin:9px 0 4px; font-size:14px; font-weight:650; line-height:1.5; }
      .wg-md-h:first-child { margin-top:0; }
      .wg-md-list { margin:5px 0 5px; padding-left:20px; }
      .wg-md-list li { margin:2px 0; }
      .wg-md-ordered { padding-left:21px; }
      .wg-md-quote { margin:6px 0; padding:3px 9px; border-left:2px solid var(--dsw-alias-border-l2); color:var(--dsw-alias-label-secondary); }
      .wg-code { margin:7px 0; padding:9px 11px; overflow-x:auto; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; background:var(--dsw-alias-bg-base); font-family:ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; font-size:12px; line-height:1.5; white-space:pre; }
      .wg-inline-code { padding:1px 5px; border-radius:5px; background:var(--dsw-alias-bg-layer-2); font-family:ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; font-size:12px; }
      .wg-link { color:var(--dsw-alias-brand-primary); text-decoration:underline; text-underline-offset:2px; }
      .wg-process-wrap { margin-top:5px; }
      .wg-process-toggle { display:inline-flex; align-items:center; gap:3px; height:22px; padding:0 4px; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; font:inherit; font-size:11px; }
      .wg-process-toggle:hover { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-2); }
      .wg-process-toggle:focus-visible, .wg-text-button:focus-visible, .wg-switch:focus-visible, .wg-send:focus-visible, .wg-example:focus-visible, .wg-mention:focus-visible, .wg-change:focus-visible, .wg-rail-toggle:focus-visible, .wg-jump:focus-visible, .wg-import-tab:focus-visible, .wg-import-go:focus-visible, .wg-import-search:focus-visible, .wg-import-handoff input:focus-visible, .wg-import-retry:focus-visible, .wg-model-select:focus-visible, .wg-model-preset:focus-visible, .wg-recall-trigger:focus-visible, .wg-recall-yes:focus-visible, .wg-recall-cancel:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
      .wg-attach-button:focus-visible, .wg-pending-remove:focus-visible, .wg-attachment-image-link:focus-visible, .wg-attachment-video:focus-visible, .wg-attachment-file:focus-visible, .wg-key-input:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
      .wg-sessions-toggle:focus-visible, .wg-session-new:focus-visible, .wg-session-main:focus-visible, .wg-session-icon:focus-visible, .wg-session-rename-input:focus-visible, .wg-session-save:focus-visible, .wg-session-cancel:focus-visible, .wg-session-danger:focus-visible, .wg-live-toggle:focus-visible, .wg-thinking-toggle:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
      .wg-process { max-height:250px; overflow:auto; margin-top:2px; padding:8px 10px; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-secondary); font-family:ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; font-size:11px; line-height:1.55; }
      .wg-process-line { white-space:pre-wrap; overflow-wrap:anywhere; }
      .wg-thinking-wrap { margin-top:5px; max-width:100%; }
      .wg-thinking-toggle { display:inline-flex; align-items:center; gap:3px; height:22px; padding:0 4px; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; font:inherit; font-size:11px; }
      .wg-thinking-toggle:hover { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-2); }
      .wg-thinking-count { margin-left:2px; color:var(--dsw-alias-label-secondary); font-size:10px; opacity:.8; }
      .wg-thinking { margin-top:2px; padding:8px 10px; border:1px dashed var(--dsw-alias-border-l2); border-radius:8px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-secondary); }
      .wg-thinking[hidden] { display:none; }
      .wg-thinking-text { max-height:340px; overflow-y:auto; white-space:pre-wrap; overflow-wrap:anywhere; font-size:11px; line-height:1.55; scrollbar-width:thin; scrollbar-color:var(--dsw-alias-border-l2) transparent; }
      .wg-live { display:flex; flex-direction:column; gap:8px; margin-top:2px; }
      .wg-live-region-head { display:flex; align-items:center; gap:6px; padding:0 2px; color:var(--dsw-alias-label-secondary); font-size:10.5px; font-weight:600; letter-spacing:.03em; }
      .wg-live-region-dot { width:6px; height:6px; border-radius:50%; flex:none; background:var(--dsw-alias-brand-primary); animation:wg-pulse 1.1s ease-in-out infinite; }
      .wg-live-section { border:1px solid var(--dsw-alias-border-l1); border-radius:12px; background:var(--dsw-alias-bg-layer-1); overflow:hidden; }
      .wg-live-deepseek { border-left:2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, var(--dsw-alias-border-l1)); }
      .wg-live-codex { border-left:2px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 55%, var(--dsw-alias-border-l1)); }
      .wg-live-gemini { border-left:2px solid color-mix(in srgb, var(--wg-gemini) 58%, var(--dsw-alias-border-l1)); }
      .wg-live-head { display:flex; align-items:flex-start; gap:8px; padding:8px 9px; }
      .wg-live-heading { flex:1; min-width:0; display:flex; flex-direction:column; gap:2px; }
      .wg-live-name-row { display:flex; flex-wrap:wrap; align-items:center; gap:5px 7px; min-width:0; }
      .wg-live-name { font-size:12px; font-weight:600; line-height:1.35; }
      .wg-live-status { display:inline-flex; align-items:center; gap:4px; color:var(--dsw-alias-label-secondary); font-size:10.5px; line-height:1.35; }
      .wg-live-dots { display:inline-flex; gap:2px; }
      .wg-live-dots span { width:3px; height:3px; border-radius:50%; background:var(--dsw-alias-brand-primary); animation:wg-pulse 1.1s ease-in-out infinite; }
      .wg-live-dots span:nth-child(2) { animation-delay:.15s; }
      .wg-live-dots span:nth-child(3) { animation-delay:.3s; }
      .wg-live-codex .wg-live-dots span { background:var(--dsw-alias-state-warn-primary); }
      .wg-live-gemini .wg-live-dots span { background:var(--wg-gemini); }
      .wg-live-sub { display:flex; flex-wrap:wrap; align-items:baseline; gap:2px 7px; min-width:0; color:var(--dsw-alias-label-secondary); font-size:10.5px; line-height:1.4; }
      .wg-live-title-text { color:var(--dsw-alias-label-primary); overflow-wrap:anywhere; }
      .wg-live-progress { overflow-wrap:anywhere; }
      .wg-live-time { color:var(--dsw-alias-label-secondary); font-size:10px; white-space:nowrap; }
      .wg-live-toggle { flex:none; display:inline-flex; align-items:center; gap:2px; height:22px; padding:0 4px; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:10.5px; cursor:pointer; }
      .wg-live-toggle:hover { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-2); }
      .wg-live-body { display:flex; flex-direction:column; gap:7px; padding:0 9px 9px 45px; }
      .wg-live-block { min-width:0; }
      .wg-live-label { margin-bottom:3px; color:var(--dsw-alias-label-secondary); font-size:10px; font-weight:600; letter-spacing:.02em; }
      .wg-live-count { display:inline-flex; align-items:center; justify-content:center; min-width:16px; height:15px; padding:0 4px; margin-left:3px; border-radius:999px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary); font-size:9px; font-weight:600; }
      .wg-live-thinking-text { padding:7px 9px; border:1px dashed var(--dsw-alias-border-l2); border-radius:8px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.55; white-space:pre-wrap; overflow-wrap:anywhere; }
      .wg-live-tool-list { display:flex; flex-direction:column; gap:3px; }
      .wg-live-tool { display:flex; align-items:flex-start; gap:6px; padding:4px 7px; border:1px solid var(--dsw-alias-border-l1); border-radius:7px; background:var(--dsw-alias-bg-base); font-size:10.5px; line-height:1.45; }
      .wg-live-tool-index { flex:none; min-width:15px; color:var(--dsw-alias-label-secondary); font-size:9.5px; text-align:right; }
      .wg-live-tool-text { min-width:0; color:var(--dsw-alias-label-primary); font-family:ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; font-size:10.5px; white-space:pre-wrap; overflow-wrap:anywhere; }
      .wg-live-answer-text { font-size:12.5px; line-height:1.55; overflow-wrap:anywhere; }
      .wg-live-waiting { padding:5px 0 1px; color:var(--dsw-alias-label-secondary); font-size:11px; }
      .wg-system-row { display:flex; justify-content:center; }
      .wg-system-line { display:inline-flex; align-items:center; flex-wrap:wrap; justify-content:center; gap:6px; max-width:92%; padding:3px 9px; border-radius:999px; color:var(--dsw-alias-label-secondary); background:var(--dsw-alias-bg-layer-1); font-size:11px; text-align:center; }
      .wg-system-error { color:var(--dsw-alias-state-error-primary); background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, var(--dsw-alias-bg-layer-1)); }
      .wg-system-text { white-space:pre-wrap; overflow-wrap:anywhere; }
      .wg-system-author { font-weight:600; color:var(--dsw-alias-label-primary); }
      .wg-system-dot { width:5px; height:5px; border-radius:50%; background:var(--dsw-alias-border-l2); flex:none; }
      .wg-system-error .wg-system-dot { background:var(--dsw-alias-state-error-primary); }
      .wg-system-time { opacity:.75; white-space:nowrap; }
      .wg-empty { display:flex; flex-direction:column; align-items:center; padding:38px 10px 30px; text-align:center; }
      .wg-empty-glyph { display:grid; place-items:center; width:58px; height:58px; margin-bottom:12px; border-radius:18px; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-1)); border:1px solid var(--dsw-alias-border-l1); }
      .wg-empty-title { font-size:17px; font-weight:600; }
      .wg-empty-body { max-width:540px; margin-top:5px; color:var(--dsw-alias-label-secondary); font-size:13px; }
      .wg-empty-hint { margin-top:18px; color:var(--dsw-alias-label-secondary); font-size:11px; }
      .wg-examples { display:flex; flex-direction:column; align-items:stretch; gap:7px; width:min(100%, 580px); margin-top:8px; }
      .wg-example { padding:8px 11px; border:1px solid var(--dsw-alias-border-l1); border-radius:9px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); font:inherit; font-size:12px; text-align:left; cursor:pointer; }
      .wg-example:hover { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); }
      .wg-typing { display:flex; align-items:center; gap:7px; margin:2px 0 0 37px; color:var(--dsw-alias-label-secondary); font-size:12px; }
      .wg-typing-dots { display:inline-flex; gap:2px; }
      .wg-typing-dots span { width:3px; height:3px; border-radius:50%; background:var(--dsw-alias-state-warn-primary); animation:wg-pulse 1.1s ease-in-out infinite; }
      .wg-typing-dots span:nth-child(2) { animation-delay:.15s; }
      .wg-typing-dots span:nth-child(3) { animation-delay:.3s; }
      .wg-typing-gemini .wg-typing-dots span { background:var(--wg-gemini); }
      @keyframes wg-pulse { 0%, 70%, 100% { opacity:.25; } 35% { opacity:1; } }
      .wg-composer { flex:none; padding:10px 22px 14px; border-top:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-base); }
      .wg-composer-inner { width:100%; max-width:960px; margin:0 auto; }
      .wg-composer-card { border:1px solid var(--dsw-alias-border-l2); border-radius:14px; background:var(--dsw-alias-bg-layer-1); transition:border-color 120ms ease, box-shadow 120ms ease; }
      .wg-composer-card:focus-within { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, var(--dsw-alias-border-l2)); box-shadow:0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
      .wg-textarea { display:block; width:100%; min-height:46px; max-height:160px; padding:11px 13px 4px; border:0; outline:0; resize:none; background:transparent; color:var(--dsw-alias-label-primary); font:inherit; font-size:14px; line-height:1.55; field-sizing:content; }
      .wg-textarea::placeholder { color:var(--dsw-alias-label-secondary); opacity:.8; }
      .wg-textarea:disabled { opacity:.72; cursor:default; }
      .wg-attachment-rail { display:flex; flex-wrap:wrap; gap:7px; padding:9px 10px 3px; }
      .wg-pending-item { display:flex; align-items:center; gap:7px; max-width:min(100%, 320px); padding:5px; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:var(--dsw-alias-bg-base); }
      .wg-pending-preview { flex:none; display:flex; align-items:center; justify-content:center; }
      .wg-pending-image { display:block; width:44px; height:44px; object-fit:cover; border-radius:7px; background:var(--dsw-alias-bg-layer-2); }
      .wg-pending-video { display:block; width:96px; height:54px; object-fit:cover; border-radius:7px; background:#000; }
      .wg-pending-badge { display:inline-flex; align-items:center; justify-content:center; width:40px; height:40px; border-radius:8px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary); font-size:10px; font-weight:700; }
      .wg-pending-meta { min-width:0; display:flex; flex-direction:column; gap:1px; line-height:1.3; }
      .wg-pending-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:11.5px; max-width:170px; }
      .wg-pending-sub { color:var(--dsw-alias-label-secondary); font-size:10px; white-space:nowrap; }
      .wg-pending-remove { flex:none; display:grid; place-items:center; width:22px; height:22px; padding:0; border:0; border-radius:50%; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; }
      .wg-pending-remove:hover:not(:disabled) { background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); color:var(--dsw-alias-state-error-primary); }
      .wg-pending-remove:disabled { opacity:.45; cursor:default; }
      .wg-composer-tools { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:6px; padding:0 8px 7px 10px; }
      .wg-composer-left { display:flex; flex-wrap:wrap; align-items:center; gap:3px; }
      .wg-file-input { position:absolute; width:1px; height:1px; margin:-1px; padding:0; overflow:hidden; clip:rect(0 0 0 0); clip-path:inset(50%); border:0; opacity:0; pointer-events:none; }
      .wg-attach-button { display:grid; place-items:center; width:28px; height:26px; padding:0; border:0; border-radius:7px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; }
      .wg-attach-button:hover:not(:disabled) { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-2); }
      .wg-attach-button:disabled { opacity:.45; cursor:default; }
      .wg-mention { height:26px; padding:0 8px; border:0; border-radius:7px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; cursor:pointer; }
      .wg-mention:hover { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-2); }
      .wg-mention:disabled { opacity:.45; cursor:default; }
      .wg-send { display:grid; place-items:center; width:32px; height:32px; flex:none; border:0; border-radius:50%; background:var(--dsw-alias-brand-primary); color:var(--dsw-alias-bg-base); cursor:pointer; }
      .wg-send:disabled { opacity:.4; cursor:default; }
      .wg-composer-hint { margin-top:6px; color:var(--dsw-alias-label-secondary); font-size:11px; }
      .wg-drop-overlay { position:absolute; inset:8px; z-index:4; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; border:2px dashed color-mix(in srgb, var(--dsw-alias-brand-primary) 65%, var(--dsw-alias-border-l2)); border-radius:14px; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-base)); color:var(--dsw-alias-label-primary); pointer-events:none; }
      .wg-drop-mark { display:grid; place-items:center; width:44px; height:44px; border-radius:14px; color:var(--dsw-alias-brand-primary); background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l1); }
      .wg-drop-title { font-size:14px; font-weight:600; }
      .wg-drop-hint { color:var(--dsw-alias-label-secondary); font-size:11.5px; }
      .wg-rail { flex:none; width:304px; min-height:0; overflow-y:auto; padding:16px 16px 24px; border-left:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); scrollbar-width:thin; scrollbar-color:var(--dsw-alias-border-l2) transparent; }
      .wg-rail-backdrop { display:none; }
      .wg-card { padding:12px; margin-bottom:10px; border:1px solid var(--dsw-alias-border-l1); border-radius:12px; background:var(--dsw-alias-bg-base); }
      .wg-card:last-child { margin-bottom:0; }
      .wg-card-head { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px; }
      .wg-card-title { margin:0; color:var(--dsw-alias-label-secondary); font-size:11px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; }
      .wg-import-summary { color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.55; }
      .wg-import-count { margin-top:5px; color:var(--dsw-alias-label-secondary); font-size:11px; }
      .wg-import-panel { margin-top:9px; }
      .wg-import-tabs { display:flex; gap:3px; padding:3px; border:1px solid var(--dsw-alias-border-l1); border-radius:9px; background:var(--dsw-alias-bg-layer-1); }
      .wg-import-tab { flex:1; min-width:0; height:26px; padding:0 6px; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11px; cursor:pointer; white-space:nowrap; }
      .wg-import-tab:hover:not(:disabled) { color:var(--dsw-alias-label-primary); }
      .wg-import-tab:disabled { opacity:.5; cursor:default; }
      .wg-import-tab-active { background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font-weight:600; box-shadow:0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent); }
      .wg-import-hint { margin-top:8px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.5; }
      .wg-import-handoff { display:flex; align-items:flex-start; gap:7px; margin-top:9px; padding:8px 9px; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; background:var(--dsw-alias-bg-layer-1); cursor:pointer; }
      .wg-import-handoff input { flex:none; width:13px; height:13px; margin:2px 0 0; accent-color:var(--dsw-alias-brand-primary); }
      .wg-import-handoff-text { min-width:0; }
      .wg-import-handoff-label { display:block; font-size:11.5px; font-weight:500; line-height:1.45; }
      .wg-import-handoff-hint { display:block; margin-top:2px; color:var(--dsw-alias-label-secondary); font-size:10.5px; line-height:1.45; }
      .wg-import-tools { display:flex; align-items:center; gap:6px; margin-top:8px; }
      .wg-import-search { flex:1; min-width:0; height:28px; padding:0 8px; border:1px solid var(--dsw-alias-border-l2); border-radius:7px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); font:inherit; font-size:11px; }
      .wg-import-search::placeholder { color:var(--dsw-alias-label-secondary); opacity:.85; }
      .wg-import-list { margin-top:7px; max-height:252px; overflow-x:hidden; overflow-y:auto; border:1px solid var(--dsw-alias-border-l1); border-radius:9px; scrollbar-width:thin; scrollbar-color:var(--dsw-alias-border-l2) transparent; }
      .wg-import-item { display:flex; align-items:flex-start; gap:8px; padding:8px; border-top:1px solid var(--dsw-alias-border-l1); }
      .wg-import-item:first-child { border-top:0; }
      .wg-import-item-main { min-width:0; flex:1; }
      .wg-import-item-title { overflow:hidden; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; font-size:12px; line-height:1.45; overflow-wrap:anywhere; }
      .wg-import-item-meta { margin-top:2px; color:var(--dsw-alias-label-secondary); font-size:10.5px; line-height:1.4; overflow-wrap:anywhere; }
      .wg-import-go { flex:none; height:24px; padding:0 8px; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, var(--dsw-alias-border-l2)); border-radius:7px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-brand-primary); font:inherit; font-size:11px; cursor:pointer; white-space:nowrap; }
      .wg-import-go:hover:not(:disabled) { background:color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-base)); }
      .wg-import-go:disabled { opacity:.5; cursor:default; }
      .wg-import-state { padding:11px 9px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.5; overflow-wrap:anywhere; }
      .wg-import-state-error { color:var(--dsw-alias-state-error-primary); }
      .wg-import-retry { margin-top:6px; height:24px; padding:0 8px; border:1px solid var(--dsw-alias-border-l2); border-radius:7px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font:inherit; font-size:11px; cursor:pointer; }
      .wg-import-more { margin-top:5px; color:var(--dsw-alias-label-secondary); font-size:10.5px; line-height:1.45; }
      .wg-import-warning { margin-top:6px; color:var(--dsw-alias-state-warn-primary); font-size:10.5px; line-height:1.45; overflow-wrap:anywhere; }
      .wg-import-note { margin-top:8px; padding:7px 9px; border:1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, var(--dsw-alias-border-l1)); border-radius:8px; background:color-mix(in srgb, var(--dsw-alias-state-success-primary) 7%, var(--dsw-alias-bg-layer-1)); color:var(--dsw-alias-label-primary); font-size:11px; line-height:1.5; overflow-wrap:anywhere; }
      .wg-import-error { border-color:color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, var(--dsw-alias-bg-layer-1)); color:var(--dsw-alias-state-error-primary); }
      .wg-import-privacy { margin-top:7px; color:var(--dsw-alias-label-secondary); font-size:10px; line-height:1.45; opacity:.9; }
      .wg-model-summary { display:flex; flex-direction:column; gap:5px; }
      .wg-model-summary-row { display:flex; align-items:baseline; justify-content:space-between; gap:8px; font-size:11.5px; line-height:1.45; }
      .wg-model-summary-role { flex:none; color:var(--dsw-alias-label-secondary); }
      .wg-model-summary-value { min-width:0; text-align:right; overflow-wrap:anywhere; }
      .wg-model-persistent { color:var(--dsw-alias-brand-primary); font-weight:600; }
      .wg-model-panel { margin-top:9px; display:flex; flex-direction:column; gap:9px; }
      .wg-model-group { padding:9px; border:1px solid var(--dsw-alias-border-l1); border-radius:9px; background:var(--dsw-alias-bg-layer-1); }
      .wg-model-owner-row { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:2px; }
      .wg-model-owner { font-size:12px; font-weight:600; }
      .wg-model-badge { flex:none; padding:0 6px; min-height:17px; border-radius:999px; background:color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color:var(--dsw-alias-label-secondary); font-size:10px; line-height:17px; white-space:nowrap; }
      .wg-model-field { display:flex; flex-direction:column; gap:3px; margin-top:6px; }
      .wg-model-field-label { color:var(--dsw-alias-label-secondary); font-size:10.5px; line-height:1.35; }
      .wg-model-select { width:100%; height:29px; padding:0 7px; border:1px solid var(--dsw-alias-border-l2); border-radius:7px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); font:inherit; font-size:11.5px; }
      .wg-model-select:disabled { opacity:.55; cursor:default; }
      .wg-model-actions { display:flex; flex-wrap:wrap; gap:6px; margin-top:7px; }
      .wg-model-preset { display:inline-flex; align-items:center; justify-content:center; min-height:26px; padding:0 9px; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l2)); border-radius:8px; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, var(--dsw-alias-bg-base)); color:var(--dsw-alias-brand-primary); font:inherit; font-size:11px; font-weight:600; cursor:pointer; }
      .wg-model-preset:hover:not(:disabled) { background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-base)); }
      .wg-model-preset-active { border-color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, var(--dsw-alias-bg-base)); }
      .wg-model-preset:disabled { opacity:.5; cursor:default; }
      .wg-model-preset-active:disabled { opacity:1; }
      .wg-model-hint { margin-top:6px; color:var(--dsw-alias-label-secondary); font-size:10.5px; line-height:1.45; }
      .wg-model-persistent-hint { color:var(--dsw-alias-brand-primary); }
      .wg-gemini-key { margin-top:8px; padding-top:8px; border-top:1px dashed var(--dsw-alias-border-l1); }
      .wg-gemini-key-head { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px 8px; }
      .wg-key-status { display:inline-flex; align-items:center; min-height:18px; padding:0 6px; border-radius:999px; background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); color:var(--dsw-alias-state-warn-primary); font-size:10px; font-weight:600; line-height:18px; white-space:nowrap; }
      .wg-key-status-on { background:color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); color:var(--dsw-alias-state-success-primary); }
      .wg-key-form { display:flex; flex-direction:column; gap:6px; margin-top:6px; }
      .wg-key-input { width:100%; height:30px; padding:0 8px; border:1px solid var(--dsw-alias-border-l2); border-radius:7px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); font:inherit; font-size:11.5px; }
      .wg-key-input::placeholder { color:var(--dsw-alias-label-secondary); opacity:.85; }
      .wg-key-input:disabled { opacity:.55; cursor:default; }
      .wg-key-actions { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }
      .wg-key-actions .wg-change { min-height:26px; }
      .wg-key-error { margin-top:6px; }
      .wg-model-loading { padding:7px 0; color:var(--dsw-alias-label-secondary); font-size:11px; }
      .wg-model-error { padding:7px 9px; border:1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, var(--dsw-alias-border-l1)); border-radius:8px; background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, var(--dsw-alias-bg-layer-1)); color:var(--dsw-alias-state-error-primary); font-size:11px; line-height:1.5; overflow-wrap:anywhere; }
      .wg-model-warning { color:var(--dsw-alias-state-warn-primary); font-size:10.5px; line-height:1.45; overflow-wrap:anywhere; }
      .wg-model-footer { display:flex; justify-content:flex-end; }
      .wg-task-count { color:var(--dsw-alias-label-secondary); font-size:11px; }
      .wg-task { padding:9px 0; border-top:1px solid var(--dsw-alias-border-l1); }
      .wg-task:first-of-type { border-top:0; padding-top:1px; }
      .wg-task-top { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:2px; color:var(--dsw-alias-label-secondary); font-size:11px; }
      .wg-task-status { display:inline-flex; align-items:center; }
      .wg-task-running { color:var(--dsw-alias-brand-primary); }
      .wg-task-waiting_quota { color:var(--dsw-alias-state-warn-primary); }
      .wg-task-done { color:var(--dsw-alias-state-success-primary); }
      .wg-task-failed, .wg-task-cancelled { color:var(--dsw-alias-state-error-primary); }
      .wg-task-title { overflow:hidden; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; font-size:12px; line-height:1.5; overflow-wrap:anywhere; }
      .wg-task-id .wg-tag { margin-right:4px; }
      .wg-task-sub { margin-top:2px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.45; overflow-wrap:anywhere; }
      .wg-task-sub-error { color:var(--dsw-alias-state-error-primary); }
      .wg-task-actions { display:flex; gap:8px; margin-top:4px; }
      .wg-task-review { margin-top:4px; color:var(--dsw-alias-state-success-primary); font-size:11px; line-height:1.45; }
      .wg-task-review-pending { color:var(--dsw-alias-state-warn-primary); }
      .wg-text-button { height:22px; padding:0 4px; border:0; border-radius:5px; background:transparent; color:var(--dsw-alias-brand-primary); font:inherit; font-size:11px; cursor:pointer; }
      .wg-text-button:hover { background:var(--dsw-alias-bg-layer-2); }
      .wg-text-button:disabled { opacity:.45; cursor:default; }
      .wg-workspace-path { color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.55; overflow-wrap:anywhere; }
      .wg-change { height:24px; padding:0 8px; border:1px solid var(--dsw-alias-border-l1); border-radius:7px; background:transparent; color:var(--dsw-alias-label-primary); font:inherit; font-size:11px; cursor:pointer; }
      .wg-change:hover:not(:disabled) { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, var(--dsw-alias-border-l1)); color:var(--dsw-alias-brand-primary); }
      .wg-change:disabled { opacity:.45; cursor:default; }
      .wg-switch-row { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:8px 0; border-top:1px solid var(--dsw-alias-border-l1); }
      .wg-switch-row:first-of-type { border-top:0; padding-top:0; }
      .wg-switch-label { font-size:12px; font-weight:500; }
      .wg-switch-hint { margin-top:2px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.45; }
      .wg-switch { position:relative; flex:none; width:34px; height:20px; padding:0; border:1px solid var(--dsw-alias-border-l2); border-radius:999px; background:var(--dsw-alias-bg-layer-2); cursor:pointer; transition:background 120ms ease, border-color 120ms ease; }
      .wg-switch-thumb { position:absolute; top:2px; left:2px; width:14px; height:14px; border-radius:50%; background:var(--dsw-alias-label-secondary); transition:transform 120ms ease, background 120ms ease; }
      .wg-switch-on { border-color:var(--dsw-alias-brand-primary); background:var(--dsw-alias-brand-primary); }
      .wg-switch-on .wg-switch-thumb { transform:translateX(14px); background:var(--dsw-alias-bg-base); }
      .wg-switch:disabled { opacity:.5; cursor:default; }
      .wg-select-row { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:8px 0; border-top:1px solid var(--dsw-alias-border-l1); }
      .wg-select { flex:none; width:148px; height:28px; padding:0 6px; border:1px solid var(--dsw-alias-border-l2); border-radius:7px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); font:inherit; font-size:11px; }
      .wg-select:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
      .wg-select:disabled { opacity:.5; cursor:default; }
      .wg-help-body { color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.6; }
      .wg-help-tip { margin-top:6px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.55; }
      .wg-empty-card { color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.55; }
      .wg-loading { display:flex; flex:1; flex-direction:column; align-items:center; justify-content:center; gap:12px; color:var(--dsw-alias-label-secondary); font-size:13px; }
      .wg-loading-mark { display:grid; place-items:center; width:54px; height:54px; border-radius:17px; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-1)); border:1px solid var(--dsw-alias-border-l1); animation:wg-breathe 1.8s ease-in-out infinite; }
      @keyframes wg-breathe { 0%,100% { opacity:.6; } 50% { opacity:1; } }
      .wg-load-error { max-width:460px; text-align:center; }
      .wg-load-error button { margin-top:10px; height:30px; padding:0 12px; border:1px solid var(--dsw-alias-border-l2); border-radius:8px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); font:inherit; font-size:12px; cursor:pointer; }
      @media (max-width: 1040px) { .wg-rail { width:270px; } .wg-sessions { width:204px; } }
      @media (max-width: 820px) {
        .wg-header { padding:28px 16px 12px; }
        .wg-rail-toggle, .wg-sessions-toggle { display:inline-flex; }
        .wg-sessions { display:none; position:absolute; top:0; left:0; bottom:0; z-index:6; width:min(280px, 82vw); border-right:1px solid var(--dsw-alias-border-l1); box-shadow:10px 0 28px color-mix(in srgb, var(--dsw-alias-label-primary) 14%, transparent); }
        .wg-sessions.wg-sessions-open { display:flex; }
        .wg-sessions-backdrop { display:block; position:absolute; inset:0; z-index:5; padding:0; border:0; background:color-mix(in srgb, var(--dsw-alias-bg-base) 62%, transparent); cursor:default; }
        .wg-rail { display:none; position:absolute; top:0; right:0; bottom:0; z-index:6; width:min(320px, 88vw); padding:16px 14px 24px; border-left:1px solid var(--dsw-alias-border-l1); box-shadow:-10px 0 28px color-mix(in srgb, var(--dsw-alias-label-primary) 14%, transparent); }
        .wg-rail.wg-rail-open { display:block; }
        .wg-rail-backdrop { display:block; position:absolute; inset:0; z-index:5; padding:0; border:0; background:color-mix(in srgb, var(--dsw-alias-bg-base) 62%, transparent); cursor:default; }
        .wg-scroller { padding:14px 16px 8px; }
        .wg-composer { padding:9px 16px 12px; }
        .wg-banner { margin-left:16px; margin-right:16px; }
        .wg-connect-note { padding-left:16px; padding-right:16px; }
      }
      @media (max-width: 520px) { .wg-member { padding-right:8px; } .wg-member-extra { display:none; } .wg-message-main { max-width:calc(100% - 36px); } .wg-pending-name { max-width:120px; } .wg-live-body { padding-left:9px; } .wg-title { font-size:15px; } }
      .wg-live-stop { flex:none; height:22px; padding:0 8px; border:1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 38%, var(--dsw-alias-border-l2)); border-radius:6px; background:transparent; color:var(--dsw-alias-state-error-primary); font:inherit; font-size:10.5px; cursor:pointer; }
      .wg-live-stop:hover { background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }
      .wg-local-status-box { margin-top:7px; padding:6px 8px; border:1px solid var(--dsw-alias-border-l1); border-radius:7px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-secondary); font-size:10.5px; line-height:1.45; }
      .wg-local-quota { margin-top:2px; color:var(--dsw-alias-label-primary); font-weight:500; }
      .wg-key-toggle { margin-top:7px; padding:0; border:0; background:transparent; color:var(--dsw-alias-brand-primary); font:inherit; font-size:10.5px; cursor:pointer; text-align:left; }
      .wg-key-toggle:hover { text-decoration:underline; }
      .wg-import-target-row { margin-top:7px; display:flex; flex-direction:column; gap:3px; }
      @media (prefers-reduced-motion: reduce) { .wg-root * { animation-duration:.01ms !important; transition-duration:.01ms !important; } }
    `

    function useWorkgroup(bridge) {
      const [state, setState] = useState(null)
      const [loading, setLoading] = useState(true)
      const [connectionError, setConnectionError] = useState(null)
      const [attempt, setAttempt] = useState(0)
      useEffect(() => {
        let cancelled = false
        let timer = null
        const controller = new AbortController()
        const load = async () => {
          let result
          try { result = await bridge.rpc('state', {}, controller.signal) } catch (error) {
            result = { ok: false, error: { message: String(error) } }
          }
          if (cancelled) return
          if (result && result.ok === true) {
            setState(result.value)
            setConnectionError(null)
            setLoading(false)
          } else {
            const message = result && result.error ? result.error.message : 'unknown error'
            setConnectionError(message)
            setLoading(false)
          }
          if (!cancelled) timer = window.setTimeout(load, 1200)
        }
        setLoading(true)
        setConnectionError(null)
        void load()
        return () => {
          cancelled = true
          controller.abort()
          if (timer !== null) window.clearTimeout(timer)
        }
      }, [bridge, attempt])
      const reload = () => {
        setLoading(true)
        setConnectionError(null)
        setAttempt(value => value + 1)
      }
      return { state, setState, loading, connectionError, reload }
    }

    function LoadingScreen({ t, error, onRetry }) {
      return h('div', { className: 'wg-loading' },
        h('div', { className: 'wg-loading-mark', 'aria-hidden': true }, h(GroupIcon, { size: 28 })),
        error === null || error === undefined
          ? h('div', null, t('page.loading'))
          : h('div', { className: 'wg-load-error' },
            h('div', { role: 'alert' }, t('status.workgroupErrorDetail', { error })),
            h('button', { type: 'button', onClick: onRetry }, t('page.retry'))))
    }

    function ModelSettingsCard({ bridge, t, state, setState }) {
      const [open, setOpen] = useState(true)
      const [options, setOptions] = useState(null)
      const [loading, setLoading] = useState(false)
      const [loadError, setLoadError] = useState(null)
      const [switching, setSwitching] = useState(null)
      const [actionError, setActionError] = useState(null)
      const [keyInput, setKeyInput] = useState('')
      const [keyBusy, setKeyBusy] = useState(null)
      const [keyError, setKeyError] = useState(null)
      const [showKeyInLocal, setShowKeyInLocal] = useState(false)

      const loadOptions = async (refresh = false) => {
        setLoading(true)
        setLoadError(null)
        setActionError(null)
        let result
        try {
          result = await bridge.rpc('modelOptions', refresh ? { refresh: true } : {})
        } catch (rpcError) {
          result = { ok: false, error: { message: rpcError instanceof Error ? rpcError.message : String(rpcError) } }
        }
        if (result && result.ok === true) setOptions(result.value)
        else setLoadError(result && result.error ? result.error.message : 'unknown error')
        setLoading(false)
      }

      useEffect(() => {
        void loadOptions(false)
      }, [bridge])

      const member = state ? state.members : null
      const modelsState = state && state.models ? state.models : {}
      const leadCurrent = {
        provider: modelsState.lead && typeof modelsState.lead.provider === 'string' ? modelsState.lead.provider : '',
        model: modelsState.lead && typeof modelsState.lead.model === 'string' ? modelsState.lead.model : '',
        reasoningEffort: modelsState.lead && typeof modelsState.lead.reasoningEffort === 'string' ? modelsState.lead.reasoningEffort : '',
      }
      const codexCurrent = {
        model: modelsState.codex && typeof modelsState.codex.model === 'string' ? modelsState.codex.model : '',
        reasoningEffort: modelsState.codex && typeof modelsState.codex.reasoningEffort === 'string' ? modelsState.codex.reasoningEffort : '',
      }
      const leadBusy = Boolean(member && member.deepseek && (member.deepseek.status === 'running' || member.deepseek.status === 'starting'))
      const codexBusy = Boolean(member && member.codex && member.codex.status === 'working')
      const geminiMember = member && member.gemini && typeof member.gemini === 'object' ? member.gemini : null
      const geminiState = modelsState.gemini && typeof modelsState.gemini === 'object' ? modelsState.gemini : {}
      const geminiCurrent = {
        model: typeof geminiState.model === 'string' ? geminiState.model : '',
      }
      const geminiConfigured = Boolean(geminiMember && geminiMember.configured === true)
      const geminiBusy = Boolean(geminiMember && geminiMember.status === 'working')

      const leadModels = options && options.lead && Array.isArray(options.lead.models) ? options.lead.models : []
      const codexModels = options && options.codex && Array.isArray(options.codex.models) ? options.codex.models : []
      const geminiOptions = options && options.gemini && typeof options.gemini === 'object' ? options.gemini : null
      const geminiOptionCurrent = geminiOptions && geminiOptions.current && typeof geminiOptions.current === 'object'
        && typeof geminiOptions.current.model === 'string'
        ? geminiOptions.current.model
        : ''
      const geminiModels = geminiOptions && Array.isArray(geminiOptions.models)
        ? geminiOptions.models.filter(item => item !== null && typeof item === 'object' && typeof item.id === 'string' && item.id !== '')
        : []
      const geminiCurrentModel = geminiCurrent.model !== '' ? geminiCurrent.model : geminiOptionCurrent
      const leadModelInfo = leadModels.find(item => item.provider === leadCurrent.provider && item.id === leadCurrent.model) ?? null
      const codexModelInfo = codexModels.find(item => item.id === codexCurrent.model) ?? null
      const effortForDisplay = (current, info) => {
        const value = typeof current === 'string' ? current : ''
        if (info === null || !Array.isArray(info.efforts) || info.efforts.length === 0) return value
        if (info.efforts.some(effort => effort.id === value)) return value
        if (typeof info.defaultEffort === 'string' && info.efforts.some(effort => effort.id === info.defaultEffort)) return info.defaultEffort
        return info.efforts[0].id
      }
      const leadEffortValue = effortForDisplay(leadCurrent.reasoningEffort, leadModelInfo)
      const codexEffortValue = effortForDisplay(codexCurrent.reasoningEffort, codexModelInfo)
      const leadEfforts = leadModelInfo && Array.isArray(leadModelInfo.efforts) ? leadModelInfo.efforts : []
      const codexEfforts = codexModelInfo && Array.isArray(codexModelInfo.efforts) ? codexModelInfo.efforts : []
      const leadDisplayName = leadModelInfo !== null ? leadModelInfo.name : (leadCurrent.model || '—')
      const codexDisplayName = codexModelInfo !== null ? codexModelInfo.name : (codexCurrent.model || '—')
      const leadDisplayEffort = leadEffortValue === '' ? '' : effortText(t, leadEffortValue)
      const codexDisplayEffort = codexEffortValue === '' ? '' : effortText(t, codexEffortValue)
      const codexIsPersistent = codexEffortValue === 'persistent'

      const astraModel = codexModels.find(item => item.id === 'gpt-6.3-astra')
      const astraPersistent = Boolean(astraModel && Array.isArray(astraModel.efforts) && astraModel.efforts.some(effort => effort.id === 'persistent'))
      const astraActive = codexCurrent.model === 'gpt-6.3-astra' && codexCurrent.reasoningEffort === 'persistent'
      const leadList = [...leadModels]
      if (leadCurrent.provider !== '' && leadCurrent.model !== ''
        && !leadList.some(item => item.provider === leadCurrent.provider && item.id === leadCurrent.model)) {
        leadList.unshift({
          key: `${leadCurrent.provider}::${leadCurrent.model}`,
          provider: leadCurrent.provider,
          providerName: leadCurrent.provider,
          id: leadCurrent.model,
          name: leadCurrent.model,
          efforts: leadCurrent.reasoningEffort === '' ? [] : [{ id: leadCurrent.reasoningEffort, name: leadCurrent.reasoningEffort, description: '' }],
          defaultEffort: leadCurrent.reasoningEffort,
          synthetic: true,
        })
      }
      const codexList = [...codexModels]
      if (codexCurrent.model !== '' && !codexList.some(item => item.id === codexCurrent.model)) {
        codexList.unshift({
          id: codexCurrent.model,
          name: codexCurrent.model,
          efforts: codexCurrent.reasoningEffort === '' ? [] : [{ id: codexCurrent.reasoningEffort, description: '' }],
          defaultEffort: codexCurrent.reasoningEffort,
          synthetic: true,
        })
      }
      const leadSelectValue = leadCurrent.provider !== '' && leadCurrent.model !== ''
        ? `${leadCurrent.provider}::${leadCurrent.model}`
        : ''
      const codexSelectValue = codexCurrent.model
      const leadGroups = groupModelsByProvider(leadList)
      const geminiList = [...geminiModels]
      if (geminiCurrentModel !== '' && !geminiList.some(item => item.id === geminiCurrentModel)) {
        const isSyntheticLocal = geminiCurrentModel.startsWith('agy:')
        geminiList.unshift({
          id: geminiCurrentModel,
          name: geminiCurrentModel.replace(/^agy:/, ''),
          provider: isSyntheticLocal ? 'antigravity' : 'gemini',
          synthetic: true,
        })
      }
      const geminiModelInfo = geminiList.find(item => item.id === geminiCurrentModel) ?? null
      const geminiSelectValue = geminiModelInfo !== null
        ? geminiCurrentModel
        : (geminiList.length > 0 ? geminiList[0].id : '')
      const geminiIsLocal = geminiSelectValue.startsWith('agy:')
        || (geminiModelInfo !== null && geminiModelInfo.provider === 'antigravity')
      const geminiApiConfigured = Boolean(
        (geminiOptions && geminiOptions.apiConfigured === true)
        || (geminiMember && geminiMember.apiConfigured === true)
        || (!geminiIsLocal && geminiConfigured),
      )
      const geminiLocalInfo = geminiOptions && geminiOptions.local && typeof geminiOptions.local === 'object'
        ? geminiOptions.local
        : null
      const geminiLocalVersion = (geminiLocalInfo && geminiLocalInfo.version) || (geminiMember && geminiMember.localVersion) || ''
      const geminiLocalUsage = (geminiLocalInfo && geminiLocalInfo.usageSummary) || (geminiMember && geminiMember.localUsageSummary) || ''
      const geminiDisplayName = geminiModelInfo !== null && typeof geminiModelInfo.name === 'string' && geminiModelInfo.name !== ''
        ? geminiModelInfo.name
        : (geminiCurrentModel || '—')
      const geminiFamily = (geminiModelInfo && geminiModelInfo.family) || (geminiMember && geminiMember.family) || 'gemini'
      const geminiOwnerTag = geminiIsLocal
        ? (geminiFamily === 'claude'
          ? t('models.geminiClaudeTag')
          : (geminiFamily === 'orchestrator' ? t('models.geminiOrchestratorTag') : t('models.geminiLocalTag')))
        : t('models.geminiTag')
      const geminiKeySuffix = geminiMember !== null && !geminiConfigured
        ? (geminiIsLocal ? t('models.geminiLocalUnavailable') : t('models.geminiKeyMissing'))
        : (geminiIsLocal ? t('models.geminiLocalReady') : '')
      const localGeminiModels = geminiList.filter(item => item.provider === 'antigravity' || String(item.id).startsWith('agy:'))
      const apiGeminiModels = geminiList.filter(item => !(item.provider === 'antigravity' || String(item.id).startsWith('agy:')))

      const switchModel = async (target, payload) => {
        if (switching !== null) return
        setSwitching(target)
        setActionError(null)
        let result
        try {
          result = await bridge.rpc('setModel', { target, ...payload })
        } catch (rpcError) {
          result = { ok: false, error: { message: rpcError instanceof Error ? rpcError.message : String(rpcError) } }
        }
        if (result && result.ok === true) setState(result.value)
        else setActionError(t('models.switchError', { message: result && result.error ? result.error.message : 'unknown error' }))
        setSwitching(null)
      }

      const onLeadModel = (event) => {
        const key = event.target.value
        const item = leadList.find(entry => entry.key === key)
        if (item === undefined) return
        const nextEffort = Array.isArray(item.efforts) && item.efforts.some(effort => effort.id === leadEffortValue)
          ? leadEffortValue
          : (item.defaultEffort || item.efforts?.[0]?.id || '')
        void switchModel('lead', { provider: item.provider, model: item.id, reasoningEffort: nextEffort })
      }
      const onLeadEffort = (event) => {
        if (leadCurrent.provider === '' || leadCurrent.model === '') return
        void switchModel('lead', { provider: leadCurrent.provider, model: leadCurrent.model, reasoningEffort: event.target.value })
      }
      const onCodexModel = (event) => {
        const item = codexList.find(entry => entry.id === event.target.value)
        if (item === undefined) return
        const nextEffort = Array.isArray(item.efforts) && item.efforts.some(effort => effort.id === codexEffortValue)
          ? codexEffortValue
          : (item.defaultEffort || item.efforts?.[0]?.id || '')
        void switchModel('codex', { model: item.id, reasoningEffort: nextEffort })
      }
      const onCodexEffort = (event) => {
        if (codexCurrent.model === '') return
        void switchModel('codex', { model: codexCurrent.model, reasoningEffort: event.target.value })
      }
      const applyAstraPersistent = () => {
        if (codexBusy || switching !== null || astraActive) return
        void switchModel('codex', { model: 'gpt-6.3-astra', reasoningEffort: 'persistent' })
      }
      const onGeminiModel = (event) => {
        const modelId = event.target.value
        if (modelId === '' || modelId === geminiSelectValue) return
        // Host engine reads `model`; the UI contract also names it `modelId`.
        void switchModel('gemini', { model: modelId, modelId })
      }
      const saveGeminiKey = async (event) => {
        event.preventDefault()
        const apiKey = keyInput.trim()
        if (apiKey === '' || keyBusy !== null || geminiBusy) return
        setKeyBusy('save')
        setKeyError(null)
        let result
        try {
          result = await bridge.rpc('setGeminiKey', { apiKey })
        } catch (rpcError) {
          result = { ok: false, error: { message: errorMessage(rpcError) } }
        }
        if (result && result.ok === true) {
          if (result.value && typeof result.value === 'object' && result.value.members && result.value.models) {
            setState(result.value)
          }
          setKeyInput('')
        } else {
          setKeyError(t('models.geminiKeyError', { message: result && result.error ? result.error.message : 'unknown error' }))
        }
        setKeyBusy(null)
      }
      const clearGeminiKey = async () => {
        if (keyBusy !== null || geminiBusy) return
        setKeyBusy('clear')
        setKeyError(null)
        let result
        try {
          result = await bridge.rpc('clearGeminiKey', {})
        } catch (rpcError) {
          result = { ok: false, error: { message: errorMessage(rpcError) } }
        }
        if (result && result.ok === true) {
          if (result.value && typeof result.value === 'object' && result.value.members && result.value.models) {
            setState(result.value)
          }
          setKeyInput('')
        } else {
          setKeyError(t('models.geminiKeyClearError', { message: result && result.error ? result.error.message : 'unknown error' }))
        }
        setKeyBusy(null)
      }

      const leadDisabled = leadBusy || switching !== null || loading || loadError !== null || options === null
      const codexDisabled = codexBusy || switching !== null || loading || loadError !== null || options === null
      const geminiDisabled = geminiBusy || switching !== null || loading || loadError !== null || options === null
      const warnings = [
        ...(options && options.lead && Array.isArray(options.lead.warnings) ? options.lead.warnings : []),
        ...(options && options.codex && Array.isArray(options.codex.warnings) ? options.codex.warnings : []),
        ...(options && options.gemini && Array.isArray(options.gemini.warnings) ? options.gemini.warnings : []),
      ]

      const geminiKeyPanel = h('div', { className: 'wg-gemini-key' },
        h('div', { className: 'wg-gemini-key-head' },
          h('span', { className: 'wg-model-field-label' }, t('models.geminiKey')),
          h('span', {
            className: `wg-key-status${geminiApiConfigured ? ' wg-key-status-on' : ''}`,
            role: 'status', 'aria-live': 'polite',
          }, geminiApiConfigured ? t('models.geminiKeyConfigured') : t('models.geminiKeyUnconfigured'))),
        h('form', { className: 'wg-key-form', onSubmit: saveGeminiKey, autoComplete: 'off' },
          h('input', {
            className: 'wg-key-input',
            type: 'password',
            value: keyInput,
            placeholder: t('models.geminiKeyPlaceholder'),
            'aria-label': t('models.geminiKey'),
            'aria-describedby': 'wg-gemini-key-hint',
            autoComplete: 'new-password',
            autoCapitalize: 'none',
            spellCheck: false,
            disabled: keyBusy !== null || geminiBusy,
            onChange: (event) => setKeyInput(event.target.value),
          }),
          h('div', { className: 'wg-key-actions' },
            h('button', {
              type: 'submit',
              className: 'wg-model-preset',
              disabled: keyBusy !== null || geminiBusy || keyInput.trim() === '',
            }, keyBusy === 'save' ? t('models.geminiKeySaving') : t('models.geminiKeySave')),
            geminiApiConfigured && h('button', {
              type: 'button',
              className: 'wg-change',
              disabled: keyBusy !== null || geminiBusy,
              onClick: () => { void clearGeminiKey() },
            }, keyBusy === 'clear' ? t('models.geminiKeyClearing') : t('models.geminiKeyClear')))),
        keyError !== null && h('div', { className: 'wg-model-error wg-key-error', role: 'alert' }, keyError),
        h('div', { className: 'wg-model-hint', id: 'wg-gemini-key-hint' }, t('models.geminiKeyHint')))

      const formatGeminiOptionLabel = (item) => {
        const base = item.name || item.id
        if (item.family === 'claude' && !/claude/i.test(base)) return `${base} [Claude]`
        return base
      }

      const geminiGroup = h('div', { className: 'wg-model-group' },
        h('div', { className: 'wg-model-owner-row' },
          h('span', { className: 'wg-model-owner' }, t('models.gemini')),
          h('span', { className: 'wg-model-badge' }, geminiOwnerTag)),
        h('label', { className: 'wg-model-field' },
          h('span', { className: 'wg-model-field-label' }, t('models.model')),
          h('select', {
            className: 'wg-model-select',
            value: geminiSelectValue,
            disabled: geminiDisabled || geminiList.length === 0,
            'aria-label': `${t('models.gemini')} ${t('models.model')}`,
            onChange: onGeminiModel,
          }, geminiList.length === 0
            ? h('option', { value: '' }, t('models.geminiNoModels'))
            : [
              localGeminiModels.length > 0 && h('optgroup', { key: 'local', label: t('models.geminiGroupLocal') },
                localGeminiModels.map(item => h('option', { key: item.id, value: item.id }, formatGeminiOptionLabel(item)))),
              apiGeminiModels.length > 0 && h('optgroup', { key: 'api', label: t('models.geminiGroupApi') },
                apiGeminiModels.map(item => h('option', { key: item.id, value: item.id }, formatGeminiOptionLabel(item)))),
            ].filter(Boolean))),
        geminiIsLocal && (geminiLocalVersion !== '' || geminiLocalUsage !== '') && h('div', { className: 'wg-local-status-box' },
          geminiLocalVersion !== '' && h('div', null, t('models.geminiLocalCli', { version: geminiLocalVersion })),
          geminiLocalUsage !== '' && h('div', { className: 'wg-local-quota' }, t('models.geminiLocalQuota', { summary: geminiLocalUsage }))),
        geminiIsLocal
          ? h(React.Fragment, null,
            h('button', {
              type: 'button', className: 'wg-key-toggle',
              onClick: () => setShowKeyInLocal(v => !v),
            }, showKeyInLocal ? t('models.geminiKeyToggleHide') : t('models.geminiKeyToggleShow')),
            showKeyInLocal && geminiKeyPanel)
          : geminiKeyPanel,
        h('div', { className: 'wg-model-hint' },
          geminiBusy ? t('models.geminiBusy') : (geminiIsLocal ? t('models.geminiLocalHint') : t('models.geminiHint'))))

      return h('section', { className: 'wg-card', 'aria-labelledby': 'wg-models-title' },
        h('div', { className: 'wg-card-head' },
          h('h2', { className: 'wg-card-title', id: 'wg-models-title' }, t('models.title')),
          h('button', {
            type: 'button', className: 'wg-change',
            'aria-expanded': open, 'aria-controls': open ? 'wg-models-panel' : undefined,
            onClick: () => setOpen(value => !value),
          }, open ? t('models.collapse') : t('models.open'))),
        h('div', { className: 'wg-model-summary' },
          h('div', { className: 'wg-model-summary-row' },
            h('span', { className: 'wg-model-summary-role' }, t('models.lead')),
            h('span', { className: `wg-model-summary-value${leadEffortValue === 'persistent' ? ' wg-model-persistent' : ''}` },
              `${leadDisplayName}${leadDisplayEffort === '' ? '' : ` · ${leadDisplayEffort}`}`)),
          h('div', { className: 'wg-model-summary-row' },
            h('span', { className: 'wg-model-summary-role' }, t('models.codex')),
            h('span', { className: `wg-model-summary-value${codexIsPersistent ? ' wg-model-persistent' : ''}` },
              `${codexDisplayName}${codexDisplayEffort === '' ? '' : ` · ${codexDisplayEffort}`}`)),
          h('div', { className: 'wg-model-summary-row' },
            h('span', { className: 'wg-model-summary-role' }, t('models.gemini')),
            h('span', { className: 'wg-model-summary-value' },
              `${geminiDisplayName}${geminiKeySuffix === '' ? '' : ` · ${geminiKeySuffix}`}`))),
        open && h('div', { className: 'wg-model-panel', id: 'wg-models-panel' },
          loading && h('div', { className: 'wg-model-loading', role: 'status', 'aria-live': 'polite' }, t('models.loading')),
          !loading && loadError !== null && h('div', { className: 'wg-model-error', role: 'alert' },
            h('div', null, t('models.loadError', { message: loadError })),
            h('button', { type: 'button', className: 'wg-import-retry', onClick: () => { void loadOptions() } }, t('models.retry'))),
          !loading && loadError === null && options !== null && h(React.Fragment, null,
            h('div', { className: 'wg-model-group' },
              h('div', { className: 'wg-model-owner-row' },
                h('span', { className: 'wg-model-owner' }, t('models.lead')),
                h('span', { className: 'wg-model-badge' }, t('models.leadTag'))),
              h('label', { className: 'wg-model-field' },
                h('span', { className: 'wg-model-field-label' }, t('models.model')),
                h('select', {
                  className: 'wg-model-select', value: leadSelectValue, disabled: leadDisabled,
                  'aria-label': `${t('models.lead')} ${t('models.model')}`, onChange: onLeadModel,
                }, leadGroups.map(group => h('optgroup', { key: group.provider, label: group.providerName },
                  group.models.map(item => h('option', { key: item.key, value: item.key }, item.name)))))),
              h('label', { className: 'wg-model-field' },
                h('span', { className: 'wg-model-field-label' }, t('models.effort')),
                h('select', {
                  className: 'wg-model-select', value: leadEffortValue, disabled: leadDisabled || leadEfforts.length === 0,
                  'aria-label': `${t('models.lead')} ${t('models.effort')}`, onChange: onLeadEffort,
                }, leadEfforts.length === 0
                  ? h('option', { value: '' }, t('models.noEffort'))
                  : leadEfforts.map(effort => h('option', { key: effort.id, value: effort.id }, effortText(t, effort.id, effort.name))))),
              h('div', { className: 'wg-model-hint' },
                leadBusy ? t('models.leadBusy') : (leadEfforts.length === 0 ? t('models.noReasoningHint') : t('models.leadHint')))),
            h('div', { className: 'wg-model-group' },
              h('div', { className: 'wg-model-owner-row' },
                h('span', { className: 'wg-model-owner' }, t('models.codex')),
                h('span', { className: 'wg-model-badge' }, t('models.codexTag'))),
              h('label', { className: 'wg-model-field' },
                h('span', { className: 'wg-model-field-label' }, t('models.model')),
                h('select', {
                  className: 'wg-model-select', value: codexSelectValue, disabled: codexDisabled,
                  'aria-label': `${t('models.codex')} ${t('models.model')}`, onChange: onCodexModel,
                }, codexList.map(item => h('option', { key: item.id, value: item.id }, item.name)))),
              h('label', { className: 'wg-model-field' },
                h('span', { className: 'wg-model-field-label' }, t('models.effort')),
                h('select', {
                  className: 'wg-model-select', value: codexEffortValue, disabled: codexDisabled || codexEfforts.length === 0,
                  'aria-label': `${t('models.codex')} ${t('models.effort')}`, onChange: onCodexEffort,
                }, codexEfforts.length === 0
                  ? h('option', { value: '' }, t('models.noEffort'))
                  : codexEfforts.map(effort => h('option', { key: effort.id, value: effort.id }, effortText(t, effort.id, effort.description))))),
              astraPersistent && h('div', { className: 'wg-model-actions' },
                h('button', {
                  type: 'button',
                  className: `wg-model-preset${astraActive ? ' wg-model-preset-active' : ''}`,
                  'aria-pressed': astraActive,
                  disabled: codexDisabled || astraActive,
                  onClick: applyAstraPersistent,
                }, astraActive ? `✓ ${t('models.astraPreset')}` : t('models.astraPreset'))),
              h('div', { className: 'wg-model-hint' }, codexBusy ? t('models.codexBusy') : t('models.codexHint')),
              codexIsPersistent && h('div', { className: 'wg-model-hint wg-model-persistent-hint' }, t('models.persistentHint'))),
            geminiGroup,
            warnings.length > 0 && h('div', { className: 'wg-model-warning' }, t('models.warning', { message: warnings.join(t('models.warningJoin')) })),
            h('div', { className: 'wg-model-footer' },
              h('button', { type: 'button', className: 'wg-text-button', disabled: loading || switching !== null, onClick: () => { void loadOptions(true) } }, t('models.refresh')))),
          actionError !== null && h('div', { className: 'wg-model-error', role: 'alert' }, actionError)))
    }

    function ContextImportCard({ bridge, t, state, setState }) {
      const [open, setOpen] = useState(false)
      const [source, setSource] = useState('codex')
      const [query, setQuery] = useState('')
      const [sources, setSources] = useState({ codex: null, deepseek: null })
      const [warnings, setWarnings] = useState({ codex: null, deepseek: null })
      const [errors, setErrors] = useState({ codex: null, deepseek: null })
      const [loading, setLoading] = useState({ codex: false, deepseek: false })
      const [busyId, setBusyId] = useState(null)
      const [handoff, setHandoff] = useState(true)
      const [handoffTarget, setHandoffTarget] = useState('deepseek')
      const [note, setNote] = useState(null)
      const [error, setError] = useState(null)
      const requestSeq = useRef({ codex: 0, deepseek: 0 })
      const contexts = state && Array.isArray(state.contexts) ? state.contexts : []
      const targetLabelFor = (targetKey) => t(`import.target.${targetKey || 'deepseek'}`)
      const targetLabel = targetLabelFor(handoffTarget)

      const load = async (which) => {
        const nextSeq = (requestSeq.current[which] ?? 0) + 1
        requestSeq.current[which] = nextSeq
        setLoading(prev => ({ ...prev, [which]: true }))
        setErrors(prev => ({ ...prev, [which]: null }))
        let result
        try {
          result = await bridge.rpc('contextSources', { source: which })
        } catch (rpcError) {
          result = { ok: false, error: { message: rpcError instanceof Error ? rpcError.message : String(rpcError) } }
        }
        if (requestSeq.current[which] !== nextSeq) return
        if (result && result.ok === true) {
          const value = result.value ?? {}
          setSources(prev => ({ ...prev, [which]: Array.isArray(value.items) ? value.items : [] }))
          setWarnings(prev => ({ ...prev, [which]: typeof value.warning === 'string' && value.warning !== '' ? value.warning : null }))
        } else {
          const message = result && result.error ? result.error.message : 'unknown error'
          setErrors(prev => ({ ...prev, [which]: message }))
        }
        setLoading(prev => ({ ...prev, [which]: false }))
      }

      const toggleOpen = () => {
        const next = !open
        setOpen(next)
        if (next) {
          setError(null)
          void load('codex')
          void load('deepseek')
        }
      }

      const selectSource = (which) => {
        if (busyId !== null) return
        setSource(which)
        setQuery('')
        setError(null)
        setNote(null)
      }

      const importItem = async (item) => {
        if (busyId !== null) return
        const importSource = source
        const importHandoff = handoff
        const chosenTarget = handoffTarget || 'deepseek'
        setBusyId(item.id)
        setError(null)
        setNote(null)
        let result
        try {
          result = await bridge.rpc('importContext', {
            source: importSource,
            id: item.id,
            handoff: importHandoff,
            ...(importHandoff ? { targets: [chosenTarget] } : {}),
          })
        } catch (rpcError) {
          result = { ok: false, error: { message: rpcError instanceof Error ? rpcError.message : String(rpcError) } }
        }
        if (result && result.ok === true) {
          setState(result.value)
          const label = targetLabelFor(chosenTarget)
          setNote(t(importHandoff ? 'import.noteHandoff' : 'import.noteOnly', { title: item.title, target: label }))
        } else {
          const message = result && result.error ? result.error.message : 'unknown error'
          setError(t('import.error', { message }))
        }
        setBusyId(null)
      }

      const currentItems = Array.isArray(sources[source]) ? sources[source] : []
      const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
      const filtered = tokens.length === 0
        ? currentItems
        : currentItems.filter((item) => {
          const haystack = `${item.title ?? ''}\n${item.cwd ?? ''}\n${item.id ?? ''}`.toLowerCase()
          return tokens.every(token => haystack.includes(token))
        })
      const visible = filtered.slice(0, 40)
      const isLoading = loading[source] === true || (sources[source] === null && errors[source] === null)
      const loadError = errors[source]
      const warning = warnings[source]

      return h('section', { className: 'wg-card', 'aria-labelledby': 'wg-import-title' },
        h('div', { className: 'wg-card-head' },
          h('h2', { className: 'wg-card-title', id: 'wg-import-title' }, t('import.title')),
          h('button', {
            type: 'button', className: 'wg-change',
            'aria-expanded': open, 'aria-controls': 'wg-import-panel',
            onClick: toggleOpen,
          }, open ? t('import.collapse') : t('import.open'))),
        h('div', { className: 'wg-import-summary' }, t('import.summary')),
        contexts.length > 0 && h('div', { className: 'wg-import-count' }, t('import.count', { n: contexts.length })),
        open && h('div', { className: 'wg-import-panel', id: 'wg-import-panel' },
          h('div', { className: 'wg-import-tabs', role: 'group', 'aria-label': t('import.title') },
            ['codex', 'deepseek'].map(which => h('button', {
              key: which,
              type: 'button',
              className: `wg-import-tab${source === which ? ' wg-import-tab-active' : ''}`,
              'aria-pressed': source === which,
              disabled: busyId !== null,
              onClick: () => selectSource(which),
            }, t(which === 'codex' ? 'import.tab.codex' : 'import.tab.deepseek')))),
          h('div', { className: 'wg-import-hint' }, t(source === 'codex' ? 'import.hint.codex' : 'import.hint.deepseek')),
          h('label', { className: 'wg-import-handoff', htmlFor: 'wg-import-handoff' },
            h('input', {
              id: 'wg-import-handoff',
              type: 'checkbox',
              checked: handoff,
              disabled: busyId !== null,
              'aria-describedby': 'wg-import-handoff-hint',
              onChange: (event) => setHandoff(event.target.checked),
            }),
            h('span', { className: 'wg-import-handoff-text' },
              h('span', { className: 'wg-import-handoff-label' }, t('import.handoff', { target: targetLabel })),
              h('span', { className: 'wg-import-handoff-hint', id: 'wg-import-handoff-hint' }, t('import.handoffHint')))),
          handoff && h('label', { className: 'wg-import-target-row' },
            h('span', { className: 'wg-model-field-label' }, t('import.targetLabel')),
            h('select', {
              className: 'wg-model-select',
              value: handoffTarget,
              disabled: busyId !== null,
              'aria-label': t('import.targetLabel'),
              onChange: (event) => setHandoffTarget(event.target.value),
            },
            h('option', { value: 'deepseek' }, t('import.targetOption.lead')),
            h('option', { value: 'codex' }, t('import.targetOption.codex')),
            h('option', { value: 'gemini' }, t('import.targetOption.gemini')))),
          h('div', { className: 'wg-import-tools' },
            h('input', {
              className: 'wg-import-search',
              type: 'search',
              value: query,
              placeholder: t('import.search'),
              'aria-label': t('import.search'),
              onChange: (event) => setQuery(event.target.value),
            }),
            h('button', {
              type: 'button', className: 'wg-change',
              disabled: loading[source] === true || busyId !== null,
              onClick: () => { void load(source) },
            }, t('import.refresh'))),
          h('div', { className: 'wg-import-list' },
            isLoading
              ? h('div', { className: 'wg-import-state', role: 'status', 'aria-live': 'polite' }, t('import.loading'))
              : loadError !== null
                ? h('div', { className: 'wg-import-state wg-import-state-error', role: 'alert' },
                  h('div', null, t('import.loadError', { message: loadError })),
                  h('button', { type: 'button', className: 'wg-import-retry', onClick: () => { void load(source) } }, t('import.retry')))
                : currentItems.length === 0
                  ? h('div', { className: 'wg-import-state' }, t('import.empty'))
                  : filtered.length === 0
                    ? h('div', { className: 'wg-import-state' }, t('import.empty'))
                    : visible.map(item => h('div', {
                      key: item.id, className: 'wg-import-item',
                      title: `${item.cwd ?? ''}\n${item.id ?? ''}`.trim(),
                    },
                    h('div', { className: 'wg-import-item-main' },
                      h('div', { className: 'wg-import-item-title' }, item.title),
                      h('div', { className: 'wg-import-item-meta' },
                        item.archived === true ? `${t('import.archived')} · ` : '',
                        formatDayTime(item.updatedAt),
                        folderLabel(item.cwd) !== '' ? ` · ${folderLabel(item.cwd)}` : '')),
                    h('button', {
                      type: 'button',
                      className: 'wg-import-go',
                      disabled: busyId !== null,
                      'aria-label': `${t('import.action')} ${item.title}`,
                      onClick: () => { void importItem(item) },
                    }, busyId === item.id ? t('import.importing') : t('import.action'))))),
          filtered.length > visible.length && h('div', { className: 'wg-import-more' }, t('import.more', { n: visible.length })),
          warning !== null && h('div', { className: 'wg-import-warning' }, warning),
          note !== null && h('div', { className: 'wg-import-note', role: 'status', 'aria-live': 'polite' }, note),
          error !== null && h('div', { className: 'wg-import-note wg-import-error', role: 'alert' }, error),
          h('div', { className: 'wg-import-privacy' }, t('import.privacy'))))
    }

    function WorkgroupPage({ bridge, t }) {
      const { state, setState, loading, connectionError, reload } = useWorkgroup(bridge)
      const [draft, setDraft] = useState('')
      const [pending, setPending] = useState([])
      const [dragActive, setDragActive] = useState(false)
      const [sending, setSending] = useState(false)
      const [actionBusy, setActionBusy] = useState(null)
      const [actionError, setActionError] = useState(null)
      const [recallTarget, setRecallTarget] = useState(null)
      const [recallBusy, setRecallBusy] = useState(null)
      const [taskBusy, setTaskBusy] = useState(null)
      const [expanded, setExpanded] = useState({})
      const [expandedThinking, setExpandedThinking] = useState({})
      const [stick, setStick] = useState(true)
      const [railOpen, setRailOpen] = useState(false)
      const [sessionsOpen, setSessionsOpen] = useState(false)
      const [sessionBusy, setSessionBusy] = useState(null)
      const [sessionError, setSessionError] = useState(null)
      const [renamingId, setRenamingId] = useState(null)
      const [renameDraft, setRenameDraft] = useState('')
      const [confirmDeleteId, setConfirmDeleteId] = useState(null)
      const [liveOpen, setLiveOpen] = useState({})
      const scrollerRef = useRef(null)
      const inputRef = useRef(null)
      const pickerRef = useRef(null)
      const pendingRef = useRef([])
      const pendingSeqRef = useRef(0)
      const dragDepthRef = useRef(0)

      const messages = state && Array.isArray(state.messages) ? state.messages : []
      const tasks = state && Array.isArray(state.tasks) ? state.tasks : []
      const lastSeq = messages.length > 0 ? messages[messages.length - 1].seq : 0
      const member = state ? state.members : null
      const quota = state ? state.quota : null
      const deepseekWorking = member && member.deepseek && (member.deepseek.status === 'running' || member.deepseek.status === 'starting')
      const geminiWorking = Boolean(member && member.gemini && member.gemini.status === 'working')
      const sessionList = normalizeSessionList(state, t)
      const activeSession = sessionList.find(item => item.active) || null
      const activeSessionId = activeSession !== null ? activeSession.id : ''
      const sessionsSupported = Boolean(state && (Array.isArray(state.sessions) || typeof state.activeSessionId === 'string'))
      const live = state && state.live && typeof state.live === 'object' ? state.live : null
      const liveAgentOrder = ['deepseek', 'codex', 'gemini']
      const activeLiveAgents = live === null
        ? []
        : liveAgentOrder.filter(agent => live[agent] && typeof live[agent] === 'object' && live[agent].active === true)
      const liveActive = activeLiveAgents.length > 0
      const liveDeepseekActive = activeLiveAgents.includes('deepseek')
      const liveGeminiActive = activeLiveAgents.includes('gemini')
      const liveSignature = activeLiveAgents.map((agent) => {
        const item = live[agent]
        const tools = Array.isArray(item.tools) ? item.tools.map(tool => liveToolLabel(tool)).filter(label => label !== '') : []
        return [
          agent,
          typeof item.status === 'string' ? item.status : '',
          typeof item.thinking === 'string' ? item.thinking.length : 0,
          typeof item.text === 'string' ? item.text.length : 0,
          tools.join('|'),
          typeof item.progress === 'string' ? item.progress : '',
          typeof item.title === 'string' ? item.title : '',
          Number.isFinite(item.updatedAt) ? item.updatedAt : '',
        ].join('~')
      }).join('||')
      // Session RPCs are blocked by the host while the DeepSeek lead or Gemini is
      // actively working (Codex tasks keep running in the background and do not
      // block switching). "starting" alone is not an active turn.
      const deepseekSessionBusy = Boolean(member && member.deepseek && member.deepseek.status === 'running')
      const geminiSessionBusy = Boolean(member && member.gemini && (member.gemini.status === 'working' || Number(member.gemini.queued) > 0))
      const aiSessionBlocked = Boolean(deepseekSessionBusy || geminiSessionBusy || liveDeepseekActive || liveGeminiActive)
      const sessionLocked = sessionBusy !== null || sending || recallBusy !== null || taskBusy !== null || actionBusy !== null

      useEffect(() => {
        if (!stick) return
        const scroller = scrollerRef.current
        if (scroller !== null) scroller.scrollTop = scroller.scrollHeight
      }, [lastSeq, stick, deepseekWorking, geminiWorking, pending.length, liveSignature, activeSessionId, messages.length])

      useEffect(() => {
        pendingRef.current = pending
      }, [pending])

      useEffect(() => () => {
        revokeObjectUrls(pendingRef.current)
      }, [])

      useEffect(() => {
        const resetDrag = () => {
          dragDepthRef.current = 0
          setDragActive(false)
        }
        window.addEventListener('drop', resetDrag)
        window.addEventListener('dragend', resetDrag)
        return () => {
          window.removeEventListener('drop', resetDrag)
          window.removeEventListener('dragend', resetDrag)
        }
      }, [])

      useEffect(() => {
        if (actionError === null) return undefined
        const timer = window.setTimeout(() => setActionError(null), 12_000)
        return () => window.clearTimeout(timer)
      }, [actionError])

      const sortedTasks = useMemo(() => {
        const rank = { running: 0, queued: 1, waiting_quota: 2, failed: 3, cancelled: 4, done: 5 }
        return [...tasks].sort((left, right) => {
          const l = rank[left.status] ?? 9
          const r = rank[right.status] ?? 9
          return l - r || (right.createdAt ?? 0) - (left.createdAt ?? 0)
        }).slice(0, 14)
      }, [tasks])

      const reviewedTaskIds = useMemo(() => {
        const ids = new Set()
        for (const message of messages) {
          if (message.author === 'deepseek' && message.meta && typeof message.meta.reviewTaskId === 'string') {
            ids.add(message.meta.reviewTaskId)
          }
        }
        return ids
      }, [messages])

      const applyResult = (result) => {
        if (result && result.ok === true) {
          setState(result.value)
          setActionError(null)
          return true
        }
        const message = result && result.error ? result.error.message : 'unknown error'
        setActionError(t('error.actionFailed', { message }))
        return false
      }

      const recallMessage = async (messageId) => {
        if (recallBusy !== null) return
        setRecallBusy(messageId)
        setActionError(null)
        let result
        try {
          result = await bridge.rpc('recallMessage', { messageId })
        } catch (error) {
          result = { ok: false, error: { message: error instanceof Error ? error.message : String(error) } }
        }
        if (applyResult(result)) setRecallTarget(null)
        setRecallBusy(null)
      }

      const addFiles = (fileList) => {
        const incoming = Array.from(fileList || []).filter(file => file !== null && typeof file === 'object')
        if (incoming.length === 0) return
        const additions = incoming.map((file) => {
          pendingSeqRef.current += 1
          const seq = pendingSeqRef.current
          const rawName = typeof file.name === 'string' ? file.name.trim() : ''
          const mime = typeof file.type === 'string' ? file.type : ''
          const kind = attachmentKind(rawName, mime)
          const name = rawName !== '' ? rawName : attachmentFallbackName(file, kind, seq)
          const previewUrl = kind === 'image' || kind === 'video' ? previewUrlFor(file) : null
          return {
            key: `wg-pending-${Date.now()}-${seq}`,
            file,
            name,
            kind,
            mime,
            size: Number(file.size) || 0,
            previewUrl,
          }
        })
        setPending(current => [...current, ...additions])
      }

      const removePending = (key) => {
        if (sending) return
        const target = pending.find(item => item.key === key)
        if (target === undefined) return
        revokeObjectUrls([target])
        setPending(current => current.filter(item => item.key !== key))
      }

      const onPickFiles = (event) => {
        const files = event.target.files
        if (!sending) addFiles(files)
        event.target.value = ''
      }

      const onChatDragEnter = (event) => {
        if (!hasFilePayload(event.dataTransfer)) return
        event.preventDefault()
        if (sending) return
        dragDepthRef.current += 1
        setDragActive(true)
      }

      const onChatDragOver = (event) => {
        if (!hasFilePayload(event.dataTransfer)) return
        event.preventDefault()
        if (event.dataTransfer) {
          try { event.dataTransfer.dropEffect = sending ? 'none' : 'copy' } catch { /* ignore */ }
        }
        if (!sending) setDragActive(true)
      }

      const onChatDragLeave = () => {
        if (dragDepthRef.current <= 0) return
        dragDepthRef.current -= 1
        if (dragDepthRef.current === 0) setDragActive(false)
      }

      const onChatDrop = (event) => {
        const files = filesFromTransfer(event.dataTransfer)
        if (files.length === 0 && !hasFilePayload(event.dataTransfer)) return
        event.preventDefault()
        dragDepthRef.current = 0
        setDragActive(false)
        if (sending) return
        addFiles(files)
      }

      const onChatPaste = (event) => {
        const files = filesFromTransfer(event.clipboardData)
        if (files.length === 0) return
        event.preventDefault()
        if (sending) return
        addFiles(files)
      }

      const send = async () => {
        const text = draft.trim()
        const files = pending
        if ((text === '' && files.length === 0) || sending) return
        const hadFocus = inputRef.current !== null && document.activeElement === inputRef.current
        setSending(true)
        setActionError(null)
        setStick(true)
        const ids = []
        try {
          for (const item of files) {
            const uploaded = await uploadWorkgroupFile(item.file, item.name)
            ids.push(uploaded.id)
          }
        } catch (error) {
          setActionError(t('attachment.uploadError', { message: errorMessage(error) }))
          setSending(false)
          if (hadFocus && inputRef.current) inputRef.current.focus()
          return
        }
        let result
        try {
          result = await bridge.rpc('send', { text, attachments: ids })
        } catch (error) {
          result = { ok: false, error: { message: errorMessage(error) } }
        }
        if (applyResult(result)) {
          setDraft('')
          revokeObjectUrls(files)
          setPending([])
        }
        setSending(false)
        if (hadFocus && inputRef.current) inputRef.current.focus()
      }

      const insertMention = (mention) => {
        setDraft(value => {
          const prefix = value === '' || /\s$/.test(value) ? value : `${value} `
          return `${prefix}${mention} `
        })
        if (inputRef.current) inputRef.current.focus()
      }

      const useExample = (text) => {
        setDraft(text)
        if (inputRef.current) inputRef.current.focus()
      }

      const onComposerKeyDown = (event) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent?.isComposing) {
          event.preventDefault()
          void send()
        }
      }

      const toggleProcess = (id) => {
        setExpanded(current => {
          const next = { ...current }
          if (next[id]) delete next[id]
          else next[id] = true
          return next
        })
      }

      const onCancel = async (taskId) => {
        setTaskBusy(taskId)
        let result
        try { result = await bridge.rpc('cancelTask', { taskId }) } catch (error) {
          result = { ok: false, error: { message: String(error) } }
        }
        applyResult(result)
        setTaskBusy(null)
      }

      const onRetry = async (taskId) => {
        setTaskBusy(taskId)
        let result
        try { result = await bridge.rpc('retryTask', { taskId }) } catch (error) {
          result = { ok: false, error: { message: String(error) } }
        }
        applyResult(result)
        setTaskBusy(null)
      }

      const changeWorkspace = async () => {
        if (actionBusy !== null) return
        if (!bridge.pickDirectory) {
          setActionError(t('error.noWorkspace'))
          return
        }
        setActionBusy('workspace')
        setActionError(null)
        try {
          const picked = await bridge.pickDirectory()
          if (typeof picked === 'string' && picked.trim() !== '') {
            const result = await bridge.rpc('setWorkspace', { workspace: picked })
            applyResult(result)
          }
        } catch (error) {
          setActionError(t('error.actionFailed', { message: String(error) }))
        }
        setActionBusy(null)
      }

      const updateSetting = async (key, value) => {
        if (actionBusy !== null) return
        setActionBusy(key)
        setActionError(null)
        let result
        try { result = await bridge.rpc('setSettings', { [key]: value }) } catch (error) {
          result = { ok: false, error: { message: String(error) } }
        }
        applyResult(result)
        setActionBusy(null)
      }

      const jumpToBottom = () => {
        setStick(true)
        const scroller = scrollerRef.current
        if (scroller !== null) scroller.scrollTop = scroller.scrollHeight
      }

      const resetForSessionChange = () => {
        revokeObjectUrls(pending)
        setPending([])
        setDraft('')
        setExpanded({})
        setExpandedThinking({})
        setRecallTarget(null)
        setActionError(null)
        dragDepthRef.current = 0
        setDragActive(false)
        setStick(true)
      }

      const toggleThinking = (id) => {
        setExpandedThinking((current) => {
          const next = { ...current }
          if (next[id]) delete next[id]
          else next[id] = true
          return next
        })
      }

      const toggleLive = (agent) => {
        setLiveOpen(current => ({ ...current, [agent]: current[agent] === false ? true : false }))
      }

      const switchSession = async (sessionId) => {
        if (sessionId === '' || sessionId === activeSessionId || sessionLocked || aiSessionBlocked) return
        setSessionBusy(`switch:${sessionId}`)
        setSessionError(null)
        setRenamingId(null)
        setRenameDraft('')
        setConfirmDeleteId(null)
        let result
        try {
          result = await bridge.rpc('sessionSwitch', { sessionId })
        } catch (error) {
          result = { ok: false, error: { code: 'workgroup/transport', message: errorMessage(error) } }
        }
        if (result && result.ok === true && result.value && typeof result.value === 'object') {
          setState(result.value)
          setSessionError(null)
          resetForSessionChange()
          setSessionsOpen(false)
        } else {
          setSessionError(sessionErrorText(result, t))
        }
        setSessionBusy(null)
      }

      const createSession = async () => {
        if (sessionLocked || aiSessionBlocked) return
        setSessionBusy('create')
        setSessionError(null)
        setRenamingId(null)
        setRenameDraft('')
        setConfirmDeleteId(null)
        let result
        try {
          result = await bridge.rpc('sessionCreate', {})
        } catch (error) {
          result = { ok: false, error: { code: 'workgroup/transport', message: errorMessage(error) } }
        }
        if (result && result.ok === true && result.value && typeof result.value === 'object') {
          const nextActive = resolveActiveSessionId(result.value)
          setState(result.value)
          setSessionError(null)
          if (nextActive !== '' && nextActive !== activeSessionId) {
            resetForSessionChange()
            setSessionsOpen(false)
          }
        } else {
          setSessionError(sessionErrorText(result, t))
        }
        setSessionBusy(null)
      }

      const beginRename = (session) => {
        if (sessionLocked) return
        setSessionError(null)
        setConfirmDeleteId(null)
        setRenamingId(session.id)
        setRenameDraft(session.name)
      }

      const cancelRename = () => {
        setRenamingId(null)
        setRenameDraft('')
        setSessionError(null)
      }

      const submitRename = async (session) => {
        if (sessionLocked) return
        const name = renameDraft.trim()
        if (name === '') {
          setSessionError(t('sessions.nameRequired'))
          return
        }
        if (name === session.name) {
          cancelRename()
          return
        }
        setSessionBusy(`rename:${session.id}`)
        setSessionError(null)
        let result
        try {
          result = await bridge.rpc('sessionRename', { sessionId: session.id, name })
        } catch (error) {
          result = { ok: false, error: { code: 'workgroup/transport', message: errorMessage(error) } }
        }
        if (result && result.ok === true && result.value && typeof result.value === 'object') {
          setState(result.value)
          setSessionError(null)
          setRenamingId(null)
          setRenameDraft('')
        } else {
          setSessionError(sessionErrorText(result, t))
        }
        setSessionBusy(null)
      }

      const requestDelete = (session) => {
        if (sessionLocked || aiSessionBlocked) return
        setSessionError(null)
        setRenamingId(null)
        setRenameDraft('')
        setConfirmDeleteId(session.id)
      }

      const cancelDelete = () => {
        setConfirmDeleteId(null)
        setSessionError(null)
      }

      const confirmDelete = async (session) => {
        if (sessionLocked || aiSessionBlocked) return
        setSessionBusy(`delete:${session.id}`)
        setSessionError(null)
        let result
        try {
          result = await bridge.rpc('sessionDelete', { sessionId: session.id })
        } catch (error) {
          result = { ok: false, error: { code: 'workgroup/transport', message: errorMessage(error) } }
        }
        if (result && result.ok === true && result.value && typeof result.value === 'object') {
          const nextActive = resolveActiveSessionId(result.value)
          setState(result.value)
          setSessionError(null)
          setConfirmDeleteId(null)
          setRenamingId(null)
          setRenameDraft('')
          if (session.active || (nextActive !== '' && nextActive !== activeSessionId)) resetForSessionChange()
        } else {
          setSessionError(sessionErrorText(result, t))
        }
        setSessionBusy(null)
      }

      const renderSessionItem = (session) => {
        const runningCount = sessionFlagCount(session.running)
        const waitingCount = sessionFlagCount(session.waiting)
        const queuedCount = sessionFlagCount(session.queued)
        const badges = []
        if (runningCount > 0) {
          badges.push(h('span', { key: 'running', className: 'wg-session-badge wg-session-badge-running' },
            h('span', { className: 'wg-session-badge-dot', 'aria-hidden': true }),
            runningCount > 1 ? `${t('sessions.badge.running')} ${runningCount}` : t('sessions.badge.running')))
        }
        if (waitingCount > 0) {
          badges.push(h('span', { key: 'waiting', className: 'wg-session-badge wg-session-badge-waiting' },
            waitingCount > 1 ? `${t('sessions.badge.waiting')} ${waitingCount}` : t('sessions.badge.waiting')))
        }
        if (queuedCount > 0) {
          badges.push(h('span', { key: 'queued', className: 'wg-session-badge wg-session-badge-queued' },
            queuedCount > 1 ? `${t('sessions.badge.queued')} ${queuedCount}` : t('sessions.badge.queued')))
        }
        const metaParts = [
          h('span', { key: 'count', className: 'wg-session-meta' }, t('sessions.messages', { n: session.messageCount })),
        ]
        const updated = session.updatedAt > 0 ? formatDayTime(session.updatedAt) : ''
        if (updated !== '') metaParts.push(h('span', { key: 'time', className: 'wg-session-meta' }, `· ${updated}`))
        if (confirmDeleteId === session.id) {
          const deleting = sessionBusy === `delete:${session.id}`
          return h('li', { key: session.id, className: `wg-session-item wg-session-editing${session.active ? ' wg-session-active' : ''}` },
            h('div', { className: 'wg-session-confirm' },
              h('div', { className: 'wg-session-confirm-text' }, t('sessions.deleteConfirm', { name: session.name })),
              h('div', { className: 'wg-session-confirm-actions' },
                h('button', {
                  type: 'button', className: 'wg-session-cancel', disabled: sessionBusy !== null,
                  onClick: cancelDelete,
                }, t('sessions.cancel')),
                h('button', {
                  type: 'button', className: 'wg-session-danger', disabled: sessionBusy !== null || aiSessionBlocked,
                  onClick: () => { void confirmDelete(session) },
                }, deleting ? t('sessions.deleting') : t('sessions.delete')))))
        }
        if (renamingId === session.id) {
          const saving = sessionBusy === `rename:${session.id}`
          return h('li', { key: session.id, className: `wg-session-item wg-session-editing${session.active ? ' wg-session-active' : ''}` },
            h('form', {
              className: 'wg-session-rename-form',
              onSubmit: (event) => { event.preventDefault(); void submitRename(session) },
            },
            h('input', {
              className: 'wg-session-rename-input', type: 'text', value: renameDraft,
              placeholder: t('sessions.renamePlaceholder'),
              'aria-label': t('sessions.renameNamed', { name: session.name }),
              autoFocus: true, spellCheck: false, maxLength: 60, disabled: sessionBusy !== null,
              onFocus: (event) => { if (event.target && typeof event.target.select === 'function') event.target.select() },
              onChange: (event) => setRenameDraft(event.target.value),
              onKeyDown: (event) => {
                if (event.key === 'Escape') {
                  event.preventDefault()
                  if (sessionBusy === null) cancelRename()
                }
              },
            }),
            h('div', { className: 'wg-session-rename-actions' },
              h('button', {
                type: 'button', className: 'wg-session-cancel', disabled: sessionBusy !== null,
                onClick: cancelRename,
              }, t('sessions.cancel')),
              h('button', {
                type: 'submit', className: 'wg-session-save', disabled: sessionBusy !== null,
              }, saving ? t('sessions.saving') : t('sessions.save')))))
        }
        const switchBlocked = !session.active && (sessionLocked || aiSessionBlocked)
        let mainTitle
        if (!session.active && aiSessionBlocked) mainTitle = t('sessions.busySwitch')
        else if (session.workspace !== '') mainTitle = session.workspace
        return h('li', { key: session.id, className: `wg-session-item${session.active ? ' wg-session-active' : ''}` },
          h('button', {
            type: 'button', className: 'wg-session-main',
            'aria-current': session.active ? 'page' : undefined,
            'aria-label': session.active ? t('sessions.current', { name: session.name }) : t('sessions.switchTo', { name: session.name }),
            title: mainTitle,
            disabled: switchBlocked,
            onClick: () => {
              if (session.active) {
                setSessionsOpen(false)
                return
              }
              void switchSession(session.id)
            },
          },
          h('span', { className: 'wg-session-name' }, session.name),
          h('span', { className: 'wg-session-sub' }, badges, metaParts)),
          h('div', { className: 'wg-session-actions' },
            h('button', {
              type: 'button', className: 'wg-session-icon',
              'aria-label': t('sessions.renameNamed', { name: session.name }), title: t('sessions.rename'),
              disabled: sessionLocked,
              onClick: () => beginRename(session),
            }, h(PencilIcon, { size: 12 })),
            h('button', {
              type: 'button', className: 'wg-session-icon wg-session-icon-danger',
              'aria-label': t('sessions.deleteNamed', { name: session.name }), title: t('sessions.delete'),
              disabled: sessionLocked || aiSessionBlocked,
              onClick: () => requestDelete(session),
            }, h(TrashIcon, { size: 12 }))))
      }

      if (loading || state === null) {
        return h('div', { className: 'wg-root' },
          h('style', null, CSS),
          h(LoadingScreen, { t, error: connectionError, onRetry: reload }))
      }

      const title = activeSession !== null && activeSession.name !== ''
        ? activeSession.name
        : (state.room && state.room.name ? state.room.name : t('page.title.fallback'))
      const workspace = state.room && state.room.workspace
        ? state.room.workspace
        : (activeSession !== null ? activeSession.workspace : '')
      const hasActiveTask = tasks.some(task => ['queued', 'running', 'waiting_quota'].includes(task.status))
      const workspaceLocked = hasActiveTask || (member && member.deepseek && member.deepseek.status === 'running')
      const autoResume = Boolean(state.settings.autoResume)
      const quotaTime = quota && Number.isFinite(quota.limitedUntil)
        ? formatDayTime(quota.limitedUntil)
        : (quota && quota.resetLabel ? quota.resetLabel : '')
      const banner = quota && quota.limited
        ? t(
          quota.fallback
            ? (autoResume ? 'banner.quota.fallback' : 'banner.quota.fallbackManual')
            : (autoResume ? 'banner.quota' : 'banner.quotaManual'),
          { time: quotaTime },
        )
        : null
      const deepseekError = member && member.deepseek && member.deepseek.error ? member.deepseek.error : null
      const codexExecutableError = member && member.codex && member.codex.executableError ? member.codex.executableError : null
      const geminiError = member && member.gemini && member.gemini.status === 'error' && member.gemini.error
        ? String(member.gemini.error)
        : null
      const showQuotaBanner = banner !== null
      const showDeepseekBanner = deepseekError !== null && !showQuotaBanner
      const showExecutableBanner = codexExecutableError !== null && !showQuotaBanner && !showDeepseekBanner
      const showGeminiBanner = geminiError !== null

      return h('div', { className: 'wg-root' },
        h('style', null, CSS),
        h('header', { className: 'wg-header' },
          h('div', { className: 'wg-titlebar' },
            h('div', { className: 'wg-title-mark' }, h(GroupIcon, { size: 23 })),
            h('div', { className: 'wg-title-copy' },
              h('h1', { className: 'wg-title' }, title),
              h('div', { className: 'wg-subtitle' }, t('page.subtitle')))),
          h('div', { className: 'wg-header-right' },
            sessionsSupported && h('button', {
              type: 'button', className: 'wg-sessions-toggle', 'aria-expanded': sessionsOpen, 'aria-controls': 'wg-sessions',
              onClick: () => {
                const next = !sessionsOpen
                setSessionsOpen(next)
                if (next) setRailOpen(false)
              },
            }, t('sessions.toggle')),
            h('button', {
              type: 'button', className: 'wg-rail-toggle', 'aria-expanded': railOpen, 'aria-controls': 'wg-rail',
              onClick: () => {
                const next = !railOpen
                setRailOpen(next)
                if (next) setSessionsOpen(false)
              },
            }, t('rail.toggle')),
            member && h('div', { className: 'wg-members', 'aria-live': 'polite' },
              h(MemberChip, { role: 'deepseek', status: member.deepseek.status, meta: member.deepseek, autoResume, t }),
              h(MemberChip, { role: 'codex', status: member.codex.status, meta: member.codex, autoResume, t }),
              member.gemini && h(MemberChip, { role: 'gemini', status: member.gemini.status, meta: member.gemini, autoResume, t })))),
        showQuotaBanner && h('div', { className: 'wg-banner', role: 'status', 'aria-live': 'polite' },
          h('span', { className: 'wg-banner-dot', 'aria-hidden': true }),
          h('span', null, banner)),
        showDeepseekBanner && h('div', { className: 'wg-banner wg-banner-error', role: 'alert' },
          h('span', { className: 'wg-banner-dot', 'aria-hidden': true }),
          h('span', null, t('banner.deepseekError', { error: deepseekError }))),
        showExecutableBanner && h('div', { className: 'wg-banner wg-banner-error', role: 'alert' },
          h('span', { className: 'wg-banner-dot', 'aria-hidden': true }),
          h('span', null, t('banner.codexExecutable', { error: codexExecutableError }))),
        showGeminiBanner && h('div', { className: 'wg-banner wg-banner-error', role: 'alert' },
          h('span', { className: 'wg-banner-dot', 'aria-hidden': true }),
          h('span', null, t('banner.geminiError', { error: geminiError }))),
        actionError !== null && h('div', { className: 'wg-banner wg-banner-error', role: 'alert' },
          h('span', { className: 'wg-banner-dot', 'aria-hidden': true }),
          h('span', null, actionError)),
        connectionError !== null && h('div', { className: 'wg-connect-note', role: 'status', 'aria-live': 'polite' }, t('page.reconnect')),
        h('div', { className: 'wg-layout' },
          sessionsSupported && h('aside', {
            className: `wg-sessions${sessionsOpen ? ' wg-sessions-open' : ''}`,
            id: 'wg-sessions',
            'aria-labelledby': 'wg-sessions-title',
            'aria-busy': sessionBusy !== null,
          },
          h('div', { className: 'wg-sessions-inner' },
            h('div', { className: 'wg-sessions-head' },
              h('h2', { className: 'wg-session-title', id: 'wg-sessions-title' }, t('sessions.title')),
              h('span', { className: 'wg-session-count' }, String(sessionList.length))),
            h('button', {
              type: 'button', className: 'wg-session-new',
              disabled: sessionLocked || aiSessionBlocked,
              'aria-label': t('sessions.new'),
              onClick: () => { void createSession() },
            },
            h('span', { className: 'wg-session-new-plus', 'aria-hidden': true }, '+'),
            h('span', null, sessionBusy === 'create' ? t('sessions.creating') : t('sessions.new'))),
            sessionError !== null && h('div', { className: 'wg-session-error', role: 'alert' }, sessionError),
            aiSessionBlocked && sessionError === null && h('div', { className: 'wg-session-busy-hint', role: 'status' }, t('sessions.busyHint')),
            sessionList.length === 0
              ? h('div', { className: 'wg-session-empty' }, t('sessions.empty'))
              : h('ul', { className: 'wg-session-list', 'aria-label': t('sessions.title') },
                sessionList.map(session => renderSessionItem(session))))),
          h('main', {
            className: 'wg-chat',
            onDragEnter: onChatDragEnter,
            onDragOver: onChatDragOver,
            onDragLeave: onChatDragLeave,
            onDrop: onChatDrop,
            onPaste: onChatPaste,
          },
            h('div', {
              className: 'wg-scroller', ref: scrollerRef, role: 'log', 'aria-label': t('assistant.messages'),
              onScroll: (event) => {
                const node = event.currentTarget
                const nearBottom = node.scrollHeight - node.scrollTop - node.clientHeight < 90
                if (nearBottom) setStick(true)
                else if (stick) setStick(false)
              },
            },
            h('div', { className: 'wg-messages' },
              messages.length === 0 && h(EmptyState, { t, onExample: useExample }),
              messages.map(message => h(MessageRow, {
                key: message.id,
                message,
                t,
                expanded: expanded[message.id] === true,
                onToggleProcess: toggleProcess,
                thinkingOpen: expandedThinking[message.id] === true,
                onToggleThinking: toggleThinking,
                recallConfirm: recallTarget === message.id,
                recallBusy: recallBusy === message.id,
                onRecallRequest: (messageId) => { setRecallTarget(messageId); setActionError(null) },
                onRecallCancel: () => setRecallTarget(null),
                onRecallConfirm: (messageId) => { void recallMessage(messageId) },
              })),
              liveActive && h(LivePanel, {
                live, t, openMap: liveOpen, onToggle: toggleLive,
                onStopGemini: async () => {
                  try {
                    const res = await bridge.rpc('cancelGemini', {})
                    applyResult(res)
                  } catch (err) {
                    setActionError(t('error.actionFailed', { message: errorMessage(err) }))
                  }
                },
              }),
              deepseekWorking && !liveDeepseekActive && h('div', { className: 'wg-typing', role: 'status', 'aria-live': 'polite' },
                h('span', { className: 'wg-typing-dots', 'aria-hidden': true }, h('span'), h('span'), h('span')),
                h('span', null, t('author.deepseek'), ' ', t('status.working'), '…')),
              geminiWorking && !liveGeminiActive && h('div', { className: 'wg-typing wg-typing-gemini', role: 'status', 'aria-live': 'polite' },
                h('span', { className: 'wg-typing-dots', 'aria-hidden': true }, h('span'), h('span'), h('span')),
                h('span', null, t('author.gemini'), ' ', t('status.working'), '…')))),
            !stick && h('button', {
              type: 'button', className: 'wg-jump', onClick: jumpToBottom,
            }, t('messages.jumpBottom')),
            h('div', { className: 'wg-composer' },
              h('div', { className: 'wg-composer-inner' },
                h('div', { className: 'wg-composer-card', 'aria-busy': sending },
                  pending.length > 0 && h('div', { className: 'wg-attachment-rail', role: 'group', 'aria-label': t('composer.attachments') },
                    pending.map(item => h(PendingAttachment, {
                      key: item.key, item, t, disabled: sending, onRemove: removePending,
                    }))),
                  h('textarea', {
                    ref: inputRef,
                    className: 'wg-textarea',
                    value: draft,
                    rows: 1,
                    placeholder: t('composer.placeholder'),
                    'aria-label': t('composer.label'),
                    'aria-describedby': 'wg-composer-hint',
                    disabled: sending,
                    onChange: (event) => setDraft(event.target.value),
                    onKeyDown: onComposerKeyDown,
                  }),
                  h('div', { className: 'wg-composer-tools' },
                    h('div', { className: 'wg-composer-left' },
                      h('input', {
                        ref: pickerRef, type: 'file', multiple: true,
                        className: 'wg-file-input', tabIndex: -1, 'aria-hidden': true,
                        onChange: onPickFiles,
                      }),
                      h('button', {
                        type: 'button', className: 'wg-attach-button', disabled: sending,
                        'aria-label': t('composer.attach'), title: t('composer.attach'),
                        onClick: () => { if (!sending && pickerRef.current !== null) pickerRef.current.click() },
                      }, h(ClipIcon, { size: 16 })),
                      h('button', { type: 'button', className: 'wg-mention', disabled: sending, onClick: () => insertMention('@codex') }, t('composer.mentionCodex')),
                      h('button', { type: 'button', className: 'wg-mention', disabled: sending, onClick: () => insertMention('@deepseek') }, t('composer.mentionDeepseek')),
                      h('button', { type: 'button', className: 'wg-mention', disabled: sending, onClick: () => insertMention('@gemini') }, t('composer.mentionGemini'))),
                    h('button', {
                      type: 'button',
                      className: 'wg-send',
                      disabled: sending || (draft.trim() === '' && pending.length === 0),
                      'aria-label': sending ? t('composer.sending') : t('composer.send'),
                      title: sending ? t('composer.sending') : t('composer.send'),
                      onClick: () => { void send() },
                    }, h(SendIcon)))),
                h('div', { className: 'wg-composer-hint', id: 'wg-composer-hint' },
                  sending && pending.length > 0 ? t('composer.uploading') : t('composer.hint')))),
            dragActive && h('div', { className: 'wg-drop-overlay', 'aria-hidden': true },
              h('div', { className: 'wg-drop-mark' }, h(ClipIcon, { size: 24 })),
              h('div', { className: 'wg-drop-title' }, t('composer.dropTitle')),
              h('div', { className: 'wg-drop-hint' }, t('composer.dropHint')))),
          sessionsSupported && sessionsOpen && h('button', {
            type: 'button', className: 'wg-sessions-backdrop', 'aria-label': t('sessions.close'),
            onClick: () => setSessionsOpen(false),
          }),
          railOpen && h('button', {
            type: 'button', className: 'wg-rail-backdrop', 'aria-label': t('rail.close'),
            onClick: () => setRailOpen(false),
          }),
          h('aside', { className: `wg-rail${railOpen ? ' wg-rail-open' : ''}`, id: 'wg-rail' },
            h(ModelSettingsCard, { bridge, t, state, setState }),
            h(ContextImportCard, { bridge, t, state, setState }),
            h('section', { className: 'wg-card', 'aria-labelledby': 'wg-tasks-title' },
              h('div', { className: 'wg-card-head' },
                h('h2', { className: 'wg-card-title', id: 'wg-tasks-title' }, t('tasks.title')),
                h('div', { className: 'wg-task-count' }, String(tasks.length))),
              sortedTasks.length === 0
                ? h('div', { className: 'wg-empty-card' }, t('tasks.empty'))
                : sortedTasks.map(task => h(TaskRow, {
                  key: task.id, task, t, actionBusy: taskBusy, onCancel, onRetry,
                  autoResume, quotaLimited: Boolean(quota && quota.limited),
                  reviewState: task.status === 'done' && task.autoReviewRequestedAt
                    ? (reviewedTaskIds.has(task.id) ? 'reviewed' : 'pending')
                    : null,
                }))),
            h('section', { className: 'wg-card', 'aria-labelledby': 'wg-workspace-title' },
              h('div', { className: 'wg-card-head' },
                h('h2', { className: 'wg-card-title', id: 'wg-workspace-title' }, t('workspace.title')),
                h('button', {
                  type: 'button', className: 'wg-change',
                  disabled: actionBusy !== null || workspaceLocked,
                  title: workspaceLocked ? t('workspace.busy') : t('workspace.change'),
                  onClick: () => { void changeWorkspace() },
                }, actionBusy === 'workspace' ? t('workspace.picking') : t('workspace.change'))),
              h('div', { className: 'wg-workspace-path' }, workspace)),
            h('section', { className: 'wg-card', 'aria-labelledby': 'wg-settings-title' },
              h('div', { className: 'wg-card-head' }, h('h2', { className: 'wg-card-title', id: 'wg-settings-title' }, t('settings.title'))),
              h(SwitchRow, {
                id: 'wg-auto-review',
                label: t('settings.autoReview'), hint: t('settings.autoReviewHint'),
                checked: state.settings.autoReview, disabled: actionBusy !== null,
                onToggle: () => { void updateSetting('autoReview', !state.settings.autoReview) }, t,
              }),
              h(SwitchRow, {
                id: 'wg-auto-resume',
                label: t('settings.autoResume'), hint: t('settings.autoResumeHint'),
                checked: state.settings.autoResume, disabled: actionBusy !== null,
                onToggle: () => { void updateSetting('autoResume', !state.settings.autoResume) }, t,
              }),
              h(SwitchRow, {
                id: 'wg-continuous-mode',
                label: t('settings.continuousMode'), hint: t('settings.continuousModeHint'),
                checked: state.settings.continuousMode !== false, disabled: actionBusy !== null,
                onToggle: () => { void updateSetting('continuousMode', !(state.settings.continuousMode !== false)) }, t,
              }),
              h('div', { className: 'wg-select-row' },
                h('div', { className: 'wg-switch-copy' },
                  h('div', { className: 'wg-switch-label' }, t('settings.sandbox')),
                  h('div', { className: 'wg-switch-hint', id: 'wg-sandbox-hint' }, t('settings.sandboxHint'))),
                h('select', {
                  className: 'wg-select',
                  value: state.settings.codexSandbox,
                  disabled: actionBusy !== null || (member && member.codex && member.codex.status === 'working'),
                  'aria-label': t('settings.sandbox'),
                  'aria-describedby': 'wg-sandbox-hint',
                  onChange: (event) => { void updateSetting('codexSandbox', event.target.value) },
                },
                h('option', { value: 'read-only' }, t('sandbox.read-only')),
                h('option', { value: 'workspace-write' }, t('sandbox.workspace-write')),
                h('option', { value: 'danger-full-access' }, t('sandbox.danger-full-access'))))),
            h('section', { className: 'wg-card', 'aria-labelledby': 'wg-help-title' },
              h('div', { className: 'wg-card-head' }, h('h2', { className: 'wg-card-title', id: 'wg-help-title' }, t('help.title'))),
              h('div', { className: 'wg-help-body' }, t('help.body')),
              h('div', { className: 'wg-help-tip' }, t('help.tip'))))))
    }

    function WorkgroupIcon({ size = 18 }) {
      return h('span', { className: 'wg-sidebar-icon', style: { display: 'inline-flex' } }, h(GroupIcon, { size }))
    }

    return {
      inject: ['slots', 'locale', 'connection', 'uiWorkspace'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'workgroup: dictionaries')
        const t = ctx.locale.bind(NS)
        const bridge = {
          async rpc(method, args, signal) {
            try {
              const response = await fetch(`api/workgroup/${method}`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ args: args ?? {} }),
                ...(signal ? { signal } : {}),
              })
              if (!response.ok) {
                throw new Error(`HTTP ${response.status}`)
              }
              return await response.json()
            } catch (error) {
              return { ok: false, error: { code: 'workgroup/transport', message: error instanceof Error ? error.message : String(error), details: {} } }
            }
          },
          pickDirectory: async () => ctx.uiWorkspace?.pickDirectory?.() ?? null,
        }
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'workgroup',
          locale: NS,
          inject: () => ({ bridge }),
        }, WorkgroupPage))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'workgroup',
    order: 8,
          locale: NS,
          label: () => t('panel.title'),
        }, WorkgroupIcon))
      },
    }
  },
})
