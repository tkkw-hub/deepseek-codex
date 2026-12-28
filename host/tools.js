/** Model-facing tools for the room lead and for other DSH sessions. */

import { effortLabel } from './models.js'

function textOutput() {
  return {
    schema: { type: 'string' },
    render(_args, value) {
      return [{ type: 'text', text: typeof value === 'string' ? value : String(value ?? '') }]
    },
  }
}

/**
 * Scoped to the room lead only. The lead uses this to hand a self-contained
 * task to Codex and returns to the chat immediately.
 */
export function createDispatchTool(engine) {
  return {
    name: 'workgroup_dispatch_codex',
    description: '把一项完整、自包含的工程任务交接给本机 Codex 在工作区里执行。Codex 完成后系统会自动唤醒你审查；调用后立即返回，不要等待。只把需要多文件编码、重构、跑命令/测试验证或长链路推理的任务交给它；小任务请直接自己完成。注意：同一项任务绝不要既派给 Codex 又同时调用 workgroup_ask_gemini 或自己重复修改，避免两个模型同时干同一件事浪费时间。',
    parameters: {
      type: 'object',
      properties: {
        task: {
          type: 'string',
          description: '完整任务说明：背景、相关文件或目录、验收标准、不要做什么。必须是 Codex 无需追问就能执行的自包含描述。',
        },
        title: {
          type: 'string',
          description: '可选，给用户看的简短任务标题。',
        },
      },
      required: ['task'],
      additionalProperties: false,
    },
    output: textOutput(),
    async execute(args) {
      return engine.dispatchFromLead({ task: args.task, title: args.title })
    },
  }
}

/**
 * Scoped to the room lead only. Ask Gemini (local Antigravity Google AI Pro
 * models including Gemini 4 / Claude 5.5, or Gemini API) for multimodal /
 * long-context / second-opinion analysis.
 */
export function createAskGeminiTool(engine) {
  return {
    name: 'workgroup_ask_gemini',
    description: '把多模态、长上下文或架构/方案独立复核任务交接给 Gemini 成员（支持本机 Antigravity 的 Gemini 4 / Claude 5.5 等 Google AI Pro 模型，或 Gemini API）并返回结论；它的完整回复会同时直接发到工作组群聊。适合图片/视频/音频/PDF/长文档分析、跨材料研究或深度第二意见；如需分析用户附件可传 attachmentIds（不传默认使用最近一条带附件的用户消息）。不要用它执行改文件或跑测试；收到它的返回结论后请只做简短决策衔接，不要在群里把它的分析重复抄写一遍，也不要让它和 Codex 同时干同一件任务。',
    parameters: {
      type: 'object',
      properties: {
        question: {
          type: 'string',
          description: '交接给 Gemini 成员的具体问题；写清要分析的材料、关注点和希望核查的风险。',
        },
        attachmentIds: {
          type: 'array',
          items: { type: 'string' },
          description: '可选：要分析的附件 ID 列表（来自用户消息中的 attachmentId=...）。不传时默认用最近一条带附件的用户消息。',
        },
      },
      required: ['question'],
      additionalProperties: false,
    },
    output: textOutput(),
    async execute(args) {
      const result = await engine.askGeminiFromLead({
        question: args.question,
        attachmentIds: Array.isArray(args.attachmentIds) ? args.attachmentIds : undefined,
      })
      return `【Gemini 成员完整答复已直接发布到工作组群聊；请勿重复复述以下正文，仅做必要的简短决策衔接或下一步安排】\n\n${result.text}`
    },
  }
}

/** Available to ordinary DSH sessions so they can send work into the room. */
export function createRoomSendTool(engine) {
  return {
    name: 'workgroup_send',
    description: '把一条消息或任务发送到「Codex 工作组」聊天窗口，由 DeepSeek 领队、本机 Codex 和 Gemini 成员（支持本机 Antigravity 与 Gemini API）协作处理。写 @codex 可直达 Codex，写 @gemini 可直达 Gemini，不写或写 @deepseek 则统一由领队判断交接给最合适的一个模型处理。该工具立即返回，后台结果会出现在工作组窗口里。',
    parameters: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: '要发送到工作组窗口的消息或任务正文。',
        },
      },
      required: ['text'],
      additionalProperties: false,
    },
    output: textOutput(),
    async execute(args) {
      if (typeof args.text !== 'string' || args.text.trim() === '') {
        throw new Error('workgroup_send 的 text 不能为空')
      }
      await engine.sendUserMessage(args.text, 'agent-tool')
      return `已发送到 Codex 工作组，正在后台处理。\n\n${engine.describe(3)}`
    },
  }
}

