/** Durable room state for the Codex workgroup plugin. */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const STATE_VERSION = 5
export const MAX_MESSAGES = 600
export const MAX_TASKS = 80
export const MAX_CONTEXTS = 40
export const MAX_SESSIONS = 20
export const LEGACY_CODEX_TIMEOUT_MS = 30 * 60_000
export const DEFAULT_CODEX_TIMEOUT_MS = 4 * 60 * 60_000
export const DEFAULT_CODEX_IDLE_TIMEOUT_MS = 30 * 60_000
export const MIN_CODEX_TIMEOUT_MS = 60_000
export const MAX_CODEX_TIMEOUT_MS = 24 * 60 * 60_000
export const DEFAULT_CONTINUOUS_MIN_MS = 90 * 60_000
export const DEFAULT_CONTINUOUS_MAX_MS = 4 * 60 * 60_000
export const MIN_CONTINUOUS_MS = 10 * 60_000
export const MAX_CONTINUOUS_MS = 24 * 60 * 60_000

export function resolveStateDir(configuredDir) {
  if (typeof configuredDir === 'string' && configuredDir.trim() !== '') {
    return path.resolve(configuredDir)
  }
  const home = process.env.DSH_HOME && process.env.DSH_HOME.trim() !== ''
    ? process.env.DSH_HOME
    : path.join(os.homedir(), '.dsh')
  return path.join(home, 'codex-workgroup')
}

export function createDefaultState({ workspace, roomName, workerPreset }) {
  return {
    version: STATE_VERSION,
    revision: 0,
    room: {
      id: 'main',
      name: typeof roomName === 'string' && roomName.trim() !== '' ? roomName.trim() : 'Codex 工作组',
      workspace,
      workerSessionId: null,
      workerPreset: workerPreset ?? null,
      createdAt: Date.now(),
    },
    quota: {
      limitedUntil: null,
      message: '',
      updatedAt: null,
      lastResetText: null,
      fallback: false,
    },
    settings: {
      autoResume: true,
      autoReview: true,
      codexSandbox: 'workspace-write',
      codexExecutable: '',
      antigravityExecutable: '',
      leadProvider: '',
      leadModel: '',
      leadReasoningEffort: '',
      codexModel: '',
      codexReasoningEffort: '',
      geminiModel: 'gemini-3.5-flash',
      antigravityMigrated: false,
      quotaRetryFallbackMs: 30 * 60_000,
      codexTimeoutMs: DEFAULT_CODEX_TIMEOUT_MS,
      codexIdleTimeoutMs: DEFAULT_CODEX_IDLE_TIMEOUT_MS,
      continuousMode: true,
      continuousMinMs: DEFAULT_CONTINUOUS_MIN_MS,
      continuousMaxMs: DEFAULT_CONTINUOUS_MAX_MS,
      maxAutoReviewRounds: 2,
    },
    messages: [],
    tasks: [],
    contexts: [],
    sessions: [],
    nextSessionNumber: 1,
    nextSeq: 1,
    nextTaskNumber: 1,
  }
}

function textOr(value, fallback) {
  return typeof value === 'string' && value.trim() !== '' ? value : fallback
}

/**
 * Fill missing fields on a persisted or older state without discarding it.
 * Returns the mutated object for convenience.
 */
