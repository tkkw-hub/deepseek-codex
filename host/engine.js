/**
 * Workgroup orchestration: one durable room, one DeepSeek lead agent powered by
 * the DSH runtime, and one local Codex CLI worker queue that survives quota
 * windows by scheduling its own retries.
 */

import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

import { createAskGeminiTool, createDispatchTool } from './tools.js'
import {
  MAX_CODEX_TIMEOUT_MS, MAX_CONTINUOUS_MS, MIN_CODEX_TIMEOUT_MS, MIN_CONTINUOUS_MS,
  createDefaultState, loadState, saveState, trimState, resolveStateDir,
} from './state.js'
import { formatCodexDuration, runCodex, resolveCodexExecutable } from './codex.js'
import { detectQuotaLimit, quotaResumeAt, formatQuotaTime } from './quota.js'
import {
  exportContextToWorkspace, formatBytes, listCodexContexts, listDeepSeekContexts,
} from './contexts.js'
import { DEFAULT_GEMINI_MODEL, GEMINI_MODELS, generateGemini, resolveSystemProxy } from './gemini.js'
import {
  ANTIGRAVITY_MODEL_PREFIX, DEFAULT_ANTIGRAVITY_MODEL, isAntigravityModelId, probeAntigravity, runAntigravity,
} from './antigravity.js'
import {
  effortLabel, handoffSafeCodexEffort, listDshModelOptions, resolveCodexState, validateCodexSelection,
} from './models.js'
import {
  GEMINI_ROLE_PROMPT, LEAD_ROLE_PROMPT, buildCodexHandoffBody, buildCodexPrompt, buildContextHandoffPrompt,
  buildGeminiAskPrompt, buildGeminiContextHandoffPrompt, buildGeminiUserPrompt,
  buildReviewPrompt, buildTimeoutPrompt, buildUserWakePrompt,
  describeCodexAvailability, describeGeminiAvailability, parseWakeMarker,
} from './prompts.js'
import { attachmentPromptLines, publicAttachment, resolveUploadPath, saveUpload } from './uploads.js'

const LEAD_ALLOWED_TOOLS = [
  'read', 'write', 'edit', 'apply_patch', 'glob', 'grep', 'pwsh',
  'read_image', 'web_search', 'web_fetch', 'skill', 'load_workspace_dependencies',
]
const ACTIVE_TASK_STATUSES = new Set(['queued', 'running', 'waiting_quota'])
const RESET_MARGIN_MS = 20_000
const CONTINUOUS_MAX_ROUNDS = 20
const EXECUTABLE_TTL_MS = 10 * 60_000
const PERSISTENT_TASK_TIMEOUT_MS = 24 * 60 * 60_000 + 5 * 60_000
const MAX_RPC_TEXT = 40_000
const MAX_CHAT_TEXT = 20_000
const MAX_REVIEW_TEXT = 64_000
const GEMINI_KEY_REF = 'GEMINI_API_KEY'

export class WorkgroupError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'WorkgroupError'
    this.code = code
  }
}

function nowMs() { return Date.now() }

function emptyLiveState() {
  return {
    deepseek: { active: false, status: 'idle', thinking: '', text: '', tools: [], updatedAt: null },
    codex: { active: false, taskId: null, title: '', progress: '', thinking: '', tools: [], updatedAt: null },
    gemini: { active: false, status: 'idle', thinking: '', text: '', tools: [], updatedAt: null },
  }
}

function publicLiveState(live) {
  return {
    deepseek: {
      active: live.deepseek.active === true,
      status: live.deepseek.status,
      thinking: clip(live.deepseek.thinking, 12_000),
      text: clip(live.deepseek.text, 6_000),
      tools: Array.isArray(live.deepseek.tools) ? live.deepseek.tools.slice(-16) : [],
      updatedAt: live.deepseek.updatedAt ?? null,
    },
    codex: {
      active: live.codex.active === true,
      taskId: live.codex.taskId ?? null,
      title: live.codex.title ?? '',
      progress: clip(live.codex.progress ?? '', 500),
      thinking: clip(live.codex.thinking ?? '', 12_000),
      tools: Array.isArray(live.codex.tools) ? live.codex.tools.slice(-16) : [],
      updatedAt: live.codex.updatedAt ?? null,
    },
    gemini: {
      active: live.gemini.active === true,
      status: live.gemini.status,
      thinking: clip(live.gemini.thinking ?? '', 12_000),
      text: clip(live.gemini.text ?? '', 6_000),
      tools: Array.isArray(live.gemini.tools) ? live.gemini.tools.slice(-16) : [],
      updatedAt: live.gemini.updatedAt ?? null,
    },
  }
}

function clip(text, max) {
  const value = String(text ?? '')
  if (value.length <= max) return value
  return `${value.slice(0, max)}\n…（内容过长，已截断）`
}

function contentText(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .filter(block => block !== null && typeof block === 'object' && block.type === 'text')
    .map(block => block.text)
    .join('')
}

function contentReasoning(content) {
  if (!Array.isArray(content)) return ''
  return content
    .filter(block => block !== null && typeof block === 'object' && block.type === 'reasoning' && typeof block.text === 'string')
    .map(block => block.text)
    .join('')
}