/** Read-only digest of the room, intended for any DSH session with access. */
export function createRoomInspectTool(engine) {
  return {
    name: 'workgroup_inspect',
    description: '查看「Codex 工作组」的当前状态：成员（含本机 Antigravity / Gemini 状态）、Codex 额度、任务队列和最近消息。不会唤醒任何 AI，也不会修改任务。',
    parameters: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          description: '最多返回最近多少条消息，默认 12，范围 1~30。',
        },
      },
      additionalProperties: false,
    },
    output: textOutput(),
    async execute(args) {
      return engine.describe(typeof args.limit === 'number' ? args.limit : 12)
    },
  }
}

/** Maintenance operations for advanced DSH sessions; never attached to the room lead. */
export function createRoomControlTool(engine) {
  return {
    name: 'workgroup_control',
    description: '维护「Codex 工作组」的本地设置和任务：设置 Codex / 本机 Antigravity (agy) 程序路径、切换自动审查/自动续跑/沙箱/任务超时/持续工作模式、更换工作目录、取消或重试任务（含取消正在运行的 Gemini 分析）；也可以列出/导入 Codex 或 DeepSeek 历史对话（默认交由 DeepSeek 领队统一阅读并判断下一步交接给哪个模型，避免多模型重复阅读），以及查看/切换 DeepSeek 领队、Codex 与 Gemini（含本机 Antigravity Google AI Pro 模型 `agy:*` 与 Gemini API 模型）的模型和思考强度。',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'set_codex_executable', 'set_antigravity_executable', 'set_settings', 'set_workspace',
            'cancel_task', 'cancel_gemini', 'retry_task', 'clear_quota',
            'list_context_sources', 'import_context',
            'list_model_options', 'set_model',
          ],
          description: '要执行的操作。',
        },
        codexExecutable: {
          type: 'string',
          description: 'set_codex_executable 时使用：Codex CLI 可执行文件的绝对路径；空字符串表示恢复自动发现。',
        },
        antigravityExecutable: {
          type: 'string',
          description: 'set_antigravity_executable 时使用：本机 Antigravity CLI (agy.exe) 的绝对路径；空字符串表示恢复自动发现。',
        },
        autoReview: {
          type: 'boolean',
          description: 'set_settings 时可选：是否在 Codex 完成后自动唤醒领队审查。',
        },
        autoResume: {
          type: 'boolean',
          description: 'set_settings 时可选：Codex 额度恢复后是否自动续跑等待中的任务。',
        },
        codexSandbox: {
          type: 'string',
          enum: ['read-only', 'workspace-write', 'danger-full-access'],
          description: 'set_settings 时可选：Codex 的沙箱权限。',
        },
        codexTimeoutMs: {
          type: 'number',
          description: 'set_settings 时可选：普通 Codex 任务单次运行上限（毫秒，1 分钟到 24 小时；下一任务生效；默认 4 小时）。',
        },
        codexIdleTimeoutMs: {
          type: 'number',
          description: 'set_settings 时可选：Codex 连续无输出多久后终止（毫秒；0 关闭看门狗；默认 30 分钟；下一任务生效）。',
        },
        continuousMode: {
          type: 'boolean',
          description: 'set_settings 时可选：是否开启 DeepSeek 持续工作模式（Codex 保持当前 Max 思考强度，由领队判断下一步并自动继续；默认 true）。',
        },
        continuousMinMs: {
          type: 'number',
          description: 'set_settings 时可选：持续工作模式的最低目标时长（毫秒；10 分钟到 24 小时；默认 90 分钟）。',
        },
        continuousMaxMs: {
          type: 'number',
          description: 'set_settings 时可选：一次连续任务链的单次上限（毫秒；10 分钟到 24 小时，不能小于最低目标；默认 4 小时）。',
        },
        workspace: {
          type: 'string',
          description: 'set_workspace 时使用：新的工作目录绝对路径（必须存在，且当前没有活动任务）。',
        },
        taskId: {
          type: 'string',
          description: 'cancel_task 或 retry_task 时使用：任务编号，例如 task-3。',
        },
        contextSource: {
          type: 'string',
          enum: ['codex', 'deepseek'],
          description: 'list_context_sources / import_context 时使用：历史对话来源。默认导入后由 DeepSeek 领队只读阅读并判断下一步交接对象。',
        },
        contextId: {
          type: 'string',
          description: 'import_context 时使用：要导入的历史对话 ID（来自 list_context_sources）。',
        },
        handoff: {
          type: 'boolean',
          description: 'import_context 时可选：是否在导入后立即触发只读阅读准备，默认 true；false 表示只写入工作区。',
        },
        contextTargets: {
          type: 'array',
          items: { type: 'string', enum: ['deepseek', 'codex', 'gemini'] },
          description: 'import_context 时可选：显式指定接手阅读的成员（默认只交给 ["deepseek"] 领队统一判断，避免多模型重复阅读）。',
        },
        modelTarget: {
          type: 'string',
          enum: ['lead', 'codex', 'gemini'],
          description: 'set_model 时使用：lead 表示 DeepSeek 领队，codex 表示 Codex 任务模型，gemini 表示 Gemini / 本机 Antigravity 模型。',
        },
        modelProvider: {
          type: 'string',
          description: 'set_model 且 modelTarget=lead 时使用：DSH 的模型提供方（如 deepseek-account、openai-codex）。',
        },
        modelId: {
          type: 'string',
          description: 'set_model 时使用：模型 ID（来自 list_model_options；本机 Antigravity 模型带 agy: 前缀，如 agy:gemini-4-neon-high）。',
        },
        reasoningEffort: {
          type: 'string',
          description: 'set_model 时可选：思考强度 ID（如 low/medium/high/max/persistent）。',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: textOutput(),
    async execute(args) {
      switch (args.action) {
        case 'set_codex_executable': {
          if (typeof args.codexExecutable !== 'string') throw new Error('set_codex_executable 需要 codexExecutable 字符串')
          engine.updateSettings({ codexExecutable: args.codexExecutable })
          await engine.resolveExecutable(true).catch(() => {})
          return `Codex 程序路径已更新。\n\n${engine.describe(3)}`
        }
        case 'set_antigravity_executable': {
          if (typeof args.antigravityExecutable !== 'string') throw new Error('set_antigravity_executable 需要 antigravityExecutable 字符串')
          engine.updateSettings({ antigravityExecutable: args.antigravityExecutable })
          await engine.refreshGeminiAvailability({ forceLocal: true }).catch(() => {})
          return `本机 Antigravity (agy) 程序路径已更新。\n\n${engine.describe(3)}`
        }
        case 'set_settings': {
          engine.updateSettings({
            ...(typeof args.autoReview === 'boolean' ? { autoReview: args.autoReview } : {}),
            ...(typeof args.autoResume === 'boolean' ? { autoResume: args.autoResume } : {}),
            ...(typeof args.codexSandbox === 'string' ? { codexSandbox: args.codexSandbox } : {}),
            ...(typeof args.codexTimeoutMs === 'number' ? { codexTimeoutMs: args.codexTimeoutMs } : {}),
            ...(typeof args.codexIdleTimeoutMs === 'number' ? { codexIdleTimeoutMs: args.codexIdleTimeoutMs } : {}),
            ...(typeof args.continuousMode === 'boolean' ? { continuousMode: args.continuousMode } : {}),
            ...(typeof args.continuousMinMs === 'number' ? { continuousMinMs: args.continuousMinMs } : {}),
            ...(typeof args.continuousMaxMs === 'number' ? { continuousMaxMs: args.continuousMaxMs } : {}),
          })
          return `工作组设置已更新。\n\n${engine.describe(3)}`
        }
        case 'set_workspace': {
          await engine.setWorkspace(args.workspace)
          return `工作目录已更新。\n\n${engine.describe(3)}`
        }
        case 'cancel_task':
          engine.cancelTask(args.taskId)
          return `取消请求已处理。\n\n${engine.describe(3)}`
        case 'cancel_gemini':
          engine.cancelGemini()
          return `Gemini 分析取消请求已处理。\n\n${engine.describe(3)}`
        case 'retry_task':
          engine.retryTask(args.taskId)
          return `重试请求已处理。\n\n${engine.describe(3)}`
        case 'clear_quota':
          engine.clearQuotaManually()
          return `额度限制状态已清除，等待中的任务会按当前设置重新排队。\n\n${engine.describe(3)}`
        case 'list_context_sources': {
          if (args.contextSource !== 'codex' && args.contextSource !== 'deepseek') {
            throw new Error('list_context_sources 需要 contextSource=codex 或 deepseek')
          }
          const result = await engine.contextSources({ source: args.contextSource })
          const label = args.contextSource === 'codex' ? 'Codex' : 'DeepSeek'
          const lines = [`${label} 历史对话（${result.items.length}/${result.total}）：`]
          for (const item of result.items) {
            const when = Number.isFinite(item.updatedAt) ? new Date(item.updatedAt).toLocaleString() : '时间未知'
            const folder = String(item.cwd ?? '').split(/[\\/]/).filter(part => part !== '').slice(-1)[0] ?? ''
            lines.push(`- ${when} | ${item.title} | ${folder} | ${item.id}`)
          }
          if (result.items.length === 0) lines.push('（没有可导入的对话）')
          if (typeof result.warning === 'string' && result.warning !== '') lines.push(`提示：${result.warning}`)
          return lines.join('\n')
        }
        case 'import_context': {
          if (args.contextSource !== 'codex' && args.contextSource !== 'deepseek') {
            throw new Error('import_context 需要 contextSource=codex 或 deepseek')
          }
          if (typeof args.contextId !== 'string' || args.contextId.trim() === '') {
            throw new Error('import_context 需要 contextId')
          }
          const state = await engine.importContext({
            source: args.contextSource,
            id: args.contextId,
            handoff: args.handoff !== false,
            ...(Array.isArray(args.contextTargets) ? { targets: args.contextTargets } : {}),
          })
          const latest = Array.isArray(state.contexts) && state.contexts.length > 0 ? state.contexts[state.contexts.length - 1] : null
          const targetLabels = { deepseek: 'DeepSeek 领队', codex: 'Codex', gemini: 'Gemini' }
          const targets = latest !== null && Array.isArray(latest.targets) ? latest.targets : (latest !== null ? [latest.target] : [])
          const summary = latest === null
            ? '导入完成。'
            : `已导入「${latest.title}」→ ${targets.map(target => targetLabels[target] ?? target).join('、')}。\n- 阅读版：${latest.transcriptRel}\n- 原始记录：${latest.rawRel}`
          return `${summary}\n\n${engine.describe(3)}`
        }
        case 'list_model_options': {
          const options = await engine.modelOptions()
          const lines = []
          const lead = options.lead
          lines.push(`DeepSeek 领队当前：${lead.current.provider}/${lead.current.model}${lead.current.reasoningEffort ? ` · ${effortLabel(lead.current.reasoningEffort)}` : ''}`)
          for (const item of lead.models) {
            const efforts = item.efforts.map(effort => `${effortLabel(effort.id)}(${effort.id})`).join(', ')
            lines.push(`- ${item.provider}/${item.id} — ${item.name}${efforts ? ` [${efforts}]` : ''}`)
          }
          if (lead.warnings.length > 0) lines.push(`  提示：${lead.warnings.join('；')}`)
          lines.push('')
          const codex = options.codex
          lines.push(`Codex 当前：${codex.current.model}${codex.current.reasoningEffort ? ` · ${effortLabel(codex.current.reasoningEffort)}` : ''}（${codex.explicit ? '手动设置' : '跟随 Codex 配置'}）`)
          for (const item of codex.models) {
            const efforts = item.efforts.map(effort => `${effortLabel(effort.id)}(${effort.id})`).join(', ')
            lines.push(`- ${item.id} — ${item.name}${efforts ? ` [${efforts}]` : ''}`)
          }
          if (codex.warnings.length > 0) lines.push(`  提示：${codex.warnings.join('；')}`)
          lines.push('')
          const gemini = options.gemini
          const backendNote = gemini.current.provider === 'antigravity'
            ? `本机 Antigravity${gemini.local?.available ? ' 已就绪' : ' 不可用'}`
            : (gemini.apiConfigured ? '已配置 API Key' : '未配置 API Key')
          lines.push(`Gemini 成员当前：${gemini.current.model}（${backendNote}）`)
          if (gemini.local?.usageSummary) lines.push(`  本机额度：${gemini.local.usageSummary}`)
          for (const item of gemini.models) {
            const tag = item.provider === 'antigravity' ? '[本机 Antigravity] ' : '[Gemini API] '
            lines.push(`- ${tag}${item.id} — ${item.name}${item.description ? `（${item.description}）` : ''}`)
          }
          if (gemini.warnings.length > 0) lines.push(`  提示：${gemini.warnings.join('；')}`)
          return lines.join('\n')
        }
        case 'set_model': {
          if (args.modelTarget !== 'lead' && args.modelTarget !== 'codex' && args.modelTarget !== 'gemini') {
            throw new Error('set_model 需要 modelTarget=lead、codex 或 gemini')
          }
          await engine.setModel({
            target: args.modelTarget,
            provider: args.modelProvider,
            model: args.modelId,
            reasoningEffort: args.reasoningEffort,
          })
          return `模型切换完成。\n\n${engine.describe(3)}`
        }
        default:
          throw new Error(`未知的 workgroup_control 操作：${String(args.action)}`)
      }
    },
  }
}