export function normalizeState(state, defaults) {
  if (state === null || typeof state !== 'object') state = {}
  const previousVersion = Number.isFinite(state.version) ? state.version : 0
  state.version = STATE_VERSION
  state.revision = Number.isFinite(state.revision) ? state.revision : 0
  state.room = state.room !== null && typeof state.room === 'object' ? state.room : {}
  state.room.id = textOr(state.room.id, 'main')
  state.room.name = textOr(state.room.name, defaults.room.name)
  state.room.workspace = textOr(state.room.workspace, defaults.room.workspace)
  state.room.workerSessionId = typeof state.room.workerSessionId === 'string' && state.room.workerSessionId !== ''
    ? state.room.workerSessionId
    : null
  state.room.workerPreset = typeof state.room.workerPreset === 'string' && state.room.workerPreset !== ''
    ? state.room.workerPreset
    : defaults.room.workerPreset
  state.room.createdAt = Number.isFinite(state.room.createdAt) ? state.room.createdAt : defaults.room.createdAt

  state.quota = state.quota !== null && typeof state.quota === 'object' ? state.quota : {}
  state.quota.limitedUntil = Number.isFinite(state.quota.limitedUntil) ? state.quota.limitedUntil : null
  state.quota.message = typeof state.quota.message === 'string' ? state.quota.message : ''
  state.quota.updatedAt = Number.isFinite(state.quota.updatedAt) ? state.quota.updatedAt : null
  state.quota.lastResetText = typeof state.quota.lastResetText === 'string' ? state.quota.lastResetText : null
  state.quota.fallback = state.quota.fallback === true

  state.settings = state.settings !== null && typeof state.settings === 'object' ? state.settings : {}
  const settings = defaults.settings
  state.settings.autoResume = typeof state.settings.autoResume === 'boolean' ? state.settings.autoResume : settings.autoResume
  state.settings.autoReview = typeof state.settings.autoReview === 'boolean' ? state.settings.autoReview : settings.autoReview
  state.settings.codexSandbox = ['read-only', 'workspace-write', 'danger-full-access'].includes(state.settings.codexSandbox)
    ? state.settings.codexSandbox
    : settings.codexSandbox
  state.settings.codexExecutable = typeof state.settings.codexExecutable === 'string' ? state.settings.codexExecutable : ''
  state.settings.antigravityExecutable = typeof state.settings.antigravityExecutable === 'string' ? state.settings.antigravityExecutable.trim() : ''
  for (const field of ['leadProvider', 'leadModel', 'leadReasoningEffort', 'codexModel', 'codexReasoningEffort', 'geminiModel']) {
    state.settings[field] = typeof state.settings[field] === 'string' ? state.settings[field].trim() : ''
  }
  if (state.settings.geminiModel === '') state.settings.geminiModel = settings.geminiModel
  state.settings.antigravityMigrated = state.settings.antigravityMigrated === true
  state.settings.quotaRetryFallbackMs = Number.isFinite(state.settings.quotaRetryFallbackMs) && state.settings.quotaRetryFallbackMs >= 60_000
    ? state.settings.quotaRetryFallbackMs
    : settings.quotaRetryFallbackMs
  const legacyTimeout = previousVersion < 3 && state.settings.codexTimeoutMs === LEGACY_CODEX_TIMEOUT_MS
  state.settings.codexTimeoutMs = !legacyTimeout && Number.isFinite(state.settings.codexTimeoutMs) && state.settings.codexTimeoutMs >= MIN_CODEX_TIMEOUT_MS
    ? Math.min(MAX_CODEX_TIMEOUT_MS, Math.floor(state.settings.codexTimeoutMs))
    : settings.codexTimeoutMs
  const rawIdle = state.settings.codexIdleTimeoutMs
  state.settings.codexIdleTimeoutMs = rawIdle === 0
    ? 0
    : Number.isFinite(rawIdle) && rawIdle >= MIN_CODEX_TIMEOUT_MS
      ? Math.min(MAX_CODEX_TIMEOUT_MS, Math.floor(rawIdle))
      : settings.codexIdleTimeoutMs
  state.settings.continuousMode = typeof state.settings.continuousMode === 'boolean'
    ? state.settings.continuousMode
    : settings.continuousMode
  state.settings.continuousMinMs = Number.isFinite(state.settings.continuousMinMs) && state.settings.continuousMinMs >= MIN_CONTINUOUS_MS
    ? Math.min(MAX_CONTINUOUS_MS, Math.floor(state.settings.continuousMinMs))
    : settings.continuousMinMs
  state.settings.continuousMaxMs = Number.isFinite(state.settings.continuousMaxMs) && state.settings.continuousMaxMs >= MIN_CONTINUOUS_MS
    ? Math.min(MAX_CONTINUOUS_MS, Math.floor(state.settings.continuousMaxMs))
    : settings.continuousMaxMs
  if (state.settings.continuousMaxMs < state.settings.continuousMinMs) {
    state.settings.continuousMaxMs = state.settings.continuousMinMs
  }
  state.settings.maxAutoReviewRounds = Number.isFinite(state.settings.maxAutoReviewRounds)
    ? Math.max(0, Math.min(10, Math.floor(state.settings.maxAutoReviewRounds)))
    : settings.maxAutoReviewRounds

  state.messages = Array.isArray(state.messages) ? state.messages.filter(message => message !== null && typeof message === 'object') : []
  state.tasks = Array.isArray(state.tasks) ? state.tasks.filter(task => task !== null && typeof task === 'object') : []
  state.contexts = Array.isArray(state.contexts)
    ? state.contexts.filter(context => context !== null && typeof context === 'object' && typeof context.sourceId === 'string' && context.sourceId !== '')
    : []
  for (const context of state.contexts) {
    if (typeof context.id !== 'string' || context.id === '') context.id = `ctx-${Math.random().toString(36).slice(2, 10)}`
    context.source = context.source === 'codex' ? 'codex' : 'deepseek'
    context.owner = context.owner === 'codex' || context.owner === 'deepseek' || context.owner === 'gemini'
      ? context.owner
      : context.source
    const validTargets = ['codex', 'deepseek', 'gemini']
    const fallbackTarget = context.source === 'codex' ? 'deepseek' : 'codex'
    const rawTargets = Array.isArray(context.targets)
      ? context.targets.filter(target => validTargets.includes(target))
      : []
    if (rawTargets.length === 0) {
      const legacyTarget = context.target === 'codex' || context.target === 'deepseek'
        ? context.target
        : fallbackTarget
      rawTargets.push(legacyTarget)
    }
    // Keep every old target list unique and in canonical member order. `target`
    // remains the legacy primary receiver for older readers/tools.
    const order = ['deepseek', 'codex', 'gemini']
    context.targets = order.filter(target => rawTargets.includes(target))
    context.target = context.targets[0] ?? fallbackTarget
    context.title = textOr(context.title, '导入的历史对话')
    context.cwd = typeof context.cwd === 'string' ? context.cwd : ''
    context.workspace = typeof context.workspace === 'string' ? context.workspace : ''
    context.transcriptPath = typeof context.transcriptPath === 'string' ? context.transcriptPath : ''
    context.rawPath = typeof context.rawPath === 'string' ? context.rawPath : ''
    context.transcriptRel = typeof context.transcriptRel === 'string' ? context.transcriptRel : ''
    context.rawRel = typeof context.rawRel === 'string' ? context.rawRel : ''
    context.importedAt = Number.isFinite(context.importedAt) ? context.importedAt : Date.now()
    context.handoff = context.handoff === true
    context.handoffTaskId = typeof context.handoffTaskId === 'string' && context.handoffTaskId !== '' ? context.handoffTaskId : null
    for (const field of ['userMessages', 'assistantMessages', 'toolCalls', 'toolOutputs', 'transcriptBytes', 'rawBytes', 'assetCount']) {
      context[field] = Number.isFinite(context[field]) ? Math.max(0, Math.floor(context[field])) : 0
    }
  }
  // Inactive conversations are stored as full snapshots; the active
  // conversation remains in the top-level room/messages/contexts fields.
  const seenSessionIds = new Set([state.room.id])
  state.sessions = Array.isArray(state.sessions)
    ? state.sessions.filter(session => session !== null && typeof session === 'object')
    : []
  const normalizedSessions = []
  for (const session of state.sessions) {
    let id = typeof session.id === 'string' && session.id.trim() !== '' ? session.id.trim() : ''
    if (id === '' || seenSessionIds.has(id)) id = `conv-${Math.random().toString(36).slice(2, 10)}`
    seenSessionIds.add(id)
    const room = session.room !== null && typeof session.room === 'object' ? session.room : {}
    room.id = id
    room.name = textOr(session.name ?? room.name, '新会话')
    room.workspace = textOr(room.workspace, defaults.room.workspace)
    room.workerSessionId = typeof room.workerSessionId === 'string' && room.workerSessionId !== '' ? room.workerSessionId : null
    room.workerPreset = typeof room.workerPreset === 'string' && room.workerPreset !== '' ? room.workerPreset : defaults.room.workerPreset
    room.createdAt = Number.isFinite(room.createdAt) ? room.createdAt : Date.now()
    const messages = Array.isArray(session.messages) ? session.messages.filter(message => message !== null && typeof message === 'object') : []
    for (const message of messages) {
      if (!Number.isFinite(message.seq)) message.seq = 0
      if (!Number.isFinite(message.time)) message.time = Date.now()
      if (typeof message.id !== 'string') message.id = `legacy-${Math.random().toString(36).slice(2, 10)}`
      if (!['user', 'deepseek', 'codex', 'gemini', 'system'].includes(message.author)) message.author = 'system'
      if (typeof message.kind !== 'string') message.kind = 'message'
      if (typeof message.text !== 'string') message.text = ''
    }
    messages.sort((a, b) => a.seq - b.seq)
    const contexts = Array.isArray(session.contexts)
      ? session.contexts.filter(context => context !== null && typeof context === 'object' && typeof context.sourceId === 'string' && context.sourceId !== '')
      : []
    normalizedSessions.push({
      id,
      name: room.name,
      room,
      messages,
      contexts,
      nextSeq: Math.max(1, Number.isFinite(session.nextSeq) ? session.nextSeq : 1, ...messages.map(message => message.seq + 1)),
      createdAt: Number.isFinite(session.createdAt) ? session.createdAt : room.createdAt,
      updatedAt: Number.isFinite(session.updatedAt) ? session.updatedAt : (messages.length > 0 ? messages[messages.length - 1].time : room.createdAt),
    })
  }
  state.sessions = normalizedSessions
  const sessionIds = new Set([state.room.id, ...state.sessions.map(session => session.id)])
  for (const task of state.tasks) {
    if (typeof task.id !== 'string' || task.id === '') task.id = `task-${Math.random().toString(36).slice(2, 8)}`
    task.status = typeof task.status === 'string' ? task.status : 'failed'
    task.attempts = Number.isFinite(task.attempts) ? task.attempts : 0
    task.round = Number.isFinite(task.round) ? task.round : 0
    task.rootTaskId = textOr(task.rootTaskId, task.id)
    task.sessionId = typeof task.sessionId === 'string' && sessionIds.has(task.sessionId)
      ? task.sessionId
      : state.room.id
    task.processLog = Array.isArray(task.processLog) ? task.processLog : []
    if (task.resumeAt === undefined) task.resumeAt = null
  }
  for (const message of state.messages) {
    if (!Number.isFinite(message.seq)) message.seq = 0
    if (!Number.isFinite(message.time)) message.time = Date.now()
    if (typeof message.id !== 'string') message.id = `legacy-${Math.random().toString(36).slice(2, 10)}`
    if (!['user', 'deepseek', 'codex', 'gemini', 'system'].includes(message.author)) message.author = 'system'
    if (typeof message.kind !== 'string') message.kind = 'message'
    if (typeof message.text !== 'string') message.text = ''
    if (message.recalled === true) {
      message.recalled = true
      message.recalledAt = Number.isFinite(message.recalledAt) ? message.recalledAt : null
      message.text = ''
      const meta = message.meta !== null && typeof message.meta === 'object' ? message.meta : {}
      message.meta = {
        ...(typeof meta.via === 'string' ? { via: meta.via } : {}),
        ...(typeof meta.taskId === 'string' ? { taskId: meta.taskId } : {}),
        ...(Number.isFinite(meta.recalledAt) ? { recalledAt: meta.recalledAt } : {}),
      }
    } else {
      delete message.recalled
      delete message.recalledAt
    }
    if (message.recalled !== true && message.meta !== null && typeof message.meta === 'object' && Array.isArray(message.meta.attachments)) {
      const rows = message.meta.attachments.filter(item => item !== null && typeof item === 'object'
        && typeof item.id === 'string' && typeof item.relPath === 'string' && typeof item.name === 'string')
      if (rows.length === 0) delete message.meta.attachments
      else {
        message.meta.attachments = rows.map(item => ({
          id: item.id,
          name: item.name,
          kind: ['image', 'video', 'audio', 'pdf', 'text', 'file'].includes(item.kind) ? item.kind : 'file',
          mime: typeof item.mime === 'string' ? item.mime : 'application/octet-stream',
          size: Number.isFinite(item.size) ? Math.max(0, Math.floor(item.size)) : 0,
          relPath: item.relPath,
        }))
      }
    }
  }
  state.messages.sort((a, b) => a.seq - b.seq)
  state.nextSeq = Math.max(1, (Number.isFinite(state.nextSeq) ? state.nextSeq : 1), ...state.messages.map(message => message.seq + 1))

  let maxTaskNumber = 0
  for (const task of state.tasks) {
    const match = /^task-(\d+)$/.exec(task.id)
    if (match !== null) maxTaskNumber = Math.max(maxTaskNumber, Number(match[1]))
  }
  state.nextTaskNumber = Math.max(Number.isFinite(state.nextTaskNumber) ? state.nextTaskNumber : 1, maxTaskNumber + 1)
  let maxSessionNumber = 0
  for (const session of [{ id: state.room.id }, ...state.sessions]) {
    const match = /^conv-(\d+)$/.exec(String(session.id ?? ''))
    if (match !== null) maxSessionNumber = Math.max(maxSessionNumber, Number(match[1]))
  }
  state.nextSessionNumber = Math.max(Number.isFinite(state.nextSessionNumber) ? state.nextSessionNumber : 1, maxSessionNumber + 1)
  trimState(state)
  return state
}