function markerless(text) {
  return String(text ?? '')
    .replace(/\[WG_INTERNAL[^\]]*\]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function cleanTitle(text) {
  const line = String(text ?? '').split(/\r?\n/).find(item => item.trim() !== '') ?? ''
  const title = line.replace(/\s+/g, ' ').trim()
  return title.length > 64 ? `${title.slice(0, 63)}…` : (title || 'Codex 任务')
}

const TOOL_STREAM_LABELS = {
  read: '读取文件',
  write: '写入文件',
  edit: '编辑文件',
  apply_patch: '应用补丁',
  glob: '搜索文件',
  grep: '搜索内容',
  pwsh: '运行命令',
  bash: '运行命令',
  read_image: '查看图片',
  web_search: '联网搜索',
  web_fetch: '抓取网页',
  skill: '加载技能',
  load_workspace_dependencies: '加载工作区依赖',
  workgroup_dispatch_codex: '交接给 Codex 执行',
  workgroup_ask_gemini: '交接给 Gemini 分析',
}

function summarizeToolCall(name, rawArguments) {
  let args = null
  try { args = JSON.parse(rawArguments) } catch { args = null }
  const arg = (key) => args !== null && typeof args === 'object' && typeof args[key] === 'string' ? args[key] : ''
  if (name === 'pwsh' || name === 'bash') return `运行命令：${clip(arg('command') || arg('script') || rawArguments, 180)}`
  if (name === 'read') return `读取文件：${clip(arg('file_path') || arg('path'), 160)}`
  if (name === 'write') return `写入文件：${clip(arg('file_path') || arg('path'), 160)}`
  if (name === 'edit') return `编辑文件：${clip(arg('file_path') || arg('path'), 160)}`
  if (name === 'apply_patch') return '应用补丁'
  if (name === 'glob' || name === 'grep') return `搜索文件：${clip(arg('pattern') || rawArguments, 160)}`
  if (name === 'web_search') return `联网搜索：${clip(arg('query') || rawArguments, 160)}`
  if (name === 'web_fetch') return `抓取网页：${clip(arg('url') || rawArguments, 160)}`
  if (name === 'read_image') return `查看图片：${clip(arg('file_path') || arg('path'), 160)}`
  if (name === 'skill') return `加载技能：${clip(arg('name') || rawArguments, 120)}`
  if (name === 'load_workspace_dependencies') return '加载工作区依赖'
  if (name === 'workgroup_dispatch_codex') return `交接给 Codex：${clip(arg('title') || arg('task'), 160)}`
  if (name === 'workgroup_ask_gemini') return `交接给 Gemini 分析：${clip(arg('question') || rawArguments, 160)}`
  return TOOL_STREAM_LABELS[name] ?? `调用工具：${name}`
}

function describeError(error, depth = 0) {
  if (error === null || error === undefined || depth > 5) return String(error)
  if (typeof error !== 'object') return String(error)
  const parts = []
  if (error.name) parts.push(`name=${String(error.name)}`)
  if (error.code) parts.push(`code=${String(error.code)}`)
  if (error.status) parts.push(`status=${String(error.status)}`)
  if (error.message) parts.push(`message=${String(error.message).slice(0, 800)}`)
  if (error.failure !== undefined) {
    try { parts.push(`failure=${JSON.stringify(error.failure).slice(0, 800)}`) } catch { /* ignore */ }
  }
  if (error.cause !== undefined && error.cause !== null) {
    parts.push(`cause={${describeError(error.cause, depth + 1)}}`)
  }
  return parts.join(' ') || Object.prototype.toString.call(error)
}

export class WorkgroupEngine {
  constructor(ctx, config = {}) {
    this.ctx = ctx
    this.config = config
    this.disposed = false
    this.stateDir = resolveStateDir(config.stateDir)
    this.stateFile = path.join(this.stateDir, 'state.json')
    this.logDir = path.join(this.stateDir, 'logs')
    this.diagFile = path.join(this.logDir, 'plugin.log')

    const workspace = this.normalizeConfiguredWorkspace(config.workspace)
    const defaultState = createDefaultState({
      workspace,
      roomName: typeof config.roomName === 'string' && config.roomName.trim() !== '' ? config.roomName.trim() : undefined,
      workerPreset: typeof config.leadPreset === 'string' && config.leadPreset.trim() !== '' ? config.leadPreset.trim() : 'standard',
    })
    const loaded = loadState(this.stateFile, defaultState)
    this.state = loaded.state
    this.freshState = loaded.fresh
    if (this.freshState && typeof config.codexExecutable === 'string') {
      this.state.settings.codexExecutable = config.codexExecutable.trim()
    }
    if (this.freshState && typeof config.antigravityExecutable === 'string') {
      this.state.settings.antigravityExecutable = config.antigravityExecutable.trim()
    }
    if (!this.freshState && this.state.room.workspace === '') this.state.room.workspace = workspace

    this.offSessionEvent = null
    this.offAgentError = null
    this.offAssistantStream = null
    this.timer = null
    this.saveTimer = null
    this.workerHandle = null
    this.workerAgent = null
    this.workerPromise = null
    this.workerError = null
    this.workerRetryTimer = null
    this.workerRetryCount = 0
    this.workerToolNames = []
    this.workerPresetId = null
    this.workerQueue = Promise.resolve()
    this.workerTurn = null
    this.workerTurnContext = null
    this.pendingTurnContext = null
    this.running = null
    this.executableInfo = null
    this.executableResolvedAt = 0
    this.executableConfigured = null
    this.pumpScheduled = false
    this.contextImportQueue = Promise.resolve()
    this.codexStateCache = null
    this.geminiQueue = Promise.resolve()
    this.geminiPending = 0
    this.geminiActive = 0
    this.geminiError = null
    this.geminiConfigured = false
    this.geminiApiKeyConfigured = false
    this.geminiKeyChecked = false
    this.geminiRequest = null
    this.antigravityRequest = null
    this.antigravityProbe = null
    this.activeGeminiRun = null
    this.geminiCancelGeneration = 0
    this.localAntigravity = {
      available: false,
      executable: null,
      source: null,
      version: null,
      models: [],
      usage: [],
      usageSummary: '',
      error: null,
      checkedAt: 0,
    }
    this.localProbePromise = null
    this.geminiModels = [...GEMINI_MODELS]
    this.pendingUploads = new Map()
    this.live = emptyLiveState()
    this.lastLiveBump = 0
    this.liveToolSeen = new Set()
    this.switchingSession = false
  }

  normalizeConfiguredWorkspace(workspace) {
    if (typeof workspace === 'string' && workspace.trim() !== '') {
      return path.isAbsolute(workspace) ? path.normalize(workspace) : path.resolve(workspace)
    }
    return process.cwd()
  }

  diag(message) {
    try {
      fs.mkdirSync(this.logDir, { recursive: true })
      fs.appendFileSync(this.diagFile, `[${new Date().toISOString()}] ${String(message)}\n`, 'utf8')
    } catch { /* diagnostics are optional */ }
  }

  bump() {
    this.state.revision = (Number.isFinite(this.state.revision) ? this.state.revision : 0) + 1
  }

  persistNow() {
    try {
      trimState(this.state)
      saveState(this.stateFile, this.state)
    } catch (error) {
      this.diag(`persist failed: ${String(error)}`)
    }
  }

  queueSave() {
    if (this.saveTimer !== null) return
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      this.persistNow()
    }, 250)
  }

  findSession(sessionId) {
    if (typeof sessionId !== 'string' || sessionId === '' || sessionId === this.state.room.id) return null
    return this.state.sessions.find(session => session.id === sessionId) ?? null
  }

  addMessage({ author, kind = 'message', text, meta }, sessionId = null) {
    const target = this.findSession(sessionId)
    const sink = target !== null
      ? { messages: target.messages, nextSeq: target.nextSeq }
      : { messages: this.state.messages, nextSeq: this.state.nextSeq }
    const message = {
      id: `m-${randomUUID()}`,
      seq: sink.nextSeq++,
      author,
      kind,
      text: String(text ?? ''),
      time: nowMs(),
    }
    if (meta !== undefined) message.meta = meta
    sink.messages.push(message)
    // Some callers add system messages while several mutations are in flight;
    // keep the sequence contiguous even when states are trimmed.
    if (sink.messages.length > 600) {
      sink.messages = sink.messages.slice(-600)
    }
    if (target !== null) {
      target.messages = sink.messages
      target.nextSeq = sink.nextSeq
      target.updatedAt = message.time
    } else {
      this.state.messages = sink.messages
      this.state.nextSeq = sink.nextSeq
    }
    this.bump()
    return message
  }

  addSystemStatus(text, taskId, sessionId = null) {
    return this.addMessage({
      author: 'system', kind: 'status', text,
      ...(taskId === undefined ? {} : { meta: { taskId } }),
    }, sessionId)
  }

  addSystemError(text, taskId, sessionId = null) {
    return this.addMessage({
      author: 'system', kind: 'error', text,
      ...(taskId === undefined ? {} : { meta: { taskId } }),
    }, sessionId)
  }

  touchLive(force = false) {
    const now = nowMs()
    if (!force && now - this.lastLiveBump < 120) return
    this.lastLiveBump = now
    this.bump()
  }

  resetLive() {
    this.live = emptyLiveState()
    this.syncLiveForActiveSession()
    this.touchLive(true)
  }

  geminiLiveStart() {
    this.live.gemini = { active: true, status: 'thinking', thinking: '', text: '', tools: [], updatedAt: nowMs() }
    this.touchLive(true)
  }

  geminiLiveDelta(delta) {
    if (delta === null || delta === undefined || typeof delta !== 'object') return
    if (!this.live.gemini.active) return
    const text = typeof delta.text === 'string' ? delta.text : ''
    if (delta.kind === 'thought' && text !== '') {
      this.live.gemini.thinking = clip(`${this.live.gemini.thinking}${text}`, 12_000)
      this.live.gemini.status = 'thinking'
    } else if (delta.kind === 'text' && text !== '') {
      this.live.gemini.text = clip(`${this.live.gemini.text}${text}`, 6_000)
      this.live.gemini.status = 'speaking'
    } else if (delta.kind === 'tool' && text !== '') {
      if (!Array.isArray(this.live.gemini.tools)) this.live.gemini.tools = []
      this.live.gemini.tools.push(clip(text, 220))
      if (this.live.gemini.tools.length > 16) this.live.gemini.tools.shift()
      this.live.gemini.status = 'tool'
    } else if (delta.kind === 'status' && text !== '') {
      this.live.gemini.status = text
    } else {
      return
    }
    this.live.gemini.updatedAt = nowMs()
    this.touchLive()
  }

  geminiLiveEnd() {
    this.live.gemini = { active: false, status: 'idle', thinking: '', text: '', tools: [], updatedAt: nowMs() }
    this.touchLive(true)
  }

  syncLiveForActiveSession() {
    const running = this.running === null ? null : this.findTask(this.running.taskId)
    if (running !== null && running !== undefined && running.sessionId === this.state.room.id) {
      this.live.codex = {
        active: true,
        taskId: running.id,
        title: running.title,
        progress: running.progress ?? '',
        thinking: '',
        tools: Array.isArray(running.processLog) ? running.processLog.slice(-16) : [],
        updatedAt: nowMs(),
      }
    }
  }

  sessionSummaries() {
    const activeId = this.state.room.id
    const summarize = (id, name, room, messages, contexts, updatedAt, active) => {
      const related = this.state.tasks.filter(task => task.sessionId === id)
      const running = related.some(task => task.status === 'running')
      const waiting = related.some(task => task.status === 'waiting_quota')
      const queued = related.some(task => task.status === 'queued')
      const lastMessage = messages.length > 0 ? messages[messages.length - 1].time : 0
      const lastTask = related.reduce((latest, task) => Math.max(latest, task.finishedAt ?? task.startedAt ?? task.createdAt ?? 0), 0)
      return {
        id,
        name,
        active,
        workspace: room.workspace,
        createdAt: room.createdAt,
        updatedAt: Math.max(Number.isFinite(updatedAt) ? updatedAt : 0, lastMessage, lastTask),
        messageCount: messages.length,
        contextCount: contexts.length,
        running,
        queued,
        waiting,
        status: running ? 'working' : waiting ? 'waiting' : queued ? 'queued' : 'idle',
        workerActive: active && this.workerAgent?.status === 'running',
      }
    }
    const rows = [summarize(activeId, this.state.room.name, this.state.room, this.state.messages, this.state.contexts, null, true)]
    for (const session of this.state.sessions) {
      rows.push(summarize(session.id, session.name, session.room, session.messages, session.contexts, session.updatedAt, false))
    }
    return rows.sort((a, b) => Number(b.active) - Number(a.active) || (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
  }

  snapshotActiveSession() {
    const room = { ...this.state.room }
    const messages = this.state.messages
    const contexts = this.state.contexts
    const lastMessage = messages.length > 0 ? messages[messages.length - 1].time : 0
    const lastTask = this.state.tasks
      .filter(task => task.sessionId === room.id)
      .reduce((latest, task) => Math.max(latest, task.finishedAt ?? task.startedAt ?? task.createdAt ?? 0), 0)
    return {
      id: room.id,
      name: room.name,
      room,
      messages,
      contexts,
      nextSeq: this.state.nextSeq,
      createdAt: room.createdAt,
      updatedAt: Math.max(lastMessage, lastTask, room.createdAt ?? 0),
    }
  }

  sessionSwitchBusyReason() {
    if (this.switchingSession) return '正在切换会话，请稍候'
    if (this.workerAgent?.status === 'running' || this.workerTurn !== null) return 'DeepSeek 领队正在处理消息，等这一轮结束后再切换会话'
    if (this.geminiActive > 0 || this.geminiPending > 0) return 'Gemini 正在分析，等它结束后再切换会话'
    return null
  }

  async releaseLeadWorkerForSwitch() {
    if (this.workerRetryTimer !== null) { clearTimeout(this.workerRetryTimer); this.workerRetryTimer = null }
    if (this.workerPromise !== null) {
      try { await this.workerPromise } catch { /* startup failure is handled by normal retry */ }
    }
    await this.workerQueue.catch(() => {})
    if (this.workerAgent?.status === 'running' || this.workerTurn !== null) {
      throw new WorkgroupError('workgroup/busy', 'DeepSeek 领队正在处理消息，等这一轮结束后再切换会话')
    }
    const handle = this.workerHandle
    this.workerHandle = null
    this.workerAgent = null
    this.workerPromise = null
    this.workerTurn = null
    this.workerTurnContext = null
    this.pendingTurnContext = null
    this.workerToolNames = []
    this.workerPresetId = null
    this.workerError = null
    this.workerRetryCount = 0
    this.workerQueue = Promise.resolve()
    if (handle !== null) {
      try { await handle.dispose() } catch (error) { this.diag(`lead worker dispose on session switch failed: ${String(error)}`) }
    }
  }

  applySessionSnapshot(session) {
    this.state.room = { ...session.room, id: session.id, name: session.name }
    this.state.messages = Array.isArray(session.messages) ? session.messages : []
    this.state.contexts = Array.isArray(session.contexts) ? session.contexts : []
    this.state.nextSeq = Math.max(1, Number.isFinite(session.nextSeq) ? session.nextSeq : 1, ...this.state.messages.map(message => message.seq + 1))
  }

  async createSession(args = {}) {
    if (this.switchingSession) throw new WorkgroupError('workgroup/busy', '正在切换会话，请稍候')
    const reason = this.sessionSwitchBusyReason()
    if (reason !== null) throw new WorkgroupError('workgroup/busy', reason)
    this.switchingSession = true
    try {
      await this.releaseLeadWorkerForSwitch()
      this.state.sessions.unshift(this.snapshotActiveSession())
      const number = Number.isFinite(this.state.nextSessionNumber) ? this.state.nextSessionNumber : 1
      this.state.nextSessionNumber = number + 1
      const id = `conv-${number}`
      const requested = typeof args.name === 'string' ? args.name.trim() : ''
      const name = requested === '' ? `新会话 ${number}` : requested.slice(0, 60)
      const now = nowMs()
      this.state.room = {
        id,
        name,
        workspace: this.state.sessions[0].room.workspace,
        workerSessionId: null,
        workerPreset: this.state.sessions[0].room.workerPreset ?? null,
        createdAt: now,
      }
      this.state.messages = []
      this.state.contexts = []
      this.state.nextSeq = 1
      this.pendingUploads.clear()
      this.resetLive()
      this.bump()
      this.persistNow()
      this.startWorkerWithRetry()
      this.diag(`created session ${id} (${name})`)
      return this.publicState()
    } finally {
      this.switchingSession = false
    }
  }

  async switchSession(sessionId) {
    const id = typeof sessionId === 'string' ? sessionId.trim() : ''
    if (id === '') throw new WorkgroupError('workgroup/session-invalid', '缺少会话编号')
    if (id === this.state.room.id) return this.publicState()
    if (this.switchingSession) throw new WorkgroupError('workgroup/busy', '正在切换会话，请稍候')
    const targetIndex = this.state.sessions.findIndex(session => session.id === id)
    if (targetIndex === -1) throw new WorkgroupError('workgroup/not-found', '找不到这个会话')
    const reason = this.sessionSwitchBusyReason()
    if (reason !== null) throw new WorkgroupError('workgroup/busy', reason)
    this.switchingSession = true
    try {
      await this.releaseLeadWorkerForSwitch()
      const target = this.state.sessions[targetIndex]
      const snapshot = this.snapshotActiveSession()
      const remaining = this.state.sessions.filter(session => session.id !== target.id)
      remaining.unshift(snapshot)
      // Keep newest first; active is always top-level, not in the snapshot list.
      remaining.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
      this.state.sessions = remaining
      this.applySessionSnapshot(target)
      this.pendingUploads.clear()
      this.resetLive()
      this.bump()
      this.persistNow()
      this.startWorkerWithRetry()
      this.resumePendingForActiveSession()
      this.schedulePump()
      this.diag(`switched session to ${id} (${target.name})`)
      return this.publicState()
    } finally {
      this.switchingSession = false
    }
  }

  renameSession(name, sessionId = null) {
    const value = typeof name === 'string' ? name.trim() : ''
    if (value === '') throw new WorkgroupError('workgroup/session-invalid', '会话名称不能为空')
    const nextName = value.slice(0, 60)
    const id = typeof sessionId === 'string' && sessionId !== '' ? sessionId : this.state.room.id
    if (id === this.state.room.id) {
      this.state.room.name = nextName
    } else {
      const session = this.state.sessions.find(item => item.id === id)
      if (session === undefined) throw new WorkgroupError('workgroup/not-found', '找不到这个会话')
      session.name = nextName
      session.room.name = nextName
      session.updatedAt = Math.max(session.updatedAt ?? 0, nowMs())
    }
    this.bump()
    this.persistNow()
    return this.publicState()
  }

  async deleteSession(sessionId = null) {
    const id = typeof sessionId === 'string' && sessionId !== '' ? sessionId : this.state.room.id
    const isActive = id === this.state.room.id
    const session = isActive ? null : this.state.sessions.find(item => item.id === id)
    if (!isActive && session === undefined) throw new WorkgroupError('workgroup/not-found', '找不到这个会话')
    const activeTasks = this.state.tasks.filter(task => task.sessionId === id && ACTIVE_TASK_STATUSES.has(task.status))
    if (activeTasks.length > 0) throw new WorkgroupError('workgroup/busy', '这个会话还有排队/运行/等待额度的任务，暂不能删除')
    if (isActive) {
      const reason = this.sessionSwitchBusyReason()
      if (reason !== null) throw new WorkgroupError('workgroup/busy', reason)
    }
    this.switchingSession = true
    try {
      if (isActive) await this.releaseLeadWorkerForSwitch()
      // Terminal task history for the deleted conversation is removed.
      this.state.tasks = this.state.tasks.filter(task => task.sessionId !== id)
      if (!isActive) {
        this.state.sessions = this.state.sessions.filter(item => item.id !== id)
        this.bump()
        this.persistNow()
        return this.publicState()
      }
      const next = this.state.sessions[0]
      this.state.sessions = this.state.sessions.slice(1)
      if (next !== undefined) {
        this.applySessionSnapshot(next)
      } else {
        const number = Number.isFinite(this.state.nextSessionNumber) ? this.state.nextSessionNumber : 1
        this.state.nextSessionNumber = number + 1
        this.state.room = {
          id: `conv-${number}`,
          name: `新会话 ${number}`,
          workspace: this.state.room.workspace,
          workerSessionId: null,
          workerPreset: this.state.room.workerPreset ?? null,
          createdAt: nowMs(),
        }
        this.state.messages = []
        this.state.contexts = []
        this.state.nextSeq = 1
      }
      this.pendingUploads.clear()
      this.resetLive()
      this.bump()
      this.persistNow()
      this.startWorkerWithRetry()
      this.resumePendingForActiveSession()
      this.schedulePump()
      return this.publicState()
    } finally {
      this.switchingSession = false
    }
  }

  resumePendingForActiveSession() {
    const activeId = this.state.room.id
    const autoReview = this.state.settings.autoReview
    let changed = false
    if (!autoReview) {
      for (const task of this.state.tasks) {
        if (task.sessionId !== activeId) continue
        if (task.autoReviewPending || task.timeoutNoticePending) {
          task.autoReviewPending = false
          task.timeoutNoticePending = false
          changed = true
        }
      }
      if (changed) this.persistNow()
      return
    }
    const pendingReviews = this.state.tasks
      .filter(task => task.sessionId === activeId && task.autoReviewPending === true && task.status === 'done' && task.kind !== 'handoff')
      .slice(-4)
    for (const task of pendingReviews) {
      task.autoReviewPending = false
      task.autoReviewRequestedAt = nowMs()
      this.forceReviewText(task, { finalText: task.result ?? '', durationMs: task.durationMs ?? 0 }, task.round, this.state.settings.maxAutoReviewRounds)
      changed = true
      this.diag(`resumed deferred auto-review for ${task.id}`)
    }
    const pendingNotices = this.state.tasks
      .filter(task => task.sessionId === activeId && task.timeoutNoticePending === true && task.kind !== 'handoff')
      .slice(-4)
    for (const task of pendingNotices) {
      task.timeoutNoticePending = false
      const prompt = buildTimeoutPrompt({
        task,
        errorText: task.error ?? 'Codex 运行超时',
        workspace: this.state.room.workspace,
        quotaLine: this.quotaLine(),
        taskSummary: this.taskSummary(),
        contexts: this.state.contexts,
        logPath: task.logPath,
        durationMs: task.durationMs ?? 0,
      })
      this.enqueueWorkerWake(prompt)
      changed = true
      this.diag(`resumed deferred timeout notice for ${task.id}`)
    }
    if (changed) this.persistNow()
  }

  quotaActive(now = nowMs()) {
    return Number.isFinite(this.state.quota.limitedUntil) && this.state.quota.limitedUntil > now
  }

  quotaLine(now = nowMs(), autoResume = this.state.settings.autoResume) {
    return describeCodexAvailability(this.state.quota, now, formatQuotaTime, autoResume)
  }

  leadExplicitSelection() {
    const settings = this.state.settings
    if (settings.leadProvider === '' || settings.leadModel === '') return null
    return {
      provider: settings.leadProvider,
      model: settings.leadModel,
      ...(settings.leadReasoningEffort === '' ? {} : { reasoningEffort: settings.leadReasoningEffort }),
    }
  }

  defaultLeadSelection() {
    const selection = this.ctx.agentDefaultModel.currentSelection()
    return {
      provider: selection.provider,
      model: selection.model,
      ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: selection.reasoningEffort }),
    }
  }

  currentLeadSelection() {
    try {
      const current = this.workerAgent?.model?.current?.()
      if (current !== undefined && current !== null
        && typeof current.provider === 'string' && current.provider !== ''
        && typeof current.model === 'string' && current.model !== '') {
        return {
          provider: current.provider,
          model: current.model,
          ...(typeof current.reasoningEffort === 'string' && current.reasoningEffort !== ''
            ? { reasoningEffort: current.reasoningEffort }
            : {}),
        }
      }
    } catch { /* fall through to stored/default selection */ }
    return this.leadExplicitSelection() ?? this.defaultLeadSelection()
  }

  clearLeadModelSettings() {
    const settings = this.state.settings
    settings.leadProvider = ''
    settings.leadModel = ''
    settings.leadReasoningEffort = ''
    this.bump()
    this.persistNow()
  }

  codexState(force = false) {
    const settings = this.state.settings
    const key = `${settings.codexModel}\u0000${settings.codexReasoningEffort}`
    const now = nowMs()
    if (!force && this.codexStateCache !== null
      && this.codexStateCache.key === key
      && now - this.codexStateCache.at < 15_000) {
      return this.codexStateCache.value
    }
    const value = resolveCodexState({
      codexHome: this.config.codexHome,
      explicitModel: settings.codexModel,
      explicitEffort: settings.codexReasoningEffort,
    })
    this.codexStateCache = { at: now, key, value }
    return value
  }

  taskSummary() {
    const active = this.state.tasks
      .filter(task => task.sessionId === this.state.room.id && ACTIVE_TASK_STATUSES.has(task.status))
      .slice(-4)
    if (active.length === 0) return ''
    return active.map(task => {
      const num = task.id.replace(/^task-/, '')
      if (task.status === 'running') return `#${num} Codex 正在处理「${task.title}」`
      if (task.status === 'waiting_quota') return `#${num} 等额度「${task.title}」`
      return `#${num} 排队「${task.title}」`
    }).join('；')
  }

  async ensureExecutableForRun(force = false) {
    let info = await this.resolveExecutable(force)
    if (info.path && !fs.existsSync(info.path)) info = await this.resolveExecutable(true)
    if (!info.path) throw new WorkgroupError('workgroup/codex-missing', info.error || '找不到 Codex 可执行文件')
    return info.path
  }

  async resolveExecutable(force = false) {
    const configured = (this.state.settings.codexExecutable || this.config.codexExecutable || '').trim()
    const now = nowMs()
    if (!force && this.executableInfo !== null
      && this.executableConfigured === configured
      && now - this.executableResolvedAt < EXECUTABLE_TTL_MS) {
      return this.executableInfo
    }
    let info
    try {
      info = await resolveCodexExecutable(configured)
    } catch (error) {
      info = { path: null, source: 'error', error: String(error) }
    }
    this.executableInfo = info
    this.executableResolvedAt = now
    this.executableConfigured = configured
    this.diag(`codex executable resolved: ${info.path ?? '(missing)'} source=${info.source}${info.error ? ` error=${info.error}` : ''}`)
    return info
  }

  start() {
    if (this.offSessionEvent === null) {
      this.offSessionEvent = this.ctx.on('session/event', (session, event) => this.onSessionEvent(session, event))
    }
    if (this.offAgentError === null) {
      this.offAgentError = this.ctx.on('agent/error', ({ agent, error }) => {
        if (this.workerAgent !== null && agent.id === this.workerAgent.id) {
          this.diag(`worker agent error: ${describeError(error)}`)
        }
      })
    }
    if (this.offAssistantStream === null) {
      this.offAssistantStream = this.ctx.on('agent/assistant-stream', (payload) => this.onAssistantStream(payload))
    }
    if (this.timer === null) {
      this.timer = setInterval(() => {
        try { this.tick() } catch (error) { this.diag(`tick failed: ${String(error)}`) }
      }, 10_000)
    }
    // A process crash or plugin reload can leave a task marked running even
    // though no child exists in this process. Requeue it instead of dropping it.
    let recovered = false
    for (const task of this.state.tasks) {
      if (task.status === 'running') {
        task.status = 'queued'
        task.progress = ''
        task.resumeAt = null
        task.processLog = Array.isArray(task.processLog) ? task.processLog : []
        task.processLog.push('上次运行被中断，恢复后自动继续。')
        recovered = true
      }
    }
    if (recovered) this.bump()
    if (this.freshState) {
      this.bump()
      this.persistNow()
      this.diag(`fresh workgroup state at ${this.stateFile} workspace=${this.state.room.workspace}`)
    } else if (recovered) {
      this.persistNow()
    }
    void this.resolveExecutable(false).catch(() => {})
    void this.refreshGeminiAvailability().catch((error) => this.diag(`gemini availability refresh failed: ${this.errorText(error)}`))
    this.startWorkerWithRetry()
    this.tick()
    this.schedulePump()
  }

  async dispose() {
    if (this.disposed) return
    this.disposed = true
    if (this.offSessionEvent !== null) {
      try { this.offSessionEvent() } catch { /* already detached */ }
      this.offSessionEvent = null
    }
    if (this.offAgentError !== null) {
      try { this.offAgentError() } catch { /* already detached */ }
      this.offAgentError = null
    }
    if (this.offAssistantStream !== null) {
      try { this.offAssistantStream() } catch { /* already detached */ }
      this.offAssistantStream = null
    }
    if (this.timer !== null) { clearInterval(this.timer); this.timer = null }
    if (this.saveTimer !== null) { clearTimeout(this.saveTimer); this.saveTimer = null }
    if (this.workerRetryTimer !== null) { clearTimeout(this.workerRetryTimer); this.workerRetryTimer = null }
    const running = this.running
    if (running !== null) {
      // A graceful shutdown should not burn a retry attempt or lose the task.
      const task = this.findTask(running.taskId)
      if (task !== undefined && task.status === 'running') {
        task.status = 'queued'
        task.progress = ''
        task.resumeAt = null
        task.processLog.push('应用退出导致运行中断，下次启动自动续跑。')
      }
      this.running = null
      try { running.controller.abort() } catch { /* ignore */ }
    }
    if (this.activeGeminiRun !== null) {
      const activeGemini = this.activeGeminiRun
      this.activeGeminiRun = null
      try { activeGemini.controller.abort() } catch { /* ignore */ }
    }
    this.geminiCancelGeneration += 1
    this.persistNow()
    const handle = this.workerHandle
    this.workerHandle = null
    this.workerAgent = null
    if (handle !== null) {
      try { await handle.dispose() } catch (error) { this.diag(`worker dispose failed: ${String(error)}`) }
    }
  }

  errorText(error) {
    if (error instanceof Error) return error.message || error.name
    return String(error)
  }

  findTask(id) {
    return this.state.tasks.find(task => task.id === id)
  }

  findMessage(id) {
    return this.state.messages.find(message => message.id === id)
  }

  isMessageRecalled(messageId) {
    if (typeof messageId !== 'string' || messageId === '') return false
    const message = this.findMessage(messageId)
    return message === undefined || message.recalled === true
  }

  async resolveGeminiKey() {
    if (typeof this.config.geminiApiKey === 'string' && this.config.geminiApiKey.trim() !== '') {
      return this.config.geminiApiKey.trim()
    }
    const credentials = this.ctx.get?.('credentials')
    if (credentials !== undefined) {
      try {
        const hit = await credentials.resolve(GEMINI_KEY_REF)
        if (hit !== undefined && typeof hit.value === 'string' && hit.value.trim() !== '') return hit.value.trim()
      } catch (error) {
        this.diag(`gemini credential resolve failed: ${this.errorText(error)}`)
      }
    }
    const env = process.env.GEMINI_API_KEY
    return typeof env === 'string' && env.trim() !== '' ? env.trim() : null
  }

  configuredAntigravityPath() {
    return (this.state.settings.antigravityExecutable || this.config.antigravityExecutable || '').trim()
  }

  async ensureAntigravityProbe(force = false, includeUsage = false) {
    const now = nowMs()
    if (!force && this.localAntigravity.checkedAt > 0 && now - this.localAntigravity.checkedAt < 60_000
      && (!includeUsage || this.localAntigravity.usageSummary !== '' || !this.localAntigravity.available)) {
      return this.localAntigravity
    }
    if (this.localProbePromise !== null) return this.localProbePromise
    const configuredPath = this.configuredAntigravityPath()
    const runProbe = async () => {
      let snapshot
      try {
        if (typeof this.antigravityProbe === 'function') {
          snapshot = await this.antigravityProbe({ force, configuredPath, includeUsage })
        } else if (this.config.disableLocalAntigravity === true) {
          snapshot = {
            available: false, executable: null, source: 'disabled', version: null,
            models: [], usage: [], usageSummary: '', error: '已禁用本机 Antigravity 探测',
          }
        } else {
          snapshot = await probeAntigravity({ configuredPath, includeUsage })
        }
      } catch (error) {
        snapshot = {
          available: false, executable: null, source: 'error', version: null,
          models: [], usage: [], usageSummary: '', error: this.errorText(error),
        }
      }
      this.localAntigravity = {
        available: snapshot?.available === true,
        executable: snapshot?.executable ?? null,
        source: snapshot?.source ?? null,
        version: snapshot?.version ?? null,
        models: Array.isArray(snapshot?.models) ? snapshot.models : [],
        usage: Array.isArray(snapshot?.usage) ? snapshot.usage : [],
        usageSummary: typeof snapshot?.usageSummary === 'string' ? snapshot.usageSummary : '',
        error: typeof snapshot?.error === 'string' && snapshot.error !== '' ? snapshot.error : null,
        checkedAt: nowMs(),
      }
      return this.localAntigravity
    }
    this.localProbePromise = runProbe().finally(() => { this.localProbePromise = null })
    return this.localProbePromise
  }

  isLocalGeminiModel(modelId = this.geminiModel()) {
    return typeof modelId === 'string' && modelId.trim().startsWith(ANTIGRAVITY_MODEL_PREFIX)
  }

  findGeminiModelDescriptor(modelId = this.geminiModel()) {
    const id = typeof modelId === 'string' ? modelId.trim() : ''
    if (id === '') return null
    if (id.startsWith(ANTIGRAVITY_MODEL_PREFIX)) {
      return this.localAntigravity.models.find(item => item.id === id) ?? null
    }
    return this.geminiModels.find(item => item.id === id) ?? null
  }

  computeGeminiConfigured() {
    const selected = this.geminiModel()
    if (selected.startsWith(ANTIGRAVITY_MODEL_PREFIX)) {
      if (typeof this.antigravityRequest === 'function') return true
      return this.localAntigravity.available === true
        && this.localAntigravity.models.some(item => item.id === selected)
    }
    if (typeof this.geminiRequest === 'function') return this.geminiConfigured || this.geminiApiKeyConfigured
    return this.geminiApiKeyConfigured
  }

  syncGeminiConfiguredState() {
    const next = this.computeGeminiConfigured()
    const changed = this.geminiConfigured !== next
    this.geminiConfigured = next
    if (next && (this.geminiError === '未配置 Gemini API Key' || /尚未配置/.test(String(this.geminiError ?? '')))) {
      this.geminiError = null
    }
    return changed
  }

  async refreshGeminiAvailability(options = {}) {
    const key = await this.resolveGeminiKey()
    this.geminiApiKeyConfigured = key !== null
    this.geminiKeyChecked = true
    const forceLocal = options?.forceLocal === true
    const needsAutoUpgradeProbe = !this.freshState
      && this.state.settings.antigravityMigrated !== true
      && this.state.settings.geminiModel === DEFAULT_GEMINI_MODEL
      && this.config.disableLocalAntigravity !== true
    if (forceLocal || this.isLocalGeminiModel() || options?.probeLocal === true || needsAutoUpgradeProbe) {
      await this.ensureAntigravityProbe(forceLocal, options?.includeUsage === true)
    } else if (this.localAntigravity.checkedAt === 0 && typeof this.antigravityProbe === 'function') {
      await this.ensureAntigravityProbe(false, false)
    }
    let migrated = false
    if (needsAutoUpgradeProbe && this.localAntigravity.available) {
      const preferred = this.localAntigravity.models.find(item => item.id === DEFAULT_ANTIGRAVITY_MODEL)
        ?? this.localAntigravity.models[0]
      if (preferred !== undefined) {
        this.state.settings.geminiModel = preferred.id
        this.state.settings.antigravityMigrated = true
        this.geminiError = null
        migrated = true
        this.diag(`auto-migrated existing state geminiModel to local Antigravity: ${preferred.id}`)
      }
    }
    const changed = this.syncGeminiConfiguredState() || migrated
    if (changed) {
      this.bump()
      this.persistNow()
      this.diag(`gemini availability: ${this.geminiConfigured ? 'configured' : 'not configured'} (model=${this.geminiModel()})`)
    }
    return this.geminiConfigured
  }

  geminiModel() {
    const selected = typeof this.state.settings.geminiModel === 'string' ? this.state.settings.geminiModel.trim() : ''
    return selected !== '' ? selected : DEFAULT_GEMINI_MODEL
  }

  geminiMember() {
    const model = this.geminiModel()
    const isLocal = this.isLocalGeminiModel(model)
    const info = this.findGeminiModelDescriptor(model)
    const configured = isLocal
      ? (typeof this.antigravityRequest === 'function'
        ? this.geminiConfigured !== false
        : (this.localAntigravity.available && this.localAntigravity.models.some(item => item.id === model)))
      : (this.geminiConfigured || this.geminiApiKeyConfigured)
    const effectiveError = isLocal && !configured && this.geminiError === null
      ? this.localAntigravity.error
      : this.geminiError
    const status = this.geminiActive > 0
      ? 'working'
      : !configured
        ? 'unconfigured'
        : effectiveError !== null
          ? 'error'
          : 'idle'
    return {
      status,
      role: 'analyst',
      provider: isLocal ? 'antigravity' : 'gemini-api',
      backend: isLocal ? 'antigravity' : 'api',
      configured,
      apiConfigured: this.geminiApiKeyConfigured || (!isLocal && this.geminiConfigured),
      localAvailable: this.localAntigravity.available,
      localVersion: this.localAntigravity.version,
      localError: this.localAntigravity.error,
      localUsageSummary: this.localAntigravity.usageSummary,
      model,
      modelName: info?.name ?? model,
      family: info?.family ?? 'gemini',
      badge: info?.badge ?? (isLocal ? '本机' : 'API'),
      queued: this.geminiPending,
      error: effectiveError,
      capabilities: ['image', 'video', 'audio', 'pdf', 'long-context', 'second-opinion'],
    }
  }

  geminiLine() {
    const member = this.geminiMember()
    return describeGeminiAvailability({
      configured: member.configured,
      provider: member.provider,
      model: member.model,
      modelName: member.modelName,
      status: member.status,
      queued: member.queued,
      error: member.error,
    })
  }

  async setGeminiKey(apiKey) {
    const key = typeof apiKey === 'string' ? apiKey.trim() : ''
    if (key === '') throw new WorkgroupError('workgroup/gemini-key', 'Gemini API Key 不能为空')
    if (key.length > 512) throw new WorkgroupError('workgroup/gemini-key', 'Gemini API Key 过长')
    const credentials = this.ctx.get?.('credentials')
    if (credentials === undefined) throw new WorkgroupError('workgroup/gemini-key', 'DSH 凭据服务不可用，无法保存 Gemini Key')
    await credentials.set(GEMINI_KEY_REF, key)
    await this.refreshGeminiAvailability()
    this.geminiError = null
    this.bump()
    this.persistNow()
    this.diag('gemini API key stored in DSH credentials')
    return this.publicState()
  }

  async clearGeminiKey() {
    const credentials = this.ctx.get?.('credentials')
    if (credentials !== undefined) {
      try { await credentials.unset(GEMINI_KEY_REF) } catch (error) { this.diag(`gemini credential unset failed: ${this.errorText(error)}`) }
    }
    await this.refreshGeminiAvailability()
    this.geminiError = null
    this.bump()
    this.persistNow()
    return this.publicState()
  }

  cancelGemini() {
    if (this.geminiActive === 0 && this.geminiPending === 0 && this.activeGeminiRun === null) {
      throw new WorkgroupError('workgroup/not-cancellable', '当前没有正在运行或排队的 Gemini 分析任务')
    }
    this.geminiCancelGeneration += 1
    if (this.activeGeminiRun !== null) {
      try { this.activeGeminiRun.controller.abort() } catch { /* ignore */ }
    }
    this.geminiLiveEnd()
    this.addSystemStatus('已取消当前 Gemini 分析任务。')
    this.bump()
    this.persistNow()
    return this.publicState()
  }

  async registerUpload(stream, { name, mime } = {}) {
    const meta = await saveUpload({
      workspace: this.state.room.workspace,
      stream,
      name,
      mime,
    })
    this.pendingUploads.set(meta.id, meta)
    return publicAttachment(meta)
  }

  resolveAttachmentIds(ids) {
    const list = Array.isArray(ids) ? ids : []
    if (list.length > 8) throw new WorkgroupError('workgroup/attachments', '一条消息最多附带 8 个文件')
    const metas = []
    for (const raw of list) {
      const id = typeof raw === 'string' ? raw.trim() : ''
      const meta = id === '' ? undefined : this.pendingUploads.get(id)
      if (meta === undefined) throw new WorkgroupError('workgroup/attachments', '附件不存在或已过期，请重新拖入文件')
      metas.push(meta)
    }
    const unique = []
    const seen = new Set()
    for (const meta of metas) {
      if (seen.has(meta.id)) continue
      seen.add(meta.id)
      unique.push(meta)
    }
    return unique
  }

  findAttachment(id) {
    const target = typeof id === 'string' ? id.trim() : ''
    if (target === '') return null
    for (let index = this.state.messages.length - 1; index >= 0; index -= 1) {
      const message = this.state.messages[index]
      const list = message.meta && Array.isArray(message.meta.attachments) ? message.meta.attachments : []
      const hit = list.find(item => item !== null && typeof item === 'object' && item.id === target)
      if (hit !== undefined) return hit
    }
    return null
  }

  async openAttachment(id) {
    const meta = this.findAttachment(id)
    if (meta === null) throw new WorkgroupError('workgroup/not-found', '找不到这个附件')
    const workspace = this.state.room.workspace
    const absolute = resolveUploadPath(workspace, meta.relPath)
    const stat = await fs.promises.lstat(absolute)
    if (!stat.isFile() || stat.isSymbolicLink()) throw new WorkgroupError('workgroup/not-found', '附件不存在')
    return { meta, path: absolute, stat }
  }

  geminiAttachmentPayloads(attachments) {
    const workspace = this.state.room.workspace
    return (Array.isArray(attachments) ? attachments : []).map((item) => {
      const absolute = resolveUploadPath(workspace, item.relPath)
      return {
        id: item.id,
        name: item.name,
        kind: item.kind,
        mime: item.mime,
        size: item.size,
        path: absolute,
      }
    })
  }

  async executeGemini({ system, prompt, attachments = [], model, timeoutMs = 180_000, signal, onDelta, onSpawn }) {
    const selectedModel = typeof model === 'string' && model.trim() !== '' ? model.trim() : this.geminiModel()
    if (selectedModel.startsWith(ANTIGRAVITY_MODEL_PREFIX)) {
      if (!isAntigravityModelId(selectedModel)) {
        throw new WorkgroupError('workgroup/model-invalid', `本机 Antigravity 模型名不合法：${selectedModel}`)
      }
      const workspace = this.state.room.workspace
      if (typeof this.antigravityRequest === 'function') {
        const res = await this.antigravityRequest({
          system, prompt, attachments, model: selectedModel, workspace, timeoutMs, signal,
          ...(typeof onDelta === 'function' ? { onDelta } : {}),
        })
        return { provider: 'antigravity', model: selectedModel, ...res }
      }
      if (this.localAntigravity.checkedAt === 0 || !this.localAntigravity.available) {
        await this.ensureAntigravityProbe(false, false)
      }
      if (!this.localAntigravity.available || this.localAntigravity.executable === null) {
        throw new WorkgroupError(
          'workgroup/antigravity-unavailable',
          this.localAntigravity.error || '本机 Antigravity 不可用；请确认已安装并登录 Antigravity，或在「模型与思考」中切回 Gemini API 模型。',
        )
      }
      if (!this.localAntigravity.models.some(item => item.id === selectedModel)) {
        await this.ensureAntigravityProbe(true, false)
        if (!this.localAntigravity.models.some(item => item.id === selectedModel)) {
          throw new WorkgroupError(
            'workgroup/model-unavailable',
            `本机 Antigravity 当前账号未提供模型 ${selectedModel}；请在「模型与思考」中刷新并切换其他模型（系统不会自动回退到 Gemini API）。`,
          )
        }
      }
      return await runAntigravity({
        executable: this.localAntigravity.executable,
        configuredPath: this.configuredAntigravityPath(),
        model: selectedModel,
        system,
        prompt,
        attachments,
        workspace,
        timeoutMs,
        signal,
        onDelta,
        onSpawn,
      })
    }

    if (selectedModel.includes(':')) {
      throw new WorkgroupError('workgroup/model-invalid', `未识别的 Gemini 模型前缀：${selectedModel}`)
    }
    if (typeof this.geminiRequest === 'function') {
      const res = await this.geminiRequest({
        system, prompt, attachments, model: selectedModel, timeoutMs, signal,
        ...(typeof onDelta === 'function' ? { stream: true, onDelta } : {}),
      })
      return { provider: 'gemini-api', ...res }
    }
    const apiKey = await this.resolveGeminiKey()
    if (apiKey === null) {
      throw new WorkgroupError(
        'workgroup/gemini-key',
        '当前选中的是 Gemini API 模型，但尚未配置 API Key；请在「模型与思考」中切换到「本机 · Antigravity」模型，或填写 Gemini API Key。',
      )
    }
    const result = await generateGemini({
      apiKey,
      model: selectedModel,
      system,
      prompt,
      attachments,
      proxyUrl: resolveSystemProxy(),
      timeoutMs,
      signal,
      ...(typeof onDelta === 'function' ? { stream: true, onDelta } : {}),
    })
    return { provider: 'gemini-api', ...result }
  }

  enqueueGeminiTask(work) {
    this.geminiPending += 1
    this.bump()
    const run = async () => {
      this.geminiPending = Math.max(0, this.geminiPending - 1)
      this.geminiActive += 1
      this.bump()
      try {
        return await work()
      } finally {
        this.geminiActive = Math.max(0, this.geminiActive - 1)
        this.bump()
      }
    }
    const result = this.geminiQueue.then(run, run)
    this.geminiQueue = result.catch(() => {})
    return result
  }

  async waitForGeminiIdle() {
    await this.geminiQueue.catch(() => {})
  }

  latestUserAttachments() {
    for (let index = this.state.messages.length - 1; index >= 0; index -= 1) {
      const message = this.state.messages[index]
      if (message.author !== 'user' || message.recalled === true) continue
      const list = message.meta && Array.isArray(message.meta.attachments) ? message.meta.attachments : []
      if (list.length > 0) return list
    }
    return []
  }

  updateWorkerAgentToolsChecks() {
    if (this.workerAgent === null) return
    try {
      this.workerToolNames = this.ctx.tools.getAll(this.workerAgent).map(tool => tool.name).sort()
    } catch (error) {
      this.workerToolNames = []
      this.diag(`could not read worker tools: ${String(error)}`)
    }
  }

  async ensureWorker() {
    if (this.disposed) throw new WorkgroupError('workgroup/disposed', '工作组已关闭')
    if (this.workerAgent !== null && this.ctx.agents.get(this.workerAgent.id) === this.workerAgent) {
      return this.workerAgent
    }
    if (this.workerPromise !== null) return this.workerPromise
    this.workerPromise = this.openWorker()
      .catch((error) => {
        this.workerError = this.errorText(error)
        this.diag(`worker open failed: ${this.workerError}`)
        throw error
      })
      .finally(() => { this.workerPromise = null })
    return this.workerPromise
  }

  /**
   * The Host can activate this plugin before the Agent presets have finished
   * mounting their tool rows. A worker opened at that instant would inherit no
   * read/write/pwsh tools, so keep retrying with a short backoff instead of
   * leaving the room permanently broken after a DSH restart.
   */
  startWorkerWithRetry() {
    if (this.disposed) return
    this.ensureWorker().then(() => {
      this.workerRetryCount = 0
      this.workerError = null
    }).catch((error) => {
      this.workerRetryCount += 1
      const message = this.errorText(error)
      this.diag(`lead worker start attempt ${this.workerRetryCount} failed: ${message}`)
      if (this.workerRetryCount >= 3) this.workerError = message
      this.scheduleWorkerRetry()
    })
  }

  scheduleWorkerRetry() {
    if (this.disposed || this.workerRetryTimer !== null) return
    const delays = [1500, 3000, 6000, 12000, 30000, 60000]
    const index = Math.min(Math.max(this.workerRetryCount, 1) - 1, delays.length - 1)
    this.workerRetryTimer = setTimeout(() => {
      this.workerRetryTimer = null
      this.startWorkerWithRetry()
    }, delays[index])
  }

  async openWorker() {
    const presets = this.ctx.get('agentPresets')
    const wantedPreset = this.state.room.workerPreset
      || (typeof this.config.leadPreset === 'string' && this.config.leadPreset.trim() !== '' ? this.config.leadPreset.trim() : 'standard')
    let presetId = null
    if (presets !== undefined) {
      const resolved = await presets.resolve(wantedPreset)
      presetId = resolved.id
    }
    this.workerPresetId = presetId
    if (presetId !== null && this.state.room.workerPreset !== presetId) {
      this.state.room.workerPreset = presetId
      this.bump()
    }

    const setup = async (agentCtx) => {
      if (presets !== undefined && presetId !== null) await presets.mount(agentCtx, presetId)
      agentCtx.tools.register(createDispatchTool(this))
      agentCtx.tools.register(createAskGeminiTool(this))
      agentCtx.tools.restrict({ allow: LEAD_ALLOWED_TOOLS })
      agentCtx.systemPrompt.section({
        name: 'workgroup:lead-role',
        order: 9000,
        interpolate: false,
        text: LEAD_ROLE_PROMPT,
      })
    }
    let initialLead = this.leadExplicitSelection()
    if (initialLead !== null) {
      const llm = this.ctx.get('llm')
      try {
        if (llm === undefined) throw new Error('DSH LLM 服务不可用')
        await llm.resolveCallConfig(initialLead)
      } catch (error) {
        this.diag(`stored lead model selection unavailable; using DSH default: ${this.errorText(error)}`)
        this.clearLeadModelSettings()
        initialLead = null
      }
    }
    const selection = () => initialLead ?? this.ctx.agentDefaultModel.currentSelection()
    const agentOptions = {
      get provider() { return selection().provider },
      get model() { return selection().model },
      get reasoningEffort() { return selection().reasoningEffort },
    }

    let sessionId = this.state.room.workerSessionId
    const persistence = this.ctx.get('sessionPersistence')
    let exists = false
    if (typeof sessionId === 'string' && sessionId !== '' && persistence !== undefined) {
      try { exists = (await persistence.stat(sessionId)) !== undefined } catch { exists = false }
    } else if (typeof sessionId === 'string' && sessionId !== '') {
      exists = true
    }
    if (!exists && typeof sessionId === 'string' && sessionId !== '') {
      this.diag(`stored worker session ${sessionId} no longer exists; creating a new lead session`)
      sessionId = null
    }
    if (sessionId === null || sessionId === undefined || sessionId === '') {
      sessionId = `session-${randomUUID()}`
      this.state.room.workerSessionId = sessionId
      this.bump()
      this.persistNow()
    }

    const live = this.ctx.agents.get(sessionId)
    if (live !== undefined && this.workerAgent !== live) {
      throw new Error(`工作组领队会话 ${sessionId} 已被占用，无法重复启动`)
    }

    let handle
    try {
      if (exists) {
        handle = await this.ctx.agents.resume({
          resumeSessionId: sessionId,
          agentOptions,
          setup,
        })
      } else {
        handle = await this.ctx.agents.create({
          sessionId,
          meta: {
            cwd: this.state.room.workspace,
            ...(presetId === null ? {} : { agentPreset: presetId }),
          },
          agentOptions,
          setup,
        })
      }
    } catch (error) {
      if (exists && /failed validation|cannot be resumed|unidentified message|lacks an identified message/i.test(this.errorText(error))) {
        this.diag(`stored worker session ${sessionId} is not resumable; creating a fresh lead session: ${this.errorText(error)}`)
        this.state.room.workerSessionId = null
        sessionId = null
        this.bump()
        this.persistNow()
        return await this.openWorker()
      }
      if (!exists) {
        this.state.room.workerSessionId = null
        this.bump()
        this.persistNow()
      }
      throw error
    }
    if (this.disposed) {
      try { await handle.dispose() } catch { /* ignore */ }
      throw new WorkgroupError('workgroup/disposed', '工作组已关闭')
    }
    this.workerHandle = handle
    this.workerAgent = handle.agent
    if (initialLead !== null) {
      try {
        this.workerAgent.model.select(initialLead)
      } catch (error) {
        this.diag(`lead model selection apply failed: ${String(error)}`)
      }
    }
    this.workerError = null
    this.workerRetryCount = 0
    if (this.workerRetryTimer !== null) {
      clearTimeout(this.workerRetryTimer)
      this.workerRetryTimer = null
    }
    this.workerTurn = null
    this.workerTurnContext = null
    this.pendingTurnContext = null
    // Keep the hidden orchestration conversation clearly named if it appears
    // in the Session list, and pin it so the title provider stops spending
    // model calls on it.
    try {
      const titles = this.ctx.get('sessionTitle')
      const current = titles?.get?.(this.workerAgent.session)
      if (titles !== undefined && current?.source?.kind !== 'user') {
        const roomName = this.state.room.name === 'Codex 工作组' ? '' : ` · ${this.state.room.name}`
        titles.rename(this.workerAgent.session, `Codex 工作组领队${roomName}`)
      }
    } catch (error) {
      this.diag(`worker title pin skipped: ${String(error)}`)
    }
    this.updateWorkerAgentToolsChecks()
    const unexpected = this.workerToolNames.filter(name => name !== 'workgroup_dispatch_codex' && name !== 'workgroup_ask_gemini' && !LEAD_ALLOWED_TOOLS.includes(name))
    if (unexpected.length > 0) {
      this.diag(`lead tool restriction did not take effect; unexpected tools: ${unexpected.join(', ')}`)
      this.workerAgent = null
      this.workerHandle = null
      await handle.dispose().catch(() => {})
      throw new WorkgroupError('workgroup/tool-isolation', `工作组领队的工具隔离未生效，已停止启动（${unexpected.join(', ')}）`)
    }
    this.diag(`lead worker ready: ${this.workerAgent.id} tools=${this.workerToolNames.join(',')}`)
    this.bump()
    this.persistNow()
    return this.workerAgent
  }

  onAssistantStream(payload) {
    const worker = this.workerAgent
    const agent = payload?.agent
    const frame = payload?.frame
    if (worker === null || agent === undefined || agent === null || agent.id !== worker.id || frame === undefined || frame === null) return
    if (this.disposed) return
    try {
      if (!this.live.deepseek.active) {
        this.live.deepseek = {
          active: true, status: 'thinking', thinking: '', text: '', tools: [],
          turn: frame.turn ?? null, step: frame.step ?? null, updatedAt: nowMs(),
        }
      }
      const live = this.live.deepseek
      if (frame.type === 'start') {
        live.status = 'thinking'
        live.text = ''
        live.turn = frame.turn ?? live.turn
        live.step = frame.step ?? live.step
        live.attemptId = frame.attemptId ?? null
        live.updatedAt = nowMs()
        this.touchLive(true)
        return
      }
      if (frame.type === 'chunk') {
        const chunk = frame.chunk ?? {}
        if (chunk.type === 'reasoning-delta' && typeof chunk.text === 'string' && chunk.text !== '') {
          live.thinking += chunk.text
          if (this.workerTurn !== null) this.workerTurn.thinking = (this.workerTurn.thinking ?? '') + chunk.text
          live.status = 'thinking'
        } else if (chunk.type === 'text-delta' && typeof chunk.text === 'string' && chunk.text !== '') {
          live.text += chunk.text
          live.status = 'speaking'
        } else if (chunk.type === 'tool-call-delta') {
          live.status = 'tool'
          const name = typeof chunk.name === 'string' && chunk.name !== '' ? chunk.name : ''
          const id = typeof chunk.id === 'string' ? chunk.id : ''
          if (name !== '' && id !== '' && !this.liveToolSeen.has(id)) {
            this.liveToolSeen.add(id)
            const label = TOOL_STREAM_LABELS[name] ?? `调用工具：${name}`
            live.tools.push(label)
            if (live.tools.length > 16) live.tools.shift()
          }
        } else if (chunk.type === 'block-start') {
          if (chunk.blockType === 'tool-call') live.status = 'tool'
          else if (chunk.blockType === 'text') live.status = 'speaking'
          else if (chunk.blockType === 'reasoning') live.status = 'thinking'
        }
        live.updatedAt = nowMs()
        this.touchLive()
        return
      }
      if (frame.type === 'end') {
        live.updatedAt = nowMs()
        this.touchLive(true)
      }
    } catch (error) {
      this.diag(`assistant stream handling failed: ${String(error)}`)
    }
  }

  onSessionEvent(session, event) {
    const worker = this.workerAgent
    if (worker === null || session === null || session.id !== worker.id) return
    try {
      if (event.type === 'turn/start') {
        this.liveToolSeen = new Set()
        this.workerTurn = { number: event.data.turn, text: '', thinking: '', tools: [], startedAt: nowMs() }
        this.live.deepseek = {
          active: true,
          status: 'thinking',
          thinking: '',
          text: '',
          tools: [],
          turn: event.data.turn,
          updatedAt: nowMs(),
        }
        this.touchLive(true)
        this.workerTurnContext = null
        this.workerError = null
        return
      }
      if (event.type === 'user/message') {
        const text = contentText(event.data?.content)
        const marker = parseWakeMarker(text)
        if (marker !== null) this.workerTurnContext = marker
        return
      }
      if (event.type === 'assistant/message') {
        const content = event.data?.message?.content
        const reasoning = contentReasoning(content)
        if (reasoning !== '') {
          if (this.workerTurn === null) this.workerTurn = { number: event.data?.turn, text: '', thinking: '', tools: [], startedAt: nowMs() }
          if (this.workerTurn.thinking.trim() === '') this.workerTurn.thinking = reasoning
        }
        const text = contentText(content)
        if (text.trim() !== '') {
          if (this.workerTurn === null) this.workerTurn = { number: event.data?.turn, text: '', thinking: '', tools: [], startedAt: nowMs() }
          this.workerTurn.text = text
        }
        return
      }
      if (event.type === 'tool/call') {
        if (this.workerTurn === null) this.workerTurn = { number: event.data?.turn, text: '', thinking: '', tools: [], startedAt: nowMs() }
        const summary = summarizeToolCall(String(event.data?.name ?? 'tool'), String(event.data?.arguments ?? ''))
        this.workerTurn.tools.push(summary)
        if (this.workerTurn.tools.length > 60) this.workerTurn.tools.shift()
        if (this.live.deepseek.active) {
          this.live.deepseek.tools.push(summary)
          if (this.live.deepseek.tools.length > 16) this.live.deepseek.tools.shift()
          this.live.deepseek.status = 'tool'
          this.live.deepseek.updatedAt = nowMs()
          this.touchLive()
        }
        return
      }
      if (event.type === 'turn/end') {
        const turn = this.workerTurn
        const context = this.workerTurnContext
        if (turn !== null && turn.thinking.trim() === '' && this.live.deepseek.active) {
          turn.thinking = this.live.deepseek.thinking
        }
        this.workerTurn = null
        this.workerTurnContext = null
        this.live.deepseek = { active: false, status: 'idle', thinking: '', text: '', tools: [], updatedAt: nowMs() }
        this.touchLive(true)
        if (this.disposed) return
        this.completeWorkerTurn(turn, context, event.data?.reason)
      }
    } catch (error) {
      this.diag(`session event handling failed (${event?.type}): ${String(error)}`)
    }
  }

  completeWorkerTurn(turn, context, reason) {
    const raw = turn?.text ?? ''
    const text = markerless(raw)
    const tools = Array.isArray(turn?.tools) ? turn.tools : []
    const thinking = typeof turn?.thinking === 'string' ? turn.thinking.trim() : ''
    if (text !== '') {
      const meta = {}
      if (tools.length > 0) meta.process = tools.slice(-24)
      if (thinking !== '') meta.thinking = clip(thinking, 12_000)
      if (context?.kind === 'review' && context.taskId) meta.reviewTaskId = context.taskId
      this.addMessage({
        author: 'deepseek',
        kind: 'message',
        text: clip(text, MAX_CHAT_TEXT),
        meta: Object.keys(meta).length > 0 ? meta : undefined,
      })
    } else if (reason?.kind === 'error') {
      const detail = reason?.error?.message ?? '模型请求失败'
      this.workerError = clip(detail, 300)
      this.addSystemError(`DeepSeek 领队处理失败：${clip(detail, 1200)}`)
    } else if (tools.length > 0 && reason?.kind === 'completed') {
      this.addSystemStatus('DeepSeek 领队完成了操作，但没有生成文字汇报。')
    } else if (reason?.kind === 'aborted' && !this.disposed) {
      this.addSystemStatus('DeepSeek 领队本轮任务被中止。')
    }
    this.persistNow()
  }

  enqueueWorkerWake(prompt, sourceMessageId = null) {
    if (this.disposed) return
    const task = async () => {
      if (this.isMessageRecalled(sourceMessageId)) return
      const agent = await this.ensureWorker()
      if (this.disposed) return
      if (this.isMessageRecalled(sourceMessageId)) return
      await agent.followup({
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text: prompt }],
        source: { kind: 'user' },
      })
    }
    this.workerQueue = this.workerQueue
      .then(task, task)
      .catch((error) => {
        if (this.disposed) return
        const message = this.errorText(error)
        this.workerError = message
        this.diag(`worker wake failed: ${message}`)
        this.workerRetryCount += 1
        this.scheduleWorkerRetry()
        const text = `DeepSeek 领队启动或唤醒失败：${clip(message, 1200)}`
        const last = this.state.messages[this.state.messages.length - 1]
        if (last === undefined || last.text !== text) {
          this.addSystemError(text)
          this.persistNow()
        }
      })
  }

  async sendUserMessage(text, via = 'window', options = {}) {
    const raw = typeof text === 'string' ? text.trim() : ''
    const attachmentIds = Array.isArray(options?.attachments) ? options.attachments : []
    if (raw === '' && attachmentIds.length === 0) throw new WorkgroupError('workgroup/empty', '消息不能为空')
    if (raw.length > MAX_RPC_TEXT) throw new WorkgroupError('workgroup/too-long', `消息过长（上限 ${MAX_RPC_TEXT} 字符）`)
    if (!this.geminiKeyChecked && this.geminiConfigured === false) {
      // Keep the legacy send path synchronous for callers/tests that rely on
      // the message/task existing immediately; availability is refreshed in
      // the background and on explicit key/config changes.
      void this.refreshGeminiAvailability().catch((error) => this.diag(`gemini availability refresh failed: ${this.errorText(error)}`))
    }
    const attachments = this.resolveAttachmentIds(attachmentIds)
    const meta = { via }
    if (attachments.length > 0) meta.attachments = attachments.map(publicAttachment)
    const userMessage = this.addMessage({ author: 'user', kind: 'message', text: raw, meta })
    for (const attachment of attachments) this.pendingUploads.delete(attachment.id)
    const codexMentioned = /@codex\b/i.test(raw)
    const geminiMentioned = /@gemini\b/i.test(raw)
    const leadMentioned = /@(deepseek|lead)\b/i.test(raw)
    const mentions = [
      ...(leadMentioned ? ['deepseek'] : []),
      ...(codexMentioned ? ['codex'] : []),
      ...(geminiMentioned ? ['gemini'] : []),
    ]
    const mediaKinds = new Set(['image', 'video', 'audio', 'pdf'])
    const hasMedia = attachments.some(item => mediaKinds.has(item.kind))

    if (codexMentioned && !leadMentioned && !geminiMentioned) {
      const clean = raw.replace(/@codex\b/gi, ' ').replace(/^[\s，。,.!?！？:：;；]+/, '').trim()
      let body = clean
      if (body === '' && attachments.length > 0) body = `请查看用户随消息附带的 ${attachments.length} 个附件并处理。`
      if (body === '') {
        this.addSystemStatus('请在 @codex 后面写上要交给它的任务内容，或同时附带文件。')
        this.persistNow()
        return this.publicState()
      }
      if (attachments.length > 0) body = `${body}\n\n${attachmentPromptLines(attachments, this.state.room.workspace).join('\n')}`
      const task = this.createCodexTask({
        body,
        title: cleanTitle(clean || attachments.map(item => item.name).join('、') || body),
        source: 'user',
        round: 0,
        rootTaskId: null,
      })
      userMessage.meta.taskId = task.id
      this.addSystemStatus(`已直接交给 Codex：任务 #${task.id.replace(/^task-/, '')}「${task.title}」`, task.id)
      this.persistNow()
      this.schedulePump()
      return this.publicState()
    }

    if (geminiMentioned && !leadMentioned && !codexMentioned) {
      const clean = raw.replace(/@gemini\b/gi, ' ').replace(/^[\s，。,.!?！？:：;；]+/, '').trim()
      if (clean === '' && attachments.length === 0) {
        this.addSystemStatus('请在 @gemini 后面写上问题，或同时附带图片/视频/文件。')
        this.persistNow()
        return this.publicState()
      }
      if (this.isLocalGeminiModel() && this.localAntigravity.checkedAt === 0 && typeof this.antigravityRequest !== 'function') {
        await this.refreshGeminiAvailability({ forceLocal: true })
      }
      const member = this.geminiMember()
      if (!member.configured) {
        const errHint = this.isLocalGeminiModel()
          ? (member.error || '本机 Antigravity 当前不可用。请确认已安装并登录 Antigravity，或在「模型与思考」中切换模型。')
          : 'Gemini API 尚未配置密钥。请在右侧「模型与思考」中切换到「本机 · Antigravity」模型（无需 API Key），或设置 Gemini API Key。'
        this.addSystemError(errHint)
        this.persistNow()
        return this.publicState()
      }
      this.startGeminiDirect({ userMessage, text: clean, attachments })
      this.persistNow()
      return this.publicState()
    }

    // All unmentioned messages (including messages with images/PDFs/files) and
    // multi-mention messages go to the DeepSeek lead first so the lead decides
    // which single model is best suited (self, Codex, or Gemini/Antigravity) and
    // avoids running two models on the same task. Only fall back directly to
    // Gemini when the lead itself is in an error state and media was attached.
    if (mentions.length === 0 && hasMedia && this.workerError !== null && this.geminiMember().configured) {
      this.startGeminiDirect({ userMessage, text: raw, attachments })
      this.persistNow()
      return this.publicState()
    }

    const prompt = buildUserWakePrompt({
      text: raw,
      workspace: this.state.room.workspace,
      quotaLine: this.quotaLine(),
      geminiLine: this.geminiLine(),
      taskSummary: this.taskSummary(),
      bothMentioned: codexMentioned && leadMentioned,
      mentions,
      attachments: attachments.map(publicAttachment),
      contexts: this.state.contexts,
    })
    this.enqueueWorkerWake(prompt, userMessage.id)
    this.diag(`user message received (${userMessage.id})${mentions.length > 1 ? ` mentions=${mentions.join('+')}` : ''}${attachments.length > 0 ? ` attachments=${attachments.length}` : ''}`)
    this.persistNow()
    return this.publicState()
  }

  buildGeminiReplyMeta(result, extra = {}) {
    const modelId = result.model ?? this.geminiModel()
    const info = this.findGeminiModelDescriptor(modelId)
    const provider = result.provider ?? (this.isLocalGeminiModel(modelId) ? 'antigravity' : 'gemini-api')
    const processList = Array.isArray(result.process) ? result.process.filter(Boolean).slice(-24) : []
    return {
      model: modelId,
      ...(info?.name ? { modelName: info.name } : {}),
      provider,
      durationMs: result.durationMs ?? null,
      ...extra,
      ...(typeof result.thinking === 'string' && result.thinking.trim() !== '' ? { thinking: clip(result.thinking, 12_000) } : {}),
      ...(processList.length > 0 ? { process: processList } : {}),
    }
  }

  startGeminiDirect({ userMessage, text, attachments = [] }) {
    this.geminiError = null
    const sourceId = userMessage.id
    const workspace = this.state.room.workspace
    const generation = this.geminiCancelGeneration
    const task = this.enqueueGeminiTask(async () => {
      if (this.disposed || this.geminiCancelGeneration !== generation || this.isMessageRecalled(sourceId)) return
      const controller = new AbortController()
      const runRecord = { controller, sourceMessageId: sourceId, child: null }
      this.activeGeminiRun = runRecord
      this.geminiLiveStart()
      try {
        const localAntigravity = this.isLocalGeminiModel()
        const prompt = buildGeminiUserPrompt({
          text,
          workspace,
          attachments: attachments.map(publicAttachment),
          contexts: this.state.contexts,
          localAntigravity,
        })
        const result = await this.executeGemini({
          system: GEMINI_ROLE_PROMPT,
          prompt,
          attachments: this.geminiAttachmentPayloads(attachments),
          timeoutMs: 240_000,
          signal: controller.signal,
          onSpawn: (child) => { runRecord.child = child },
          onDelta: (delta) => this.geminiLiveDelta(delta),
        })
        if (this.disposed || this.geminiCancelGeneration !== generation || this.isMessageRecalled(sourceId)) return
        this.geminiError = null
        const reply = this.addMessage({
          author: 'gemini',
          kind: 'message',
          text: result.text,
          meta: this.buildGeminiReplyMeta(result, { source: 'direct', userMessageId: sourceId }),
        })
        this.diag(`gemini replied (${reply.id}) model=${result.model ?? this.geminiModel()} provider=${result.provider ?? 'unknown'}`)
      } catch (error) {
        if (this.disposed || controller.signal.aborted || this.geminiCancelGeneration !== generation || this.isMessageRecalled(sourceId)) return
        this.geminiError = clip(this.errorText(error), 2_000)
        this.addSystemError(`Gemini 分析失败：${this.geminiError}`)
        this.diag(`gemini direct failed: ${this.errorText(error)}`)
      } finally {
        if (this.activeGeminiRun === runRecord) this.activeGeminiRun = null
        this.geminiLiveEnd()
        this.persistNow()
      }
    })
    task.catch(() => {})
    return task
  }

  startGeminiHandoff(entry, { parallelLead = false } = {}) {
    this.geminiError = null
    const workspace = this.state.room.workspace
    const generation = this.geminiCancelGeneration
    const task = this.enqueueGeminiTask(async () => {
      if (this.disposed || this.geminiCancelGeneration !== generation) return
      const controller = new AbortController()
      const runRecord = { controller, sourceMessageId: null, child: null }
      this.activeGeminiRun = runRecord
      this.geminiLiveStart()
      try {
        const localAntigravity = this.isLocalGeminiModel()
        let transcript = ''
        try { transcript = await fs.promises.readFile(entry.transcriptPath, 'utf8') } catch { transcript = '' }
        const prompt = buildGeminiContextHandoffPrompt({
          context: entry,
          contexts: this.state.contexts.filter(item => item.id !== entry.id),
          workspace,
          transcript,
          parallelLead,
          localAntigravity,
        })
        const result = await this.executeGemini({
          system: GEMINI_ROLE_PROMPT,
          prompt,
          attachments: [],
          timeoutMs: 300_000,
          signal: controller.signal,
          onSpawn: (child) => { runRecord.child = child },
          onDelta: (delta) => this.geminiLiveDelta(delta),
        })
        if (this.disposed || this.geminiCancelGeneration !== generation) return
        this.geminiError = null
        this.addMessage({
          author: 'gemini',
          kind: 'message',
          text: result.text,
          meta: this.buildGeminiReplyMeta(result, { contextId: entry.id, handoff: true }),
        })
        this.diag(`gemini handoff replied for context ${entry.id}`)
      } catch (error) {
        if (this.disposed || controller.signal.aborted || this.geminiCancelGeneration !== generation) return
        this.geminiError = clip(this.errorText(error), 2_000)
        this.addSystemError(`Gemini 历史对话交接失败：${this.geminiError}`)
        this.diag(`gemini handoff failed: ${this.errorText(error)}`)
      } finally {
        if (this.activeGeminiRun === runRecord) this.activeGeminiRun = null
        this.geminiLiveEnd()
        this.persistNow()
      }
    })
    task.catch(() => {})
    return task
  }

  attachmentsByIds(ids) {
    const list = Array.isArray(ids) ? ids : []
    const result = []
    for (const raw of list) {
      const id = typeof raw === 'string' ? raw.trim() : ''
      if (id === '') continue
      const meta = this.findAttachment(id)
      if (meta === null) throw new WorkgroupError('workgroup/attachments', `找不到附件 ${id}`)
      if (!result.some(item => item.id === id)) result.push(meta)
    }
    return result
  }

  async askGeminiFromLead({ question, attachmentIds } = {}) {
    const text = typeof question === 'string' ? question.trim() : ''
    if (text === '') throw new WorkgroupError('workgroup/empty', '请给 Gemini 一个具体问题')
    if (this.isLocalGeminiModel()) {
      if (this.localAntigravity.checkedAt === 0 && typeof this.antigravityRequest !== 'function') {
        await this.refreshGeminiAvailability({ forceLocal: true })
      }
    } else if (!this.geminiKeyChecked && this.geminiConfigured === false) {
      await this.refreshGeminiAvailability()
    }
    const member = this.geminiMember()
    if (!member.configured) {
      throw new WorkgroupError(
        this.isLocalGeminiModel() ? 'workgroup/antigravity-unavailable' : 'workgroup/gemini-key',
        this.isLocalGeminiModel()
          ? (member.error || '本机 Antigravity 当前不可用，请检查登录状态或切换模型')
          : '当前 Gemini API 模型尚未配置 API Key（可在右侧切换为本机 Antigravity 模型或配置密钥）',
      )
    }
    const attachments = Array.isArray(attachmentIds) && attachmentIds.length > 0
      ? this.attachmentsByIds(attachmentIds)
      : this.latestUserAttachments()
    const workspace = this.state.room.workspace
    const localAntigravity = this.isLocalGeminiModel()
    const prompt = buildGeminiAskPrompt({
      question: text,
      workspace,
      attachments: attachments.map(publicAttachment),
      contexts: this.state.contexts,
      localAntigravity,
    })
    const generation = this.geminiCancelGeneration
    try {
      const result = await this.enqueueGeminiTask(async () => {
        if (this.disposed || this.geminiCancelGeneration !== generation) {
          throw new WorkgroupError('workgroup/cancelled', 'Gemini 分析任务已取消')
        }
        const controller = new AbortController()
        const runRecord = { controller, sourceMessageId: null, child: null }
        this.activeGeminiRun = runRecord
        this.geminiLiveStart()
        try {
          const answer = await this.executeGemini({
            system: GEMINI_ROLE_PROMPT,
            prompt,
            attachments: this.geminiAttachmentPayloads(attachments),
            timeoutMs: 240_000,
            signal: controller.signal,
            onSpawn: (child) => { runRecord.child = child },
            onDelta: (delta) => this.geminiLiveDelta(delta),
          })
          this.geminiError = null
          this.addMessage({
            author: 'gemini',
            kind: 'message',
            text: answer.text,
            meta: this.buildGeminiReplyMeta(answer, {
              askedByLead: true,
              ...(attachments.length > 0 ? { attachments: attachments.map(publicAttachment) } : {}),
            }),
          })
          return answer
        } finally {
          if (this.activeGeminiRun === runRecord) this.activeGeminiRun = null
          this.geminiLiveEnd()
        }
      })
      this.persistNow()
      return result
    } catch (error) {
      const message = this.errorText(error)
      if (!/已取消/.test(message)) {
        this.geminiError = clip(message, 2_000)
        this.addSystemError(`Gemini 分析失败：${this.geminiError}`)
        this.persistNow()
      }
      throw new WorkgroupError('workgroup/gemini-failed', `Gemini 分析失败：${clip(message, 800)}`)
    }
  }

  /**
   * Build the DeepSeek-driven continuous-work view for a review prompt.
   * The chain is rooted at the first task; follow-up tasks share its
   * rootTaskId. Wall-clock time includes lead reviews and any quota pause.
   */
  reviewContinuousInfo(task) {
    if (this.state.settings.continuousMode !== true || task.kind === 'handoff') return null
    const rootId = task.rootTaskId ?? task.id
    const root = this.findTask(rootId) ?? task
    const startedAt = Number.isFinite(root.startedAt)
      ? root.startedAt
      : (Number.isFinite(root.createdAt) ? root.createdAt : nowMs())
    const elapsedMs = Math.max(0, nowMs() - startedAt)
    const effort = this.codexState().current.reasoningEffort ?? ''
    return {
      enabled: true,
      rootTask: root,
      rootId,
      isRoot: root.id === task.id,
      startedAt,
      elapsedMs,
      minMs: this.state.settings.continuousMinMs,
      maxMs: this.state.settings.continuousMaxMs,
      maxRounds: CONTINUOUS_MAX_ROUNDS,
      minLabel: formatCodexDuration(this.state.settings.continuousMinMs),
      maxLabel: formatCodexDuration(this.state.settings.continuousMaxMs),
      codexEffort: effort === '' ? 'Max' : effortLabel(effort),
    }
  }

  forceReviewText(task, result, round, maxRounds) {
    const prompt = buildReviewPrompt({
      task, result: result.finalText ?? '', workspace: this.state.room.workspace, quotaLine: this.quotaLine(),
      geminiLine: this.geminiLine(),
      round, maxRounds, durationMs: result.durationMs ?? (Date.now() - (task.startedAt ?? Date.now())),
      contexts: this.state.contexts,
      continuous: this.reviewContinuousInfo(task),
    })
    this.enqueueWorkerWake(prompt)
  }

  createCodexTask({ body, title, source, round, rootTaskId, parentTaskId, originalRequest, roundNote, contextId, kind, sandboxMode }) {
    const taskId = `task-${this.state.nextTaskNumber++}`
    const now = nowMs()
    const limited = this.quotaActive(now)
    const task = {
      id: taskId,
      title: cleanTitle(title || body),
      body: String(body),
      source,
      sessionId: this.state.room.id,
      parentTaskId: parentTaskId ?? null,
      rootTaskId: rootTaskId ?? taskId,
      round: Number.isFinite(round) ? round : 0,
      status: limited ? 'waiting_quota' : 'queued',
      createdAt: now,
      startedAt: null,
      finishedAt: null,
      durationMs: null,
      attempts: 0,
      resumeAt: limited ? this.state.quota.limitedUntil : null,
      error: null,
      progress: '',
      processLog: [],
      logPath: null,
      result: null,
      threadId: null,
      originalRequest: originalRequest ?? null,
      roundNote: roundNote ?? null,
      contextId: contextId ?? null,
      kind: kind === 'handoff' ? 'handoff' : 'task',
      sandboxMode: typeof sandboxMode === 'string' && sandboxMode !== '' ? sandboxMode : null,
      autoReviewRequestedAt: null,
    }
    this.state.tasks.push(task)
    this.bump()
    return task
  }

  dispatchFromLead({ task, title }) {
    const body = typeof task === 'string' ? task.trim() : ''
    if (body === '') throw new WorkgroupError('workgroup/empty-task', '派给 Codex 的任务不能为空')
    if (body.length > MAX_RPC_TEXT) throw new WorkgroupError('workgroup/too-long', '派给 Codex 的任务过长')
    const maxRounds = this.state.settings.maxAutoReviewRounds
    const continuous = this.state.settings.continuousMode === true
    const context = this.workerTurnContext
    let round = 0
    let rootTaskId = null
    let parentTaskId = null
    let roundNote = ''
    if (context?.kind === 'review' && context.taskId) {
      const parent = this.findTask(context.taskId)
      const rootTaskIdForChain = parent?.rootTaskId ?? context.taskId
      const parentRound = Number.isFinite(context.round) ? context.round : 0
      if (continuous) {
        const root = this.findTask(rootTaskIdForChain) ?? parent
        const startedAt = Number.isFinite(root?.startedAt)
          ? root.startedAt
          : (Number.isFinite(root?.createdAt) ? root.createdAt : nowMs())
        const elapsedMs = Math.max(0, nowMs() - startedAt)
        if (elapsedMs >= this.state.settings.continuousMaxMs) {
          throw new WorkgroupError(
            'workgroup/review-limit',
            `持续任务已运行约 ${Math.max(1, Math.round(elapsedMs / 60_000))} 分钟，达到单次连续任务上限（${formatCodexDuration(this.state.settings.continuousMaxMs)}）；不要再派新任务，请给出最终审查结论、已完成内容和剩余待办。`,
          )
        }
        if (parentRound >= CONTINUOUS_MAX_ROUNDS) {
          throw new WorkgroupError(
            'workgroup/review-limit',
            `持续任务已到达 ${CONTINUOUS_MAX_ROUNDS} 轮跟进安全上限；不要再派新任务，请给出最终审查结论和用户下一步。`,
          )
        }
      } else if (parentRound >= maxRounds) {
        throw new WorkgroupError(
          'workgroup/review-limit',
          `自动复查已到达上限（${maxRounds} 轮），不要再派新的修复任务；请直接给出最终审查结论和用户下一步。`,
        )
      }
      round = parentRound + 1
      parentTaskId = context.taskId
      rootTaskId = rootTaskIdForChain
      roundNote = continuous
        ? `这是持续工作模式的第 ${round} 轮跟进任务（根任务 #${rootTaskIdForChain.replace(/^task-/, '')}）。请对照根任务总目标，聚焦本子任务并完成可验收的成果；领队会继续判断下一步。`
        : `这是领队在自动审查后安排的修复/跟进任务（第 ${round} 轮），请针对审查发现继续处理。`
    } else if (context?.kind === 'review' && !context.taskId) {
      rootTaskId = null
    }
    const resolvedTitle = typeof title === 'string' && title.trim() !== '' ? title.trim() : cleanTitle(body)
    const duplicate = this.state.tasks.find(existing => existing.sessionId === this.state.room.id
      && ACTIVE_TASK_STATUSES.has(existing.status)
      && existing.cancelRequested !== true
      && existing.body.trim() === body)
    if (duplicate !== undefined) {
      return `任务 #${duplicate.id.replace(/^task-/, '')}「${duplicate.title}」已在 Codex 队列或运行中，无需重复派单；为避免浪费时间，请勿再让其他模型重复执行该任务。`
    }
    const created = this.createCodexTask({
      body,
      title: resolvedTitle,
      source: 'lead',
      round,
      rootTaskId,
      parentTaskId,
      roundNote,
    })
    this.addSystemStatus(`已交给 Codex：任务 #${created.id.replace(/^task-/, '')}「${created.title}」`, created.id)
    this.persistNow()
    this.schedulePump()
    const auto = this.state.settings.autoResume
    if (created.status === 'waiting_quota') {
      const until = formatQuotaTime(created.resumeAt ?? this.state.quota.limitedUntil, nowMs())
      return `已把任务 #${created.id.replace(/^task-/, '')} 排入 Codex 队列。Codex 当前额度受限，预计 ${until} 恢复${auto ? '后自动继续' : ''}；完成后系统会自动唤醒你审查，你无需等待，也请勿再把同一任务同时交给其他模型。`
    }
    return `已交给 Codex（任务 #${created.id.replace(/^task-/, '')}）。完成后系统会自动唤醒你审查，你不需要等待；为避免两个模型同时干同一件任务浪费时间，请勿再把同一任务交给 Gemini 或自己重复修改。`
  }

  async setWorkspace(workspace) {
    if (typeof workspace !== 'string' || workspace.trim() === '') {
      throw new WorkgroupError('workgroup/invalid-workspace', '工作目录不能为空')
    }
    const target = path.isAbsolute(workspace.trim()) ? path.normalize(workspace.trim()) : path.resolve(workspace.trim())
    let stat
    try { stat = fs.statSync(target) } catch { stat = null }
    if (stat === null || !stat.isDirectory()) {
      throw new WorkgroupError('workgroup/invalid-workspace', `工作目录不存在或不是文件夹：${target}`)
    }
    if (this.running !== null || this.workerAgent?.status === 'running' || this.geminiActive > 0 || this.geminiPending > 0) {
      throw new WorkgroupError('workgroup/busy', '工作组正在处理任务，请等待当前任务结束后再更换目录')
    }
    const active = this.state.tasks.filter(task => ACTIVE_TASK_STATUSES.has(task.status))
    if (active.length > 0) {
      throw new WorkgroupError('workgroup/busy', '还有排队或等待中的 Codex 任务，请先取消它们再更换目录')
    }
    const previous = this.state.room.workspace
    if (target === previous) return this.publicState()
    this.state.room.workspace = target
    if (this.workerAgent !== null) {
      try {
        const controller = new AbortController()
        await this.ctx.workingDirectory.set(this.workerAgent, target, controller.signal)
      } catch (error) {
        this.state.room.workspace = previous
        throw new WorkgroupError('workgroup/workspace-failed', `无法切换 DeepSeek 领队的工作目录：${this.errorText(error)}`)
      }
    }
    this.addSystemStatus(`工作目录已切换为：${target}`)
    this.bump()
    this.persistNow()
    return this.publicState()
  }

  updateSettings(patch) {
    // Validate the complete patch first so one rejected field cannot leave an
    // earlier field half-applied.
    const next = {}
    const changed = []
    if (typeof patch.autoReview === 'boolean' && patch.autoReview !== this.state.settings.autoReview) {
      next.autoReview = patch.autoReview
      changed.push(`自动审查${patch.autoReview ? '开启' : '关闭'}`)
    }
    if (typeof patch.autoResume === 'boolean' && patch.autoResume !== this.state.settings.autoResume) {
      next.autoResume = patch.autoResume
      changed.push(`额度恢复自动续跑${patch.autoResume ? '开启' : '关闭'}`)
    }
    if (typeof patch.codexSandbox === 'string' && patch.codexSandbox !== this.state.settings.codexSandbox) {
      if (!['read-only', 'workspace-write', 'danger-full-access'].includes(patch.codexSandbox)) {
        throw new WorkgroupError('workgroup/invalid-setting', '不支持的 Codex 沙箱模式')
      }
      if (this.running !== null) throw new WorkgroupError('workgroup/busy', 'Codex 正在运行，暂时不能修改沙箱设置')
      next.codexSandbox = patch.codexSandbox
      changed.push(`Codex 沙箱改为 ${patch.codexSandbox}`)
    }
    if (patch.codexTimeoutMs !== undefined) {
      const value = Number(patch.codexTimeoutMs)
      if (!Number.isFinite(value) || value < MIN_CODEX_TIMEOUT_MS || value > MAX_CODEX_TIMEOUT_MS) {
        throw new WorkgroupError('workgroup/invalid-setting', '普通任务超时上限需在 1 分钟到 24 小时之间')
      }
      const rounded = Math.floor(value)
      if (rounded !== this.state.settings.codexTimeoutMs) {
        next.codexTimeoutMs = rounded
        changed.push(`普通任务超时上限改为 ${formatCodexDuration(rounded)}（下一任务生效）`)
      }
    }
    if (patch.codexIdleTimeoutMs !== undefined) {
      const value = Number(patch.codexIdleTimeoutMs)
      const valid = value === 0 || (Number.isFinite(value) && value >= MIN_CODEX_TIMEOUT_MS && value <= MAX_CODEX_TIMEOUT_MS)
      if (!valid) {
        throw new WorkgroupError('workgroup/invalid-setting', '无输出超时需为 0（关闭）或 1 分钟到 24 小时之间')
      }
      const rounded = Math.floor(value)
      if (rounded !== this.state.settings.codexIdleTimeoutMs) {
        next.codexIdleTimeoutMs = rounded
        changed.push(rounded === 0 ? '无输出超时看门狗已关闭（下一任务生效）' : `无输出超时改为 ${formatCodexDuration(rounded)}（下一任务生效）`)
      }
    }
    if (typeof patch.continuousMode === 'boolean' && patch.continuousMode !== this.state.settings.continuousMode) {
      next.continuousMode = patch.continuousMode
      changed.push(`持续工作模式${patch.continuousMode ? '开启（DeepSeek 自动判断下一步，Codex 保持当前 Max 强度）' : '关闭（仅按普通自动审查轮数）'}`)
    }
    if (patch.continuousMinMs !== undefined || patch.continuousMaxMs !== undefined) {
      let nextMin = this.state.settings.continuousMinMs
      let nextMax = this.state.settings.continuousMaxMs
      if (patch.continuousMinMs !== undefined) {
        const value = Number(patch.continuousMinMs)
        if (!Number.isFinite(value) || value < MIN_CONTINUOUS_MS || value > MAX_CONTINUOUS_MS) {
          throw new WorkgroupError('workgroup/invalid-setting', '持续任务最低目标需在 10 分钟到 24 小时之间')
        }
        nextMin = Math.floor(value)
      }
      if (patch.continuousMaxMs !== undefined) {
        const value = Number(patch.continuousMaxMs)
        if (!Number.isFinite(value) || value < MIN_CONTINUOUS_MS || value > MAX_CONTINUOUS_MS) {
          throw new WorkgroupError('workgroup/invalid-setting', '持续任务单次上限需在 10 分钟到 24 小时之间')
        }
        nextMax = Math.floor(value)
      }
      if (nextMax < nextMin) {
        throw new WorkgroupError('workgroup/invalid-setting', '持续任务的单次上限不能小于最低目标')
      }
      if (nextMin !== this.state.settings.continuousMinMs) {
        next.continuousMinMs = nextMin
        changed.push(`持续任务最低目标改为 ${formatCodexDuration(nextMin)}`)
      }
      if (nextMax !== this.state.settings.continuousMaxMs) {
        next.continuousMaxMs = nextMax
        changed.push(`持续任务单次上限改为 ${formatCodexDuration(nextMax)}`)
      }
    }
    if (typeof patch.codexExecutable === 'string') {
      const value = patch.codexExecutable.trim().replace(/^"|"$/g, '')
      if (value !== '') {
        let stat = null
        try { stat = fs.statSync(value) } catch { stat = null }
        if (stat === null || !stat.isFile()) {
          throw new WorkgroupError('workgroup/invalid-setting', `Codex 程序路径不存在或不是文件：${value}`)
        }
      }
      if (value !== this.state.settings.codexExecutable) {
        next.codexExecutable = value
        changed.push(value === '' ? 'Codex 程序恢复自动发现' : `Codex 程序改为 ${value}`)
      }
    }
    if (typeof patch.antigravityExecutable === 'string') {
      const value = patch.antigravityExecutable.trim().replace(/^"|"$/g, '')
      if (value !== '') {
        let stat = null
        try { stat = fs.statSync(value) } catch { stat = null }
        if (stat === null || !stat.isFile()) {
          throw new WorkgroupError('workgroup/invalid-setting', `Antigravity CLI 路径不存在或不是文件：${value}`)
        }
      }
      if (value !== this.state.settings.antigravityExecutable) {
        next.antigravityExecutable = value
        changed.push(value === '' ? '本机 Antigravity 程序恢复自动发现' : `本机 Antigravity 程序改为 ${value}`)
      }
    }
    if (changed.length > 0) {
      Object.assign(this.state.settings, next)
      if (next.codexExecutable !== undefined) {
        this.executableInfo = null
        this.executableResolvedAt = 0
      }
      if (next.antigravityExecutable !== undefined) {
        this.localAntigravity.checkedAt = 0
      }
      this.addSystemStatus(`工作组设置已更新：${changed.join('；')}`)
      this.bump()
      this.persistNow()
      if (next.codexExecutable !== undefined && !this.disposed) {
        void this.resolveExecutable(true).catch(() => {})
      }
      if (next.antigravityExecutable !== undefined && !this.disposed) {
        void this.refreshGeminiAvailability({ forceLocal: true }).catch(() => {})
      }
    }
    return this.publicState()
  }

  /**
   * List the source conversations available for import.
   * @param {{source?: string}} args
   */
  async contextSources(args = {}) {
    const source = args.source
    if (source === 'codex') return listCodexContexts()
    if (source === 'deepseek') {
      return listDeepSeekContexts({
        ctx: this.ctx,
        workerSessionId: this.state.room.workerSessionId ?? undefined,
        log: (message) => this.diag(message),
      })
    }
    throw new WorkgroupError('workgroup/bad-source', '未知的历史对话来源')
  }

  /** Overridable seam used by tests; production exports the real transcript. */
  async exportContextForImport(options) {
    return exportContextToWorkspace(options)
  }

  /**
   * Import one conversation and optionally hand it to the other AI. Imports are
   * serialized so their files and room messages cannot interleave.
   * @param {{source?: string, id?: string, handoff?: boolean}} args
   */
  importContext(args = {}) {
    const job = () => this.importContextInternal(args)
    const result = this.contextImportQueue.then(job, job)
    this.contextImportQueue = result.catch(() => {})
    return result
  }

  contextImportMessage(entry, { handoff, task }) {
    const sourceLabel = entry.source === 'codex' ? 'Codex' : 'DeepSeek'
    const labels = { deepseek: 'DeepSeek 领队', codex: 'Codex', gemini: 'Gemini' }
    const targets = Array.isArray(entry.targets) && entry.targets.length > 0 ? entry.targets : [entry.target]
    const targetLabel = targets.map(target => labels[target] ?? target).join('、')
    const lines = []
    lines.push(`已导入 ${sourceLabel} 历史对话「${entry.title}」到工作区：`)
    lines.push(`- 阅读版：${entry.transcriptRel}（${entry.userMessages} 条用户消息，${entry.assistantMessages} 条助手正文，${entry.toolCalls} 次工具调用）`)
    lines.push(`- 完整原始记录：${entry.rawRel}（${formatBytes(entry.rawBytes)}）`)
    if (entry.assetCount > 0) lines.push(`- 图片附件：${entry.assetCount} 个，已复制到同目录的 .assets 文件夹；具体路径见阅读版`)
    lines.push(`- 接手方：${targetLabel}`)
    if (handoff && targets.includes('deepseek')) {
      lines.push(targets.length === 1
        ? '已交由 DeepSeek 领队只读阅读并判断下一步适合交接给哪个模型（避免多个模型同时阅读同一份长历史浪费时间；不会改动文件，等你的下一步指令再执行）。'
        : '已通知 DeepSeek 领队先阅读并整理下一步建议（只读准备，不会改动文件；等你的下一步指令再执行）。')
    }
    if (handoff && targets.includes('gemini')) {
      lines.push(targets.length === 1
        ? '已交由 Gemini 成员只读阅读并给出下一步建议（不会改动文件）。'
        : '已请 Gemini 并行独立阅读同一份上下文，重点补充多模态/长上下文观察和第二意见（只读准备，不会改文件）。')
    }
    if (handoff && targets.includes('codex') && task !== null && task !== undefined) {
      const waiting = task.status === 'waiting_quota' ? '（Codex 当前额度受限，已排队等待续跑）' : ''
      lines.push(`已交给 Codex 阅读并整理：任务 #${task.id.replace(/^task-/, '')}「${task.title}」（只读准备，不会改动文件；看完摘要再决定下一步）${waiting}`)
    }
    if (!handoff) {
      lines.push('未自动唤醒；下一次任务时 AI 会看到这份上下文。')
    }
    return lines.join('\n')
  }

  async importContextInternal(args = {}) {
    if (this.disposed) throw new WorkgroupError('workgroup/disposed', '工作组已关闭')
    const source = args.source
    if (source !== 'codex' && source !== 'deepseek') {
      throw new WorkgroupError('workgroup/bad-source', '未知的历史对话来源')
    }
    const id = typeof args.id === 'string' ? args.id.trim() : ''
    if (id === '') throw new WorkgroupError('workgroup/context-invalid', '缺少要导入的历史对话编号')
    const handoff = args.handoff !== false
    const workspace = this.state.room.workspace
    if (!this.geminiKeyChecked && this.geminiConfigured === false) await this.refreshGeminiAvailability()
    const exported = await this.exportContextForImport({
      ctx: this.ctx,
      workspace,
      source,
      id,
      workerSessionId: this.state.room.workerSessionId ?? undefined,
    })
    // Default handoff strategy: route imported histories to the DeepSeek lead
    // alone (`['deepseek']`) so the lead reads once and recommends which single
    // model should take the next step, preventing two models from reading the
    // same transcript simultaneously. Callers may still pass explicit `targets`.
    const defaultTarget = 'deepseek'
    let targets
    if (Array.isArray(args.targets) && args.targets.length > 0) {
      const requested = args.targets.filter(item => item === 'deepseek' || item === 'codex' || item === 'gemini')
      const geminiReady = this.geminiMember().configured
      targets = ['deepseek', 'codex', 'gemini'].filter(target => requested.includes(target) && (target !== 'gemini' || geminiReady))
      if (targets.length === 0) targets = [defaultTarget]
    } else {
      targets = [defaultTarget]
    }
    const target = targets[0] ?? defaultTarget
    const entry = {
      id: `ctx-${randomUUID()}`,
      source,
      owner: source,
      sourceId: id,
      title: exported.title,
      cwd: exported.cwd ?? '',
      target,
      targets,
      workspace,
      importedAt: exported.importedAt ?? nowMs(),
      transcriptPath: exported.transcriptPath,
      rawPath: exported.rawPath,
      transcriptRel: exported.transcriptRel,
      rawRel: exported.rawRel,
      userMessages: exported.userMessages ?? 0,
      assistantMessages: exported.assistantMessages ?? 0,
      toolCalls: exported.toolCalls ?? 0,
      toolOutputs: exported.toolOutputs ?? 0,
      transcriptBytes: exported.transcriptBytes ?? 0,
      rawBytes: exported.rawBytes ?? 0,
      assetCount: exported.assetCount ?? 0,
      handoff: false,
      handoffTaskId: null,
    }
    this.state.contexts.push(entry)

    let task = null
    let prompt = null
    let geminiHandoff = false
    if (handoff) {
      entry.handoff = true
      if (targets.includes('deepseek')) {
        prompt = buildContextHandoffPrompt({
          context: entry,
          contexts: this.state.contexts.filter(item => item.id !== entry.id),
          workspace,
          geminiLine: this.geminiLine(),
          parallelGemini: targets.includes('gemini'),
        })
      }
      if (targets.includes('codex')) {
        const sourceLabel = source === 'codex' ? 'Codex' : 'DeepSeek'
        task = this.createCodexTask({
          body: buildCodexHandoffBody({ context: entry, workspace }),
          title: `阅读交接上下文：${sourceLabel} 对话「${entry.title}」`,
          source: 'handoff',
          round: 0,
          rootTaskId: null,
          contextId: entry.id,
          kind: 'handoff',
          sandboxMode: 'read-only',
        })
        entry.handoffTaskId = task.id
      }
      geminiHandoff = targets.includes('gemini')
    }

    this.addMessage({
      author: 'system',
      kind: 'status',
      text: this.contextImportMessage(entry, { handoff, task }),
      meta: { contextId: entry.id, source, target, targets },
    })
    this.bump()
    this.persistNow()

    if (handoff && prompt !== null) {
      this.enqueueWorkerWake(prompt)
    }
    if (task !== null) this.schedulePump()
    if (geminiHandoff) this.startGeminiHandoff(entry, { parallelLead: targets.includes('deepseek') })
    this.diag(`imported ${source} context ${entry.sourceId}: ${exported.title} (${exported.rawBytes} raw bytes) handoff=${String(handoff)} targets=${targets.join('+')}`)
    return this.publicState()
  }

  /**
   * List the selectable models/reasoning levels for both workgroup AIs.
   * Model catalogs are read on demand, not on every room poll.
   */
  async modelOptions(args = {}) {
    const llm = this.ctx.get('llm')
    let lead = { models: [], providers: [], warnings: [] }
    if (llm === undefined) {
      lead.warnings.push('DSH 模型服务不可用')
    } else {
      try {
        lead = await listDshModelOptions({ llm })
      } catch (error) {
        lead.warnings.push(`读取 DSH 模型目录失败：${this.errorText(error)}`)
      }
    }
    const leadCurrent = this.currentLeadSelection()
    const leadModels = [...lead.models]
    if (!leadModels.some(item => item.provider === leadCurrent.provider && item.id === leadCurrent.model)) {
      let efforts = []
      if (llm !== undefined) {
        try {
          const info = await llm.resolveModelInfo(leadCurrent.provider, leadCurrent.model)
          efforts = (Array.isArray(info?.reasoning?.efforts) ? info.reasoning.efforts : [])
            .filter(effort => effort !== null && typeof effort === 'object' && typeof effort.id === 'string')
            .map(effort => ({
              id: effort.id,
              name: typeof effort.name === 'string' && effort.name !== '' ? effort.name : effortLabel(effort.id),
              description: typeof effort.description === 'string' ? effort.description : '',
            }))
        } catch { /* use the single current effort below */ }
      }
      if (efforts.length === 0 && typeof leadCurrent.reasoningEffort === 'string' && leadCurrent.reasoningEffort !== '') {
        efforts = [{ id: leadCurrent.reasoningEffort, name: effortLabel(leadCurrent.reasoningEffort), description: '' }]
      }
      leadModels.unshift({
        key: `${leadCurrent.provider}::${leadCurrent.model}`,
        provider: leadCurrent.provider,
        providerName: leadCurrent.provider,
        id: leadCurrent.model,
        name: leadCurrent.model,
        description: '',
        efforts,
        defaultEffort: leadCurrent.reasoningEffort ?? (efforts[0]?.id ?? ''),
        contextWindow: null,
        synthetic: true,
      })
    }
    const codex = this.codexState(true)
    if (!this.geminiKeyChecked) {
      try {
        const key = await this.resolveGeminiKey()
        this.geminiApiKeyConfigured = key !== null
        this.geminiKeyChecked = true
      } catch { /* ignore */ }
    }
    await this.ensureAntigravityProbe(Boolean(args?.refresh), true)
    this.syncGeminiConfiguredState()
    const currentGeminiId = this.geminiModel()
    const currentIsLocal = this.isLocalGeminiModel(currentGeminiId)
    const geminiMemberState = this.geminiMember()
    const localModels = this.localAntigravity.models.map(model => ({
      id: model.id,
      slug: model.slug,
      name: model.name,
      description: model.description ?? '',
      provider: 'antigravity',
      providerName: model.providerName ?? '本机 · Antigravity',
      family: model.family ?? 'gemini',
      badge: model.badge ?? '本机',
      efforts: [],
    }))
    const apiModels = this.geminiModels.map(model => ({
      id: model.id,
      name: model.name,
      description: model.description ?? '',
      provider: 'gemini',
      providerName: 'Gemini API',
      family: 'gemini',
      badge: 'API',
      efforts: Array.isArray(model.efforts) ? model.efforts : [],
    }))
    const mergedGeminiModels = [...localModels, ...apiModels]
    const geminiWarnings = []
    if (currentIsLocal) {
      if (!this.localAntigravity.available) {
        geminiWarnings.push(this.localAntigravity.error || '当前选中的本机 Antigravity 模型不可用，请检查 Antigravity 登录状态或切回 Gemini API。')
      } else if (!localModels.some(item => item.id === currentGeminiId) && typeof this.antigravityRequest !== 'function') {
        geminiWarnings.push(`当前选中的本机模型 ${currentGeminiId} 不在 agy models 返回列表中，请重新选择可用模型。`)
      }
    } else if (!geminiMemberState.apiConfigured) {
      if (this.localAntigravity.available) {
        geminiWarnings.push('当前选中的是 Gemini API 模型且尚未配置 API Key；可直接切换到「本机 · Antigravity」分组使用 Google AI Pro 本机模型（无需密钥），或在下方填写 API Key。')
      } else {
        geminiWarnings.push('Gemini 尚未配置 API Key；请在模型卡片里设置，或登录本机 Antigravity 使用 Google AI Pro 模型。')
      }
    }
    return {
      generatedAt: nowMs(),
      lead: {
        current: leadCurrent,
        default: this.defaultLeadSelection(),
        explicit: this.leadExplicitSelection() !== null,
        models: leadModels,
        providers: lead.providers,
        warnings: lead.warnings,
      },
      codex: {
        current: codex.current,
        explicit: codex.explicit,
        config: codex.config,
        models: codex.models,
        warnings: codex.warnings,
      },
      gemini: {
        current: {
          model: currentGeminiId,
          provider: currentIsLocal ? 'antigravity' : 'gemini',
        },
        configured: geminiMemberState.configured,
        apiConfigured: geminiMemberState.apiConfigured,
        local: {
          available: this.localAntigravity.available,
          executable: this.localAntigravity.executable,
          version: this.localAntigravity.version,
          models: localModels,
          usage: this.localAntigravity.usage,
          usageSummary: this.localAntigravity.usageSummary,
          error: this.localAntigravity.error,
        },
        models: mergedGeminiModels,
        warnings: geminiWarnings,
      },
    }
  }

  async validateLeadModelSelection({ provider, model, reasoningEffort }) {
    const llm = this.ctx.get('llm')
    if (llm === undefined) throw new Error('DSH LLM 服务不可用')
    const providers = await llm.listProviders()
    if (!Array.isArray(providers) || !providers.some(entry => entry.id === provider)) {
      throw new Error(`未找到模型提供方：${provider}`)
    }
    const providerInfo = providers.find(entry => entry.id === provider)
    const models = await llm.listModels(provider)
    if (!Array.isArray(models) || !models.some(entry => entry.id === model)) {
      throw new Error(`模型 ${model} 不在 ${provider} 的可用目录中`)
    }
    const info = await llm.resolveModelInfo(provider, model)
    const efforts = Array.isArray(info?.reasoning?.efforts) ? info.reasoning.efforts : []
    let effort = typeof reasoningEffort === 'string' ? reasoningEffort.trim() : ''
    if (effort === '' && efforts.length > 0) {
      effort = typeof info?.reasoning?.defaultEffort === 'string' && info.reasoning.defaultEffort !== ''
        ? info.reasoning.defaultEffort
        : efforts[0].id
    }
    if (effort !== '' && !efforts.some(entry => entry.id === effort)) {
      throw new Error(`模型 ${model} 不支持思考强度：${effort}`)
    }
    const selection = { provider, model, ...(effort === '' ? {} : { reasoningEffort: effort }) }
    await llm.resolveCallConfig(selection)
    return {
      selection,
      providerName: typeof providerInfo?.name === 'string' && providerInfo.name !== '' ? providerInfo.name : provider,
      modelName: typeof info?.name === 'string' && info.name !== '' ? info.name : model,
      effort,
    }
  }

  async setLeadModel(args = {}) {
    if (this.workerAgent !== null && this.workerAgent.status === 'running') {
      throw new WorkgroupError('workgroup/busy', 'DeepSeek 领队正在处理消息，请稍后再切换模型')
    }
    const provider = typeof args.provider === 'string' ? args.provider.trim() : ''
    const model = typeof args.model === 'string' ? args.model.trim() : ''
    if (provider === '' || model === '') throw new WorkgroupError('workgroup/model-invalid', '缺少模型提供方或模型 ID')
    let validated
    try {
      validated = await this.validateLeadModelSelection({
        provider, model,
        reasoningEffort: typeof args.reasoningEffort === 'string' ? args.reasoningEffort.trim() : '',
      })
    } catch (error) {
      throw new WorkgroupError('workgroup/model-unavailable', `无法切换 DeepSeek 领队模型：${this.errorText(error)}`)
    }
    let agent = this.workerAgent
    if (agent === null) {
      try {
        agent = await this.ensureWorker()
      } catch (error) {
        throw new WorkgroupError('workgroup/model-failed', `无法启动 DeepSeek 领队：${this.errorText(error)}`)
      }
    }
    if (agent.status === 'running') {
      throw new WorkgroupError('workgroup/busy', 'DeepSeek 领队正在处理消息，请稍后再切换模型')
    }
    try {
      agent.model.select(validated.selection)
    } catch (error) {
      throw new WorkgroupError('workgroup/model-failed', `写入模型选择失败：${this.errorText(error)}`)
    }
    this.state.settings.leadProvider = provider
    this.state.settings.leadModel = model
    this.state.settings.leadReasoningEffort = validated.effort
    this.addSystemStatus(`DeepSeek 领队模型已切换：${validated.modelName}（${provider}/${model}${validated.effort === '' ? '' : ` · 思考强度 ${effortLabel(validated.effort)}`}）`)
    this.bump()
    this.persistNow()
    this.diag(`lead model selected: ${provider}/${model} effort=${validated.effort || '(adapter default)'}`)
    return this.publicState()
  }

  setCodexModel(args = {}) {
    if (this.running !== null) {
      throw new WorkgroupError('workgroup/busy', 'Codex 正在运行任务，请等任务结束后再切换模型')
    }
    const model = typeof args.model === 'string' ? args.model.trim() : ''
    if (model === '') throw new WorkgroupError('workgroup/model-invalid', '缺少 Codex 模型 ID')
    let validated
    try {
      validated = validateCodexSelection({
        codexHome: this.config.codexHome,
        model,
        reasoningEffort: typeof args.reasoningEffort === 'string' ? args.reasoningEffort.trim() : '',
      })
    } catch (error) {
      throw new WorkgroupError('workgroup/model-unavailable', `无法切换 Codex 模型：${this.errorText(error)}`)
    }
    this.state.settings.codexModel = validated.model
    this.state.settings.codexReasoningEffort = validated.reasoningEffort
    this.codexStateCache = null
    this.addSystemStatus(`Codex 模型已切换（之后的 Codex 任务生效）：${validated.modelName}（${validated.model}${validated.reasoningEffort === '' ? '' : ` · 思考强度 ${validated.effortName}`}）`)
    this.bump()
    this.persistNow()
    this.diag(`codex model selected: ${validated.model} effort=${validated.reasoningEffort || '(adapter default)'}`)
    return this.publicState()
  }

  async setGeminiModel(args = {}) {
    if (this.geminiActive > 0) {
      throw new WorkgroupError('workgroup/busy', 'Gemini 正在分析消息，请稍后再切换模型')
    }
    const model = typeof args.model === 'string' && args.model.trim() !== ''
      ? args.model.trim()
      : (typeof args.modelId === 'string' ? args.modelId.trim() : '')
    if (model === '') throw new WorkgroupError('workgroup/model-invalid', '缺少 Gemini 模型 ID')

    if (model.startsWith(ANTIGRAVITY_MODEL_PREFIX)) {
      if (!isAntigravityModelId(model)) {
        throw new WorkgroupError('workgroup/model-invalid', `本机 Antigravity 模型 ID 不合法：${model}`)
      }
      if (!this.localAntigravity.available || !this.localAntigravity.models.some(item => item.id === model)) {
        await this.ensureAntigravityProbe(true, false)
      }
      if (!this.localAntigravity.available && typeof this.antigravityRequest !== 'function') {
        throw new WorkgroupError(
          'workgroup/model-unavailable',
          this.localAntigravity.error || `本机 Antigravity 不可用，无法切换到 ${model}`,
        )
      }
      let known = this.localAntigravity.models.find(item => item.id === model)
      if (known === undefined && typeof this.antigravityRequest === 'function' && this.localAntigravity.models.length === 0) {
        known = { id: model, name: model.slice(ANTIGRAVITY_MODEL_PREFIX.length) }
      }
      if (known === undefined) {
        throw new WorkgroupError('workgroup/model-unavailable', `本机 Antigravity 模型不可用：${model}`)
      }
      this.state.settings.geminiModel = known.id
      this.state.settings.antigravityMigrated = true
      this.geminiError = null
      this.syncGeminiConfiguredState()
      this.addSystemStatus(`Gemini 成员模型已切换：${known.name}（${known.id} · 本机 Antigravity / Google AI Pro 只读模式）`)
      this.bump()
      this.persistNow()
      this.diag(`gemini local model selected: ${known.id}`)
      return this.publicState()
    }

    if (model.includes(':')) {
      throw new WorkgroupError('workgroup/model-unavailable', `未识别的 Gemini 模型前缀：${model}`)
    }
    const known = this.geminiModels.find(item => item.id === model)
    if (known === undefined) throw new WorkgroupError('workgroup/model-unavailable', `Gemini 模型不可用：${model}`)
    this.state.settings.geminiModel = known.id
    this.geminiError = null
    this.syncGeminiConfiguredState()
    this.addSystemStatus(`Gemini 模型已切换：${known.name}（${known.id} · Gemini API）`)
    this.bump()
    this.persistNow()
    this.diag(`gemini api model selected: ${known.id}`)
    return this.publicState()
  }

  async setModel(args = {}) {
    const target = args.target
    if (target === 'lead' || target === 'deepseek') return this.setLeadModel(args)
    if (target === 'codex') return this.setCodexModel(args)
    if (target === 'gemini') return await this.setGeminiModel(args)
    throw new WorkgroupError('workgroup/model-target', '未知的模型切换目标')
  }

  recallMessage(messageId) {
    const id = typeof messageId === 'string' ? messageId.trim() : ''
    if (id === '') throw new WorkgroupError('workgroup/invalid-message', '缺少消息 ID')
    const message = this.findMessage(id)
    if (message === undefined) throw new WorkgroupError('workgroup/not-found', '找不到这条消息')
    if (message.author !== 'user') throw new WorkgroupError('workgroup/not-own', '只能撤回自己发送的消息')
    if (message.recalled === true) return this.publicState()
    const taskId = message.meta && typeof message.meta.taskId === 'string' ? message.meta.taskId : null
    if (taskId !== null) {
      const task = this.findTask(taskId)
      if (task !== undefined) {
        if (task.status === 'running' || task.cancelRequested === true) {
          throw new WorkgroupError('workgroup/task-running', 'Codex 已开始执行这条消息对应的任务，无法撤回。请先在任务栏取消任务，再撤回消息。')
        }
        if (task.status === 'queued' || task.status === 'waiting_quota') {
          this.cancelTask(task.id)
        }
      }
    }
    if (this.activeGeminiRun !== null && this.activeGeminiRun.sourceMessageId === id) {
      try { this.activeGeminiRun.controller.abort() } catch { /* ignore */ }
    }
    const now = nowMs()
    const via = message.meta && typeof message.meta.via === 'string' ? message.meta.via : null
    message.recalled = true
    message.recalledAt = now
    message.text = ''
    message.meta = {
      ...(via === null ? {} : { via }),
      ...(taskId === null ? {} : { taskId }),
      recalledAt: now,
    }
    this.bump()
    this.persistNow()
    this.diag(`message recalled: ${id}${taskId === null ? '' : ` (task ${taskId})`}`)
    return this.publicState()
  }

  cancelTask(taskId) {
    const task = this.findTask(taskId)
    if (task === undefined) throw new WorkgroupError('workgroup/not-found', '找不到这个任务')
    if (task.status === 'running' && this.running?.taskId === task.id) {
      task.cancelRequested = true
      this.running.cancelRequested = true
      try { this.running.controller.abort() } catch { /* ignore */ }
      this.addSystemStatus(`已请求取消 Codex 任务 #${task.id.replace(/^task-/, '')}…`, task.id, task.sessionId)
      this.bump()
      this.queueSave()
      return this.publicState()
    }
    if (['queued', 'waiting_quota'].includes(task.status)) {
      task.status = 'cancelled'
      task.resumeAt = null
      task.error = '已取消'
      task.finishedAt = nowMs()
      this.addSystemStatus(`已取消任务 #${task.id.replace(/^task-/, '')}「${task.title}」`, task.id, task.sessionId)
      this.bump()
      this.persistNow()
      this.schedulePump()
      return this.publicState()
    }
    throw new WorkgroupError('workgroup/not-cancellable', '当前任务状态无法取消')
  }

  retryTask(taskId) {
    const task = this.findTask(taskId)
    if (task === undefined) throw new WorkgroupError('workgroup/not-found', '找不到这个任务')
    if (!['failed', 'cancelled', 'waiting_quota'].includes(task.status)) {
      throw new WorkgroupError('workgroup/not-retryable', '当前任务状态无法重试')
    }
    task.status = 'queued'
    task.error = null
    task.resumeAt = null
    task.progress = ''
    task.cancelRequested = false
    task.timeoutKind = null
    task.processLog.push('用户要求重新排队。')
    this.addSystemStatus(`任务 #${task.id.replace(/^task-/, '')} 已重新排队。`, task.id, task.sessionId)
    this.bump()
    this.persistNow()
    this.schedulePump()
    return this.publicState()
  }

  schedulePump() {
    if (this.pumpScheduled || this.disposed) return
    this.pumpScheduled = true
    queueMicrotask(() => {
      this.pumpScheduled = false
      if (this.disposed) return
      try { this.pumpCodex() } catch (error) { this.diag(`pump failed: ${String(error)}`) }
    })
  }

  pumpCodex() {
    if (this.disposed || this.running !== null) return
    const current = nowMs()
    if (this.quotaActive(current)) {
      let changed = false
      for (const task of this.state.tasks) {
        if (task.status === 'queued') {
          task.status = 'waiting_quota'
          task.resumeAt = this.state.quota.limitedUntil
          changed = true
        }
      }
      if (changed) { this.bump(); this.persistNow() }
      return
    }
    const next = this.state.tasks
      .filter(task => task.status === 'queued'
        && !task.cancelRequested)
      .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))[0]
    if (next === undefined) return
    void this.startTask(next).catch((error) => {
      if (this.running !== null && this.running.taskId === next.id) this.running = null
      this.diag(`startTask failed: ${String(error)}`)
      if (!this.disposed && next.status === 'running') {
        this.finishTaskFailure(next, this.errorText(error), 'Codex 任务异常', 0)
      }
    })
  }

  async startTask(task) {
    if (this.running !== null || this.disposed) return
    const taskSession = this.findSession(task.sessionId)
    const workspace = taskSession?.room.workspace ?? this.state.room.workspace
    const taskContexts = taskSession?.contexts ?? this.state.contexts
    const controller = new AbortController()
    const record = { taskId: task.id, sessionId: task.sessionId, controller, child: null, cancelRequested: false, startedAt: nowMs() }
    this.running = record
    task.status = 'running'
    task.startedAt = nowMs()
    task.finishedAt = null
    task.attempts += 1
    task.resumeAt = null
    task.error = null
    task.progress = '准备开始'
    task.processLog = Array.isArray(task.processLog) ? task.processLog : []
    this.bump()
    this.persistNow()

    let executable
    try {
      executable = await this.ensureExecutableForRun()
    } catch (error) {
      if (this.disposed || this.running !== record) return
      this.running = null
      this.finishTaskFailure(task, this.errorText(error), 'Codex 无法启动', 0)
      return
    }
    if (this.disposed || this.running !== record) return
    if (task.cancelRequested === true) {
      this.running = null
      this.finishTaskCancelled(task)
      return
    }
    const codexSelection = this.codexState()
    const selectedModel = codexSelection.current.model || ''
    const modelInfo = codexSelection.models.find(item => item.id === selectedModel)
    const selectedEffort = codexSelection.current.reasoningEffort || ''
    const effectiveEffort = task.kind === 'handoff'
      ? handoffSafeCodexEffort(modelInfo, selectedEffort)
      : selectedEffort
    const persistent = task.kind !== 'handoff' && selectedEffort === 'persistent'
    const timeoutMs = persistent
      ? Math.max(this.state.settings.codexTimeoutMs, PERSISTENT_TASK_TIMEOUT_MS)
      : this.state.settings.codexTimeoutMs
    // Persistent runs are expected to think for a long time; they keep the
    // 24h hard cap but do not get the ordinary no-output watchdog.
    const idleTimeoutMs = persistent ? 0 : this.state.settings.codexIdleTimeoutMs
    const modelTag = selectedModel === ''
      ? ''
      : `（${modelInfo?.name ?? selectedModel}${effectiveEffort === '' ? '' : ` · ${effortLabel(effectiveEffort)}`}）`
    this.addMessage({
      author: 'codex',
      kind: 'status',
      text: `开始处理任务 #${task.id.replace(/^task-/, '')}「${task.title}」…${modelTag}`,
      meta: { taskId: task.id },
    }, task.sessionId)
    task.progress = '启动 Codex'
    if (task.sessionId === this.state.room.id) {
      this.live.codex = {
        active: true, taskId: task.id, title: task.title, progress: '启动 Codex',
        thinking: '', tools: [], updatedAt: nowMs(),
      }
      this.touchLive(true)
    }
    this.bump()
    this.persistNow()

    const logPath = path.join(this.logDir, `codex-${task.id}-attempt-${task.attempts}.jsonl`)
    task.logPath = logPath
    let result
    try {
      result = await runCodex({
        executable,
        cwd: workspace,
        prompt: buildCodexPrompt({
          task,
          workspace,
          roundNote: task.roundNote ?? undefined,
          contexts: task.contextId !== null && task.contextId !== undefined
            ? taskContexts.filter(item => item.id !== task.contextId)
            : taskContexts,
        }),
        sandboxMode: task.sandboxMode ?? this.state.settings.codexSandbox,
        model: selectedModel || undefined,
        reasoningEffort: effectiveEffort || undefined,
        signal: controller.signal,
        timeoutMs,
        idleTimeoutMs,
        logPath,
        onSpawn: (child) => { record.child = child },
        onUpdate: (update) => this.onCodexUpdate(record, update),
      })
    } catch (error) {
      if (this.disposed || this.running !== record) return
      this.running = null
      this.finishTaskFailure(task, this.errorText(error), 'Codex 运行失败', 0)
      return
    }
    if (this.disposed || this.running !== record) return
    this.running = null
    this.completeCodexRun(task, result)
  }

  onCodexUpdate(record, update) {
    if (this.running !== record || this.disposed) return
    const task = this.findTask(record.taskId)
    if (task === undefined) return
    const active = task.sessionId === this.state.room.id
    if (active && this.live.codex.taskId !== task.id) {
      this.live.codex = {
        active: true, taskId: task.id, title: task.title, progress: task.progress ?? '',
        thinking: '', tools: [], updatedAt: nowMs(),
      }
    }
    if (update.kind === 'progress' && typeof update.text === 'string') {
      task.progress = update.text
      if (active) {
        this.live.codex.active = true
        this.live.codex.progress = update.text
        this.live.codex.updatedAt = nowMs()
        this.touchLive()
      }
      this.queueSave()
    } else if (update.kind === 'process' && typeof update.text === 'string') {
      if (!Array.isArray(task.processLog)) task.processLog = []
      if (task.processLog.length < 80) task.processLog.push(update.text)
      if (active) {
        this.live.codex.tools = task.processLog.slice(-16)
        this.live.codex.updatedAt = nowMs()
        this.touchLive()
      }
      this.queueSave()
    } else if (update.kind === 'thinking' && typeof update.text === 'string' && update.text.trim() !== '') {
      if (active) {
        this.live.codex.active = true
        this.live.codex.thinking = clip(`${this.live.codex.thinking}${this.live.codex.thinking === '' ? '' : '\n\n'}${update.text}`, 12_000)
        this.live.codex.updatedAt = nowMs()
        this.touchLive()
      }
      this.queueSave()
    }
  }

  completeCodexRun(task, result) {
    const doneAt = nowMs()
    const active = task.sessionId === this.state.room.id
    if (active && this.live.codex.taskId === task.id) {
      this.live.codex = { active: false, taskId: null, title: '', progress: '', thinking: '', tools: [], updatedAt: doneAt }
      this.touchLive(true)
    }
    task.progress = ''
    task.logPath = result.logPath ?? task.logPath
    task.threadId = result.threadId ?? null
    task.durationMs = result.durationMs
    task.finishedAt = doneAt
    task.processLog = Array.isArray(result.processLog) ? result.processLog.slice(-80) : task.processLog
    task.timeoutKind = result.timedOut ? (result.timeoutKind ?? 'hard') : null
    if (task.cancelRequested === true || (result.aborted && task.cancelRequested === true)) {
      this.finishTaskCancelled(task)
      return
    }
    if (result.quota !== null && result.quota !== undefined) {
      this.handleQuotaFailure(task, result, doneAt)
      return
    }
    if (!result.ok) {
      const base = result.errorText || 'Codex 未能完成任务'
      const message = result.timedOut
        ? `${base}\n任务没有完成，但工作区里已完成的改动会保留。可点「重试」，或让领队把剩余工作拆成更小的任务；如果需要单次运行更久，可切到 Codex 的持续思考（persistent，约 24 小时）。`
        : base
      this.finishTaskFailure(task, message, 'Codex 执行失败', result.durationMs)
      if (result.timedOut) this.notifyLeadOfTimeout(task, result, message)
      return
    }
    task.status = 'done'
    task.error = null
    task.result = clip(result.finalText, MAX_REVIEW_TEXT)
    if (this.quotaActive() || this.state.quota.limitedUntil !== null) this.clearQuota(true)
    const text = markerless(result.finalText)
    const chatText = clip(text, MAX_CHAT_TEXT)
    this.addMessage({
      author: 'codex',
      kind: 'message',
      text: chatText,
      meta: {
        taskId: task.id,
        durationMs: result.durationMs,
        attempts: task.attempts,
        process: task.processLog.slice(-30),
        logPath: task.logPath,
        ...(typeof result.thinking === 'string' && result.thinking.trim() !== '' ? { thinking: clip(result.thinking, 12_000) } : {}),
        ...(task.round > 0 ? { round: task.round } : {}),
      },
    }, task.sessionId)
    const autoReview = this.state.settings.autoReview && task.kind !== 'handoff'
    if (autoReview) {
      if (active) {
        task.autoReviewRequestedAt = nowMs()
        this.forceReviewText(task, result, task.round, this.state.settings.maxAutoReviewRounds)
      } else {
        // Background conversation: keep the result; run the review when the
        // user switches back (the single lead worker belongs to the active one).
        task.autoReviewPending = true
        this.diag(`deferred auto-review for ${task.id} (session ${task.sessionId})`)
      }
    }
    this.bump()
    this.persistNow()
    this.schedulePump()
  }

  finishTaskFailure(task, message, label, durationMs) {
    task.status = 'failed'
    task.progress = ''
    task.finishedAt = nowMs()
    task.durationMs = durationMs
    task.error = clip(message, 4000)
    this.addSystemError(`${label}：任务 #${task.id.replace(/^task-/, '')}「${task.title}」\n${clip(message, 1600)}`, task.id, task.sessionId)
    this.bump()
    this.persistNow()
    this.schedulePump()
  }

  /**
   * A long task that dies from a watchdog must not vanish silently. Wake the
   * lead once so it can inspect partial work, explain the failure and split the
   * remainder into smaller tasks (instead of rerunning the same monolith).
   */
  notifyLeadOfTimeout(task, result, errorText) {
    if (!this.state.settings.autoReview || task.kind === 'handoff' || this.disposed) return
    if (task.sessionId !== this.state.room.id) {
      task.timeoutNoticePending = true
      this.persistNow()
      this.diag(`deferred timeout notice for ${task.id} (session ${task.sessionId})`)
      return
    }
    const prompt = buildTimeoutPrompt({
      task,
      errorText,
      workspace: this.state.room.workspace,
      quotaLine: this.quotaLine(),
      taskSummary: this.taskSummary(),
      contexts: this.state.contexts,
      logPath: task.logPath,
      durationMs: result.durationMs,
    })
    this.enqueueWorkerWake(prompt)
    this.diag(`timeout notice queued for ${task.id} (${task.timeoutKind ?? 'hard'})`)
  }

  finishTaskCancelled(task) {
    task.status = 'cancelled'
    task.progress = ''
    task.finishedAt = nowMs()
    task.resumeAt = null
    task.error = '已取消'
    task.cancelRequested = false
    this.addSystemStatus(`Codex 任务 #${task.id.replace(/^task-/, '')} 已取消。`, task.id, task.sessionId)
    this.bump()
    this.persistNow()
    this.schedulePump()
  }

  clearQuota(requeueWaiting) {
    const hadQuota = this.state.quota.limitedUntil !== null
    this.state.quota.limitedUntil = null
    this.state.quota.message = ''
    this.state.quota.updatedAt = nowMs()
    this.state.quota.lastResetText = null
    this.state.quota.fallback = false
    if (requeueWaiting && this.state.settings.autoResume) {
      for (const task of this.state.tasks) {
        if (task.status === 'waiting_quota') {
          task.status = 'queued'
          task.resumeAt = null
          task.error = null
        }
      }
    } else {
      // The quota window is no longer a meaningful retry time once the limit
      // has been cleared without automatic requeueing.
      for (const task of this.state.tasks) {
        if (task.status === 'waiting_quota') task.resumeAt = null
      }
    }
    if (hadQuota) this.bump()
  }

  clearQuotaManually() {
    const hadQuota = this.state.quota.limitedUntil !== null
    this.clearQuota(this.state.settings.autoResume)
    if (hadQuota) {
      this.addSystemStatus(this.state.settings.autoResume
        ? '已手动清除 Codex 额度限制状态，等待中的任务会重新排队。'
        : '已手动清除 Codex 额度限制状态，等待中的任务可在任务列表里手动继续。')
      this.bump()
      this.persistNow()
      this.schedulePump()
    }
    return this.publicState()
  }

  handleQuotaFailure(task, result, now) {
    const detected = result.quota
    const fallbackMs = this.state.settings.quotaRetryFallbackMs
    const rawRetryAt = quotaResumeAt(detected, now, fallbackMs)
    const retryAt = Math.max(now + 60_000, rawRetryAt + RESET_MARGIN_MS)
    const fallback = detected?.kind === 'fallback' || rawRetryAt === null
    this.state.quota = {
      limitedUntil: retryAt,
      message: clip(result.errorText || 'Codex 额度受限', 1200),
      updatedAt: now,
      lastResetText: detected?.raw ?? null,
      fallback,
    }
    task.status = 'waiting_quota'
    task.progress = ''
    task.finishedAt = null
    task.resumeAt = retryAt
    task.durationMs = result.durationMs
    task.error = 'Codex 额度受限'
    task.processLog = Array.isArray(result.processLog) ? result.processLog.slice(-80) : task.processLog
    for (const queued of this.state.tasks) {
      if (queued.status === 'queued') {
        queued.status = 'waiting_quota'
        queued.resumeAt = retryAt
      }
    }
    const time = formatQuotaTime(retryAt, now)
    const autoResume = this.state.settings.autoResume
    const text = fallback
      ? `Codex 额度已用完，没有解析到明确的恢复时间，将在 ${time} 左右自动再试。${autoResume ? '' : '自动续跑当前已关闭。'}`
      : `Codex 额度已用完，预计 ${time} 恢复。${autoResume ? '到时会自动继续等待中的任务。' : '自动续跑当前已关闭；恢复后可在任务列表中手动继续。'}`
    this.addSystemStatus(text, task.id, task.sessionId)
    this.diag(`quota limit on ${task.id}: retryAt=${new Date(retryAt).toISOString()} fallback=${String(fallback)} reset=${String(detected?.raw)}`)
    this.bump()
    this.persistNow()
    this.schedulePump()
  }

  tick() {
    if (this.disposed) return
    const now = nowMs()
    let changed = false
    let message = null
    let messageSession = null
    if (this.state.quota.limitedUntil !== null && this.state.quota.limitedUntil <= now) {
      const waiting = this.state.tasks.filter(task => task.status === 'waiting_quota')
      this.clearQuota(this.state.settings.autoResume)
      if (waiting.length > 0) {
        messageSession = waiting[0].sessionId
        message = this.state.settings.autoResume
          ? 'Codex 额度窗口已恢复，继续处理等待中的任务。'
          : 'Codex 额度窗口已恢复。自动续跑当前已关闭，等待中的任务可在任务列表里手动继续。'
      }
      changed = true
    }
    if (this.state.quota.limitedUntil === null && this.state.settings.autoResume) {
      for (const task of this.state.tasks) {
        if (task.status === 'waiting_quota' && (task.resumeAt === null || task.resumeAt <= now)) {
          task.status = 'queued'
          task.resumeAt = null
          task.error = null
          changed = true
        }
      }
    }
    if (changed) {
      if (message !== null) this.addSystemStatus(message, undefined, messageSession)
      this.bump()
      this.persistNow()
    }
    if (changed || this.state.tasks.some(task => task.status === 'queued')) this.schedulePump()
  }

  publicTask(task) {
    return {
      id: task.id,
      title: task.title,
      status: task.status,
      source: task.source,
      round: task.round,
      rootTaskId: task.rootTaskId,
      parentTaskId: task.parentTaskId ?? null,
      createdAt: task.createdAt,
      startedAt: task.startedAt,
      finishedAt: task.finishedAt,
      durationMs: task.durationMs,
      attempts: task.attempts,
      resumeAt: task.resumeAt,
      error: task.error,
      progress: task.progress,
      bodyPreview: clip(task.body, 320),
      contextId: task.contextId ?? null,
      autoReviewRequestedAt: task.autoReviewRequestedAt,
      cancelRequested: task.cancelRequested === true,
    }
  }

  publicState() {
    const now = nowMs()
    let workerStatus = 'idle'
    if (this.workerError !== null) workerStatus = 'error'
    else if (this.workerAgent !== null) workerStatus = this.workerAgent.status
    else if (this.workerPromise !== null || this.workerRetryTimer !== null) workerStatus = 'starting'
    else if (this.disposed) workerStatus = 'offline'
    let workerQueued = 0
    try {
      workerQueued = this.workerAgent === null
        ? 0
        : this.workerAgent.inbox.nextTurn.length + this.workerAgent.inbox.nextStep.length
    } catch { workerQueued = 0 }
    const codexLimited = this.quotaActive(now)
    const runningTask = this.running === null ? null : this.findTask(this.running.taskId) ?? null
    const activeTask = runningTask !== null && runningTask.sessionId === this.state.room.id ? runningTask : null
    const sessionTasks = this.state.tasks.filter(task => task.sessionId === this.state.room.id)
    const queuedCount = sessionTasks.filter(task => ['queued', 'waiting_quota'].includes(task.status)).length
    const waitingCount = sessionTasks.filter(task => task.status === 'waiting_quota').length
    const leadSelection = this.currentLeadSelection()
    const codexSelection = this.codexState()
    return {
      revision: this.state.revision,
      activeSessionId: this.state.room.id,
      sessions: this.sessionSummaries(),
      room: {
        id: this.state.room.id,
        name: this.state.room.name,
        workspace: this.state.room.workspace,
        createdAt: this.state.room.createdAt,
        workerSessionId: this.state.room.workerSessionId,
      },
      settings: {
        autoReview: this.state.settings.autoReview,
        autoResume: this.state.settings.autoResume,
        codexSandbox: this.state.settings.codexSandbox,
        codexTimeoutMs: this.state.settings.codexTimeoutMs,
        codexIdleTimeoutMs: this.state.settings.codexIdleTimeoutMs,
        continuousMode: this.state.settings.continuousMode,
        continuousMinMs: this.state.settings.continuousMinMs,
        continuousMaxMs: this.state.settings.continuousMaxMs,
      },
      models: {
        lead: {
          provider: leadSelection.provider,
          model: leadSelection.model,
          reasoningEffort: leadSelection.reasoningEffort ?? '',
          explicit: this.leadExplicitSelection() !== null,
        },
        codex: {
          model: codexSelection.current.model,
          reasoningEffort: codexSelection.current.reasoningEffort ?? '',
          explicit: codexSelection.explicit,
        },
        gemini: {
          model: this.geminiModel(),
          provider: this.isLocalGeminiModel() ? 'antigravity' : 'gemini',
          explicit: true,
        },
      },
      quota: {
        limited: codexLimited,
        limitedUntil: codexLimited ? this.state.quota.limitedUntil : null,
        message: this.state.quota.message,
        updatedAt: this.state.quota.updatedAt,
        fallback: this.state.quota.fallback,
        resetLabel: codexLimited ? formatQuotaTime(this.state.quota.limitedUntil, now) : null,
      },
      members: {
        deepseek: {
          status: workerStatus,
          queued: workerQueued,
          model: leadSelection.model,
          provider: leadSelection.provider,
          reasoningEffort: leadSelection.reasoningEffort ?? '',
          role: 'lead',
          error: this.workerError,
        },
        codex: {
          status: this.running !== null ? 'working' : (codexLimited ? 'limited' : 'idle'),
          activeTaskId: activeTask?.id ?? null,
          backgroundTaskId: runningTask !== null && activeTask === null ? runningTask.id : null,
          queued: queuedCount,
          waiting: waitingCount,
          limitedUntil: codexLimited ? this.state.quota.limitedUntil : null,
          executable: this.executableInfo?.path ?? null,
          executableSource: this.executableInfo?.source ?? null,
          executableError: this.executableInfo?.path === null ? this.executableInfo?.error : null,
          model: codexSelection.current.model,
          reasoningEffort: codexSelection.current.reasoningEffort ?? '',
        },
        gemini: this.geminiMember(),
      },
      messages: this.state.messages.slice(-300),
      tasks: sessionTasks.slice(-40).map(task => this.publicTask(task)),
      contexts: this.state.contexts.map(context => ({
        id: context.id,
        source: context.source,
        sourceId: context.sourceId,
        title: context.title,
        target: context.target,
        targets: Array.isArray(context.targets) ? context.targets : [context.target],
        owner: context.owner ?? context.source,
        importedAt: context.importedAt,
        transcriptRel: context.transcriptRel,
        rawRel: context.rawRel,
        userMessages: context.userMessages,
        assistantMessages: context.assistantMessages,
        toolCalls: context.toolCalls,
        handoff: context.handoff,
        handoffTaskId: context.handoffTaskId,
      })),
      runtime: {
        now,
        executableVerified: this.executableInfo !== null,
        workerTools: this.workerToolNames,
        busy: this.running !== null,
      },
      live: publicLiveState(this.live),
    }
  }

  describe(limit = 12) {
    const n = Math.max(1, Math.min(30, Number.isFinite(limit) ? Math.floor(limit) : 12))
    const state = this.publicState()
    const authorLabel = { user: '用户', deepseek: 'DeepSeek 领队', codex: 'Codex', gemini: 'Gemini', system: '系统' }
    const deepseek = state.members.deepseek
    const codex = state.members.codex
    const gemini = state.members.gemini
    const lines = []
    lines.push(`Codex 工作组「${state.room.name}」`)
    if (state.sessions.length > 1) {
      lines.push(`会话：当前「${state.room.name}」，共 ${state.sessions.length} 个（切换会话时 Codex 后台任务会继续运行，结果写入原会话）。`)
    }
    lines.push(`工作目录：${state.room.workspace}`)
    lines.push(`DeepSeek 领队：${deepseek.status}${deepseek.error ? `（${deepseek.error}）` : ''}，队列 ${deepseek.queued}，模型 ${deepseek.provider}/${deepseek.model}${deepseek.reasoningEffort ? `（思考强度 ${effortLabel(deepseek.reasoningEffort)}）` : ''}`)
    lines.push(`Codex：${codex.status}${codex.activeTaskId ? `，正在处理 ${codex.activeTaskId}` : ''}，等待/排队 ${codex.queued}${state.quota.limited ? `，额度预计 ${state.quota.resetLabel} 恢复` : ''}${codex.model ? `，模型 ${codex.model}${codex.reasoningEffort ? `（${effortLabel(codex.reasoningEffort)}）` : ''}` : ''}`)
    const geminiBackendDesc = gemini.provider === 'antigravity'
      ? `本机 Antigravity${gemini.localVersion ? ` v${gemini.localVersion}` : ''}${gemini.configured ? '' : '（不可用）'}`
      : `Gemini API${gemini.configured ? '' : '（未配置 API Key）'}`
    lines.push(`Gemini 成员：${gemini.status}（${geminiBackendDesc}）${gemini.queued > 0 ? `，排队 ${gemini.queued}` : ''}，模型 ${gemini.modelName || gemini.model}${gemini.localUsageSummary && gemini.provider === 'antigravity' ? `，额度 [${gemini.localUsageSummary}]` : ''}${gemini.error ? `（${clip(String(gemini.error), 240)}）` : ''}`)
    if (codex.executableError) lines.push(`Codex 程序：${codex.executableError}`)
    else if (codex.executable) lines.push(`Codex 程序：${codex.executable}`)
    if (state.runtime.workerTools.length > 0) lines.push(`领队可见工具：${state.runtime.workerTools.join(', ')}`)
    if (state.contexts.length > 0) {
      const latest = state.contexts[state.contexts.length - 1]
      const labels = { codex: 'Codex', deepseek: 'DeepSeek', gemini: 'Gemini' }
      const direction = `${labels[latest.source] ?? latest.source} → ${(latest.targets ?? [latest.target]).map(target => labels[target] ?? target).join('、')}`
      lines.push(`已导入历史对话：${state.contexts.length} 份（最近：${direction}「${clip(latest.title, 80)}」）`)
    }
    const recentTasks = state.tasks.slice(-8)
    if (recentTasks.length > 0) {
      lines.push('任务：')
      for (const task of recentTasks) {
        const tail = task.status === 'waiting_quota' && Number.isFinite(task.resumeAt)
          ? `（预计 ${formatQuotaTime(task.resumeAt, Date.now())} 继续）`
          : task.error ? `（${clip(task.error, 160)}）` : ''
        lines.push(`- ${task.id} [${task.status}] ${task.title}${tail}`)
      }
    }
    lines.push(`最近 ${Math.min(n, state.messages.length)} 条消息：`)
    for (const message of state.messages.slice(-n)) {
      const time = new Date(message.time)
      const stamp = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`
      const flat = message.text.replace(/\s+/g, ' ').trim()
      lines.push(`- [${stamp}] ${authorLabel[message.author] ?? message.author}：${clip(flat, 700)}`)
    }
    return lines.join('\n')
  }

  async handleRpc(method, args = {}) {
    switch (method) {
      case 'state':
        return this.publicState()
      case 'send':
        return this.sendUserMessage(args.text, 'window', { attachments: args.attachments })
      case 'recallMessage':
        return this.recallMessage(args.messageId)
      case 'sessionCreate':
        return await this.createSession(args)
      case 'sessionSwitch':
        return await this.switchSession(args.sessionId)
      case 'sessionRename':
        return this.renameSession(args.name, args.sessionId)
      case 'sessionDelete':
        return await this.deleteSession(args.sessionId)
      case 'setGeminiKey':
        return this.setGeminiKey(args.apiKey)
      case 'clearGeminiKey':
        return this.clearGeminiKey()
      case 'setWorkspace':
        return this.setWorkspace(args.workspace)
      case 'setSettings':
        return this.updateSettings(args)
      case 'cancelTask':
        return this.cancelTask(args.taskId)
      case 'cancelGemini':
        return this.cancelGemini()
      case 'retryTask':
        return this.retryTask(args.taskId)
      case 'contextSources':
        return this.contextSources(args)
      case 'importContext':
        return this.importContext(args)
      case 'modelOptions':
        return this.modelOptions(args)
      case 'setModel':
        return this.setModel(args)
      default:
        throw new WorkgroupError('workgroup/unknown-method', `未知的工作组操作：${String(method)}`)
    }
  }
}

export { LEAD_ALLOWED_TOOLS }