export function trimState(state) {
  if (state.messages.length > MAX_MESSAGES) {
    state.messages = state.messages.slice(state.messages.length - MAX_MESSAGES)
  }
  if (state.tasks.length > MAX_TASKS) {
    const active = state.tasks.filter(task => ['queued', 'running', 'waiting_quota'].includes(task.status))
    const idle = state.tasks.filter(task => !['queued', 'running', 'waiting_quota'].includes(task.status))
    state.tasks = [...idle.slice(Math.max(0, idle.length - Math.max(0, MAX_TASKS - active.length))), ...active]
      .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))
  }
  if (state.contexts.length > MAX_CONTEXTS) {
    state.contexts = state.contexts.slice(state.contexts.length - MAX_CONTEXTS)
  }
  if (Array.isArray(state.sessions)) {
    for (const session of state.sessions) {
      if (session.messages.length > MAX_MESSAGES) {
        session.messages = session.messages.slice(session.messages.length - MAX_MESSAGES)
      }
      if (session.contexts.length > MAX_CONTEXTS) {
        session.contexts = session.contexts.slice(session.contexts.length - MAX_CONTEXTS)
      }
    }
    if (state.sessions.length > MAX_SESSIONS) {
      state.sessions = state.sessions
        .sort((a, b) => (a.updatedAt ?? 0) - (b.updatedAt ?? 0))
        .slice(-MAX_SESSIONS)
    }
  }
  return state
}

export function loadState(file, defaults) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
    return { state: normalizeState(raw, defaults), fresh: false }
  } catch {
    return { state: defaults, fresh: true }
  }
}

export function saveState(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.tmp`
  const data = JSON.stringify(state, null, 2)
  fs.writeFileSync(temp, data, 'utf8')
  try {
    fs.renameSync(temp, file)
  } catch {
    // Some virus scanners briefly lock the target; a direct write is still
    // better than losing this state update.
    fs.writeFileSync(file, data, 'utf8')
    try { fs.unlinkSync(temp) } catch { /* ignore */ }
  }
}
