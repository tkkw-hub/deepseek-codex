/**
 * Local Antigravity CLI (`agy`) runner for the workgroup's Gemini member.
 *
 * When the user selects an `agy:<slug>` model (Gemini 4 Neon / Carbon /
 * Helium / Hydrogen, Orchestrator, or Claude Opus / Sonnet 5.5 powered by a
 * local Google AI Pro login in Antigravity), requests are executed locally
 * through `agy --input-format stream-json --output-format stream-json` over
 * stdin/stdout instead of calling Google AI Studio with `GEMINI_API_KEY`.
 *
 * Security & read-only boundary:
 *   - Prompts are sent strictly via stdin JSON events (never placed on argv).
 *   - Every run writes a fresh private temporary `--settings` file enforcing
 *     `permissions.deny` across file-write, command-execution, network/browser,
 *     MCP, workflow, and subagent tools, paired with `--sandbox` and
 *     `--disable-slash-commands`.
 *   - `--dangerously-skip-permissions` and `--mode plan` are NEVER used.
 *   - No Antigravity credentials, tokens, or cookies are ever read or logged.
 */

import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'

export const ANTIGRAVITY_MODEL_PREFIX = 'agy:'
export const DEFAULT_ANTIGRAVITY_MODEL = 'agy:gemini-4-neon-high'
export const DEFAULT_ANTIGRAVITY_TIMEOUT_MS = 240_000
export const AGY_PATH_ENV = 'WORKGROUP_AGY_PATH'

const TEMP_DIR_PREFIX = 'codex-workgroup-agy-'
const MODEL_SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const EXECUTABLE_PROBE_TIMEOUT_MS = 12_000
const MODELS_PROBE_TIMEOUT_MS = 20_000
const USAGE_PROBE_TIMEOUT_MS = 15_000
const MAX_STDERR_CHARS = 16_000
const MAX_PROCESS_ITEMS = 40

/**
 * Exhaustive deny rules covering Antigravity CLI mutating, shell, network,
 * browser, MCP, subagent, and scheduling tools so local runs remain strictly
 * read-only on the workspace (`read_file`, `view_file`, `list_dir`,
 * `find_by_name`, `grep_search`).
 */
export const READONLY_DENY_RULES = Object.freeze([
  'write_file(*)',
  'write_to_file(*)',
  'edit_file(*)',
  'replace_file_content(*)',
  'multi_replace_file_content(*)',
  'sed_file(*)',
  'notebook_edit(*)',
  'notebook_execution(*)',
  'delete_knowledge(*)',
  'generate_image(*)',
  'command(*)',
  'run_command(*)',
  'send_command_input(*)',
  'read_url(*)',
  'read_url_content(*)',
  'execute_url(*)',
  'search_web(*)',
  'mcp(*)',
  'call_mcp_tool(*)',
  'open_browser_url(*)',
  'browser_subagent(*)',
  'invoke_subagent(*)',
  'define_subagent(*)',
  'run_workflow(*)',
  'schedule(*)',
])

export class AntigravityError extends Error {
  constructor(code, message, options = {}) {
    super(message)
    this.name = 'AntigravityError'
    this.code = code
    if (typeof options.status === 'string') this.status = options.status
    if (options.cause !== undefined) this.cause = options.cause
  }
}

function clipText(value, maxChars = 600) {
  const text = String(value ?? '')
  if (text.length <= maxChars) return text
  return `${text.slice(0, maxChars)}…`
}

function errorMessage(error) {
  if (error instanceof Error) return error.message || error.name
  return String(error)
}

function redactDiagnostic(value) {
  return String(value ?? '')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1***')
    .replace(/(ya29\.[A-Za-z0-9._-]+)/g, '***')
    .replace(/(AIza[0-9A-Za-z-_]{20,})/g, '***')
    .replace(/(csrf[_-]?token["'\s:=]+)[A-Za-z0-9._-]+/gi, '$1***')
}

export function isAntigravityModelId(modelId) {
  if (typeof modelId !== 'string') return false
  const trimmed = modelId.trim()
  if (!trimmed.startsWith(ANTIGRAVITY_MODEL_PREFIX)) return false
  const slug = trimmed.slice(ANTIGRAVITY_MODEL_PREFIX.length).trim()
  return slug !== '' && MODEL_SLUG_RE.test(slug)
}

export function parseAntigravityModelId(modelId) {
  if (!isAntigravityModelId(modelId)) return null
  return modelId.trim().slice(ANTIGRAVITY_MODEL_PREFIX.length).trim()
}

export function toAntigravityModelId(slug) {
  const clean = String(slug ?? '').trim()
  if (clean.startsWith(ANTIGRAVITY_MODEL_PREFIX)) return clean
  return `${ANTIGRAVITY_MODEL_PREFIX}${clean}`
}

export function classifyAntigravityModel(slug, rawName = '') {
  const cleanSlug = String(slug ?? '').trim()
  const lower = cleanSlug.toLowerCase()
  const name = String(rawName ?? '').trim() || cleanSlug
  let family = 'gemini'
  let badge = '本机'
  let description = '本机 Antigravity · Google AI Pro 多模态与长上下文分析（只读）'
  if (lower.startsWith('claude-') || lower.includes('claude')) {
    family = 'claude'
    badge = 'Claude'
    description = '本机 Antigravity · Claude 模型（只读分析、长文档与架构第二意见）'
  } else if (lower.includes('orchestrator')) {
    family = 'orchestrator'
    badge = 'Orchestrator'
    description = '本机 Antigravity · Orchestrator 深度统筹推理（只读分析）'
  }
  return Object.freeze({
    id: toAntigravityModelId(cleanSlug),
    slug: cleanSlug,
    name,
    description,
    family,
    badge,
    efforts: Object.freeze([]),
    defaultEffort: '',
    provider: 'antigravity',
    providerName: '本机 · Antigravity',
  })
}

/**
 * Parse `agy models` stdout into normalized workgroup model descriptors.
 * Ignores status lines like "Fetching available models..." and blank rows.
 */
export function parseAntigravityModelsOutput(output) {
  const models = []
  const seen = new Set()
  for (const rawLine of String(output ?? '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line === '' || /^fetching available models/i.test(line)) continue
    let slug = ''
    let displayName = ''
    const tabIndex = line.indexOf('\t')
    if (tabIndex > 0) {
      slug = line.slice(0, tabIndex).trim()
      displayName = line.slice(tabIndex + 1).trim()
    } else {
      const match = /^([A-Za-z0-9][A-Za-z0-9._-]*)\s{2,}(.+)$/.exec(line)
      if (match !== null) {
        slug = match[1].trim()
        displayName = match[2].trim()
      } else if (MODEL_SLUG_RE.test(line) && line.includes('-')) {
        slug = line
        displayName = line
      }
    }
    if (slug === '' || !MODEL_SLUG_RE.test(slug) || seen.has(slug)) continue
    seen.add(slug)
    models.push(classifyAntigravityModel(slug, displayName || slug))
  }
  return models
}

/**
 * Parse `agy usage` output into structured quota rows and a compact summary.
 */
export function parseAntigravityUsageOutput(output) {
  const items = []
  for (const rawLine of String(output ?? '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line === '' || /^fetching/i.test(line)) continue
    const parts = rawLine.split('\t').map(part => part.trim())
    if (parts.length < 3) continue
    const [group, windowLabel, remaining, resetAt = ''] = parts
    if (!/^\d+%$/.test(remaining)) continue
    items.push({
      group,
      window: windowLabel,
      remaining,
      resetAt: resetAt || null,
    })
  }
  if (items.length === 0) return { items: [], summary: '' }
  const byGroup = new Map()
  for (const item of items) {
    const shortGroup = /claude/i.test(item.group)
      ? 'Claude'
      : /gemini/i.test(item.group)
        ? 'Gemini'
        : item.group
    const shortWindow = /five\s*hour|5\s*hour/i.test(item.window)
      ? '5h'
      : /week/i.test(item.window)
        ? '周'
        : item.window
    if (!byGroup.has(shortGroup)) byGroup.set(shortGroup, [])
    byGroup.get(shortGroup).push(`${shortWindow} ${item.remaining}`)
  }
  const summary = Array.from(byGroup.entries())
    .map(([group, segments]) => `${group} ${segments.join(' / ')}`)
    .join(' · ')
  return { items, summary }
}

export function buildReadonlySettings() {
  return {
    permissions: {
      deny: [...READONLY_DENY_RULES],
    },
  }
}

/**
 * Guard `--add-dir` so user credential directories (`~/.dsh`, `~/.gemini`,
 * `~/.ssh`, root home dir) are never exposed as workspace roots, while still
 * allowing normal project folders and `os.tmpdir()` test workspaces.
 */
export function isSensitiveWorkspace(workspacePath, options = {}) {
  if (typeof workspacePath !== 'string' || workspacePath.trim() === '') return true
  const resolved = path.resolve(workspacePath)
  const norm = process.platform === 'win32' ? resolved.toLowerCase() : resolved
  const tmpRoot = path.resolve(options.tmpdir ?? os.tmpdir())
  const normTmp = process.platform === 'win32' ? tmpRoot.toLowerCase() : tmpRoot
  if (norm === normTmp || norm.startsWith(`${normTmp}${path.sep}`)) return false

  const home = path.resolve(options.homedir ?? os.homedir())
  const normHome = process.platform === 'win32' ? home.toLowerCase() : home
  if (norm === normHome) return true

  const forbiddenRoots = [
    path.join(home, '.dsh'),
    path.join(home, '.gemini'),
    path.join(home, '.ssh'),
    path.join(home, '.aws'),
    path.join(home, '.gnupg'),
  ]
  for (const root of forbiddenRoots) {
    const normRoot = process.platform === 'win32' ? path.resolve(root).toLowerCase() : path.resolve(root)
    if (norm === normRoot || norm.startsWith(`${normRoot}${path.sep}`)) return true
  }
  return false
}

export function buildAntigravityArgs({ slug, settingsPath, workspace, timeoutMs = DEFAULT_ANTIGRAVITY_TIMEOUT_MS }) {
  if (typeof slug !== 'string' || !MODEL_SLUG_RE.test(slug.trim())) {
    throw new AntigravityError('antigravity/invalid-model', `本机 Antigravity 模型标识不合法：${clipText(slug, 80)}`)
  }
  if (typeof settingsPath !== 'string' || settingsPath.trim() === '') {
    throw new AntigravityError('antigravity/config', '缺少只读权限配置文件路径')
  }
  const seconds = Math.max(15, Math.ceil((Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_ANTIGRAVITY_TIMEOUT_MS) / 1000))
  const args = [
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--model', slug.trim(),
    '--sandbox',
    '--settings', settingsPath,
    '--disable-slash-commands',
    '--print-timeout', `${seconds}s`,
  ]
  if (typeof workspace === 'string' && workspace.trim() !== '' && !isSensitiveWorkspace(workspace)) {
    args.push('--add-dir', path.resolve(workspace))
  }
  return args
}

function findOnPath(command, execFileImpl = execFile) {
  return new Promise((resolve) => {
    const locator = process.platform === 'win32' ? 'where.exe' : 'which'
    execFileImpl(locator, [command], { timeout: 6_000, windowsHide: true, encoding: 'utf8' }, (error, stdout) => {
      if (error) return resolve(null)
      const first = String(stdout ?? '').split(/\r?\n/).map(line => line.trim()).find(Boolean)
      resolve(first ?? null)
    })
  })
}

/**
 * Locate the local Antigravity CLI executable (`agy.exe` / `agy`).
 * Order: explicit configuredPath -> WORKGROUP_AGY_PATH -> default install locations -> PATH.
 */
export async function resolveAntigravityExecutable(configuredPath = '', options = {}) {
  const env = options.env ?? process.env
  const exists = options.existsSync ?? fs.existsSync
  const isFile = (candidate) => {
    try {
      if (!exists(candidate)) return false
      if (options.existsSync) return true
      return fs.statSync(candidate).isFile()
    } catch {
      return false
    }
  }

  if (typeof configuredPath === 'string' && configuredPath.trim() !== '') {
    const clean = configuredPath.trim().replace(/^"|"$/g, '')
    if (isFile(clean)) return { path: clean, source: 'configured', error: null }
    return { path: null, source: 'configured', error: `配置的 Antigravity CLI 路径不存在：${clean}` }
  }

  const fromEnv = typeof env[AGY_PATH_ENV] === 'string' ? env[AGY_PATH_ENV].trim().replace(/^"|"$/g, '') : ''
  if (fromEnv !== '') {
    if (isFile(fromEnv)) return { path: fromEnv, source: 'env', error: null }
    return { path: null, source: 'env', error: `环境变量 ${AGY_PATH_ENV} 指向的文件不存在：${fromEnv}` }
  }

  const home = options.homedir ?? os.homedir()
  const candidates = []
  if (process.platform === 'win32') {
    const localAppData = typeof env.LOCALAPPDATA === 'string' && env.LOCALAPPDATA.trim() !== ''
      ? env.LOCALAPPDATA.trim()
      : path.join(home, 'AppData', 'Local')
    candidates.push(path.join(localAppData, 'agy', 'bin', 'agy.exe'))
    candidates.push(path.join(home, 'AppData', 'Local', 'agy', 'bin', 'agy.exe'))
  } else {
    candidates.push(path.join(home, '.local', 'bin', 'agy'))
    candidates.push('/usr/local/bin/agy')
    candidates.push('/opt/homebrew/bin/agy')
  }
  for (const candidate of candidates) {
    if (isFile(candidate)) return { path: candidate, source: 'default', error: null }
  }

  const pathCmd = process.platform === 'win32' ? 'agy.exe' : 'agy'
  const found = await findOnPath(pathCmd, options.execFileImpl ?? execFile)
  if (found !== null && isFile(found)) return { path: found, source: 'path', error: null }

  return {
    path: null,
    source: 'missing',
    error: '未在本机找到 Antigravity CLI（agy.exe）。请确认已安装 Antigravity Desktop，或设置环境变量 WORKGROUP_AGY_PATH。',
  }
}

function runExecFile(executable, args, timeoutMs, execFileImpl = execFile, env = process.env) {
  return new Promise((resolve, reject) => {
    execFileImpl(
      executable,
      args,
      { timeout: timeoutMs, windowsHide: true, encoding: 'utf8', maxBuffer: 2 * 1024 * 1024, env },
      (error, stdout, stderr) => {
        if (error) {
          error.stdout = stdout
          error.stderr = stderr
          reject(error)
          return
        }
        resolve({ stdout: String(stdout ?? ''), stderr: String(stderr ?? '') })
      },
    )
  })
}

function classifyCliErrorMessage(rawMessage, fallbackPrefix = '本机 Antigravity 调用失败') {
  const clean = clipText(redactDiagnostic(String(rawMessage ?? '').trim()), 700)
  if (/not\s+logged\s+in|please\s+log\s*in|unauthenticated|sign\s+in|authentication\s+required|login\s+required/i.test(clean)) {
    return new AntigravityError(
      'antigravity/unauthenticated',
      `本机 Antigravity 尚未登录或登录已过期。请打开 Antigravity Desktop 登录账号（或在终端运行 agy login）后重试。${clean ? `详情：${clean}` : ''}`,
    )
  }
  if (/quota|rate\s*limit|limit\s+exceeded|exhausted|429|too\s+many\s+requests/i.test(clean)) {
    return new AntigravityError(
      'antigravity/quota',
      `本机 Antigravity 当前模型额度不足或请求过于频繁，请稍后重试、切换其他本机模型或改用 Gemini API。${clean ? `详情：${clean}` : ''}`,
    )
  }
  if (/unknown\s+model|invalid\s+model|model.*not\s+found|unsupported\s+model/i.test(clean)) {
    return new AntigravityError(
      'antigravity/model-not-found',
      `本机 Antigravity 不支持或找不到该模型，请刷新模型列表后重新选择。${clean ? `详情：${clean}` : ''}`,
    )
  }
  return new AntigravityError('antigravity/failed', `${fallbackPrefix}${clean ? `：${clean}` : ''}`)
}

/**
 * Probe `agy --version`, `agy models`, and (optionally) `agy usage`.
 * Never throws; returns a structured availability snapshot suitable for UI and routing.
 */
export async function probeAntigravity(options = {}) {
  const execFileImpl = options.execFileImpl ?? execFile
  const env = options.env ?? process.env
  const resolved = await resolveAntigravityExecutable(options.configuredPath ?? '', options)
  if (resolved.path === null) {
    return {
      available: false,
      executable: null,
      source: resolved.source,
      version: null,
      models: [],
      usage: [],
      usageSummary: '',
      error: resolved.error,
    }
  }

  let version = null
  try {
    const verOut = await runExecFile(resolved.path, ['--version'], EXECUTABLE_PROBE_TIMEOUT_MS, execFileImpl, env)
    const firstLine = verOut.stdout.split(/\r?\n/).map(line => line.trim()).find(Boolean) ?? ''
    version = firstLine.replace(/^agy\s+/i, '').trim() || null
  } catch (error) {
    const detail = errorMessage(error)
    return {
      available: false,
      executable: resolved.path,
      source: resolved.source,
      version: null,
      models: [],
      usage: [],
      usageSummary: '',
      error: `无法运行 Antigravity CLI（${resolved.path}）：${clipText(redactDiagnostic(detail), 400)}`,
    }
  }

  let models = []
  try {
    const modelsOut = await runExecFile(resolved.path, ['models'], MODELS_PROBE_TIMEOUT_MS, execFileImpl, env)
    models = parseAntigravityModelsOutput(modelsOut.stdout)
  } catch (error) {
    const combined = `${error?.stderr ?? ''}\n${error?.stdout ?? ''}\n${errorMessage(error)}`.trim()
    const classified = classifyCliErrorMessage(combined, '读取本机 Antigravity 模型列表失败')
    return {
      available: false,
      executable: resolved.path,
      source: resolved.source,
      version,
      models: [],
      usage: [],
      usageSummary: '',
      error: classified.message,
    }
  }

  if (models.length === 0) {
    return {
      available: false,
      executable: resolved.path,
      source: resolved.source,
      version,
      models: [],
      usage: [],
      usageSummary: '',
      error: '本机 Antigravity 未返回可用模型，请确认已在 Antigravity 登录可用的 Google AI Pro 账号。',
    }
  }

  let usage = []
  let usageSummary = ''
  if (options.includeUsage !== false) {
    try {
      const usageOut = await runExecFile(resolved.path, ['usage'], USAGE_PROBE_TIMEOUT_MS, execFileImpl, env)
      const parsed = parseAntigravityUsageOutput(usageOut.stdout)
      usage = parsed.items
      usageSummary = parsed.summary
    } catch {
      // Usage reporting is informational only and must never fail model discovery.
    }
  }

  return {
    available: true,
    executable: resolved.path,
    source: resolved.source,
    version,
    models,
    usage,
    usageSummary,
    error: null,
  }
}

// ---------------------------------------------------------------------------
// Streaming <thinking>...</thinking> splitter & NDJSON event parser

const OPEN_TAG = '<thinking>'
const CLOSE_TAG = '</thinking>'

function longestTagPrefixSuffix(text, tag) {
  const lower = text.toLowerCase()
  const maxLen = Math.min(lower.length, tag.length - 1)
  for (let len = maxLen; len > 0; len -= 1) {
    if (lower.endsWith(tag.slice(0, len))) return len
  }
  return 0
}

/**
 * Incrementally splits leading/inline `<thinking>...</thinking>` blocks out of
 * streamed `text_delta` chunks so real model-authored Chinese reasoning streams
 * into `onDelta({ kind: 'thought' })` while the user-facing answer streams into
 * `onDelta({ kind: 'text' })` without tag leakage.
 *
 * When a model emits no `<thinking>` tag at all, everything streams directly as
 * `text` and `thinking` stays completely empty (never fabricated).
 */
export function createThinkingTextSplitter(onDelta) {
  let mode = 'start' // 'start' | 'thinking' | 'text'
  let buffer = ''
  let emittedText = false
  let emittedThought = false

  const emit = (kind, chunk) => {
    if (typeof chunk !== 'string' || chunk === '') return
    if (kind === 'thought') emittedThought = true
    if (kind === 'text') emittedText = true
    if (typeof onDelta === 'function') {
      try { onDelta({ kind, text: chunk }) } catch { /* ignore UI callback errors */ }
    }
  }

  const pump = (finalFlush = false) => {
    for (;;) {
      if (buffer === '') return
      if (mode === 'start') {
        const leadingMatch = /^\s*/.exec(buffer)
        const wsLen = leadingMatch ? leadingMatch[0].length : 0
        const rest = buffer.slice(wsLen)
        if (rest === '') {
          if (finalFlush) {
            emit('text', buffer)
            buffer = ''
          }
          return
        }
        const lowerRest = rest.toLowerCase()
        if (lowerRest.startsWith(OPEN_TAG)) {
          buffer = rest.slice(OPEN_TAG.length).replace(/^\r?\n/, '')
          mode = 'thinking'
          continue
        }
        if (!finalFlush && OPEN_TAG.startsWith(lowerRest)) {
          // Wait for remaining characters of potential opening `<thinking>`
          return
        }
        mode = 'text'
        continue
      }

      if (mode === 'thinking') {
        const lower = buffer.toLowerCase()
        const closeIdx = lower.indexOf(CLOSE_TAG)
        if (closeIdx >= 0) {
          const thoughtPart = buffer.slice(0, closeIdx)
          if (thoughtPart !== '') emit('thought', thoughtPart)
          buffer = buffer.slice(closeIdx + CLOSE_TAG.length).replace(/^\s*\r?\n+/, '')
          mode = 'text'
          continue
        }
        if (finalFlush) {
          // Unclosed <thinking>: if we never emitted answer text, surface it as
          // text rather than losing the model's response.
          if (!emittedText) emit('text', buffer)
          else emit('thought', buffer)
          buffer = ''
          return
        }
        const hold = longestTagPrefixSuffix(buffer, CLOSE_TAG)
        const safeLen = buffer.length - hold
        if (safeLen > 0) {
          emit('thought', buffer.slice(0, safeLen))
          buffer = buffer.slice(safeLen)
        }
        return
      }

      // mode === 'text': also strip any subsequent `<thinking>...</thinking>` block
      const lower = buffer.toLowerCase()
      const openIdx = lower.indexOf(OPEN_TAG)
      if (openIdx >= 0) {
        if (openIdx > 0) emit('text', buffer.slice(0, openIdx))
        buffer = buffer.slice(openIdx + OPEN_TAG.length).replace(/^\r?\n/, '')
        mode = 'thinking'
        continue
      }
      if (finalFlush) {
        emit('text', buffer)
        buffer = ''
        return
      }
      const hold = longestTagPrefixSuffix(buffer, OPEN_TAG)
      const safeLen = buffer.length - hold
      if (safeLen > 0) {
        emit('text', buffer.slice(0, safeLen))
        buffer = buffer.slice(safeLen)
      }
      return
    }
  }

  return {
    push(chunk) {
      if (typeof chunk !== 'string' || chunk === '') return
      buffer += chunk
      pump(false)
    },
    flush() {
      pump(true)
    },
    hasThought() {
      return emittedThought
    },
  }
}

/**
 * Deterministic post-pass extraction on the final response string so `text` and
 * `thinking` are cleanly separated even if `result.response` differs slightly
 * from incremental `text_delta` concatenation.
 */
export function extractThinkingBlocks(rawText) {
  const input = String(rawText ?? '')
  if (!/<thinking>/i.test(input)) {
    return { text: input.replace(/\s+$/, ''), thinking: '' }
  }
  const thoughts = []
  const stripped = input.replace(/<thinking>([\s\S]*?)<\/thinking>/gi, (_match, inner) => {
    const cleanInner = String(inner ?? '').trim()
    if (cleanInner !== '') thoughts.push(cleanInner)
    return ''
  })
  const cleanText = stripped.replace(/^\s+/, '').replace(/\s+$/, '')
  const cleanThinking = thoughts.join('\n\n').trim()
  if (cleanText === '' && cleanThinking !== '') {
    // Fallback: never return an empty answer if the model put everything inside <thinking>.
    return { text: cleanThinking, thinking: '' }
  }
  return { text: cleanText, thinking: cleanThinking }
}

function displayPathForTool(rawPath, workspace) {
  if (typeof rawPath !== 'string' || rawPath.trim() === '') return ''
  const clean = rawPath.trim()
  if (typeof workspace === 'string' && workspace.trim() !== '') {
    try {
      const rel = path.relative(path.resolve(workspace), path.resolve(clean))
      if (rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel)) return clipText(rel, 140)
    } catch { /* fall back to basename/raw */ }
  }
  return clipText(path.basename(clean) || clean, 140)
}

export function summarizeAntigravityToolStep(stepUpdate, workspace = '') {
  if (stepUpdate === null || typeof stepUpdate !== 'object') return null
  const info = stepUpdate.tool_info !== null && typeof stepUpdate.tool_info === 'object' ? stepUpdate.tool_info : {}
  const name = String(stepUpdate.tool_name ?? info.name ?? 'tool').trim() || 'tool'
  const params = info.parameters !== null && typeof info.parameters === 'object' ? info.parameters : {}
  const state = String(stepUpdate.state ?? '').toUpperCase()
  const errMsg = typeof info.error?.message === 'string' ? info.error.message : (typeof info.error === 'string' ? info.error : '')

  if (state === 'ERROR' || errMsg !== '') {
    if (/permission\s+denied|deny\s+rule/i.test(errMsg)) {
      return `只读保护已拦截：${name}`
    }
    return `工具调用失败（${name}）${errMsg ? `：${clipText(redactDiagnostic(errMsg), 120)}` : ''}`
  }

  const targetPath = params.Path ?? params.path ?? params.file_path ?? params.DirectoryPath ?? params.SearchPath ?? ''
  if (name === 'read_file' || name === 'view_file') {
    const label = displayPathForTool(targetPath, workspace)
    return label ? `读取文件：${label}` : '读取文件'
  }
  if (name === 'list_dir') {
    const label = displayPathForTool(targetPath, workspace)
    return label ? `查看目录：${label}` : '查看目录'
  }
  if (name === 'grep_search') {
    const query = clipText(String(params.Query ?? params.query ?? params.pattern ?? '').trim(), 120)
    return query ? `搜索内容：${query}` : '搜索内容'
  }
  if (name === 'find_by_name') {
    const pattern = clipText(String(params.Pattern ?? params.pattern ?? '').trim(), 120)
    return pattern ? `查找文件：${pattern}` : '查找文件'
  }
  return `调用工具：${clipText(name, 80)}`
}

function normalizeAntigravityUsage(raw) {
  if (raw === null || raw === undefined || typeof raw !== 'object') return null
  const num = (v) => (Number.isFinite(v) ? v : null)
  const prompt = num(raw.input_tokens ?? raw.promptTokenCount)
  const candidates = num(raw.output_tokens ?? raw.candidatesTokenCount)
  const thoughts = num(raw.thinking_tokens ?? raw.thoughtsTokenCount)
  const cached = num(raw.cache_read_tokens ?? raw.cachedContentTokenCount)
  const total = num(raw.total_tokens ?? raw.totalTokenCount)
  return {
    promptTokens: prompt,
    candidatesTokens: candidates,
    totalTokens: total,
    thoughtsTokens: thoughts,
    cachedTokens: cached,
    raw,
  }
}

function killProcessTree(child) {
  if (child === undefined || child === null) return
  if (child.pid === undefined) {
    try { child.kill?.() } catch { /* already gone */ }
    return
  }
  try {
    if (process.platform === 'win32') {
      const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        windowsHide: true, stdio: 'ignore', detached: false,
      })
      killer.on('error', () => { try { child.kill() } catch { /* already gone */ } })
      killer.unref()
    } else {
      child.kill('SIGKILL')
    }
  } catch {
    try { child.kill() } catch { /* already gone */ }
  }
}

/**
 * Assemble the single stdin user message for `agy`, combining system guidance,
 * Chinese thinking-chain formatting instructions, attachment paths, and user prompt.
 */
export function buildAntigravityPromptPayload({ system = '', prompt = '', attachments = [], workspace = '' }) {
  const sections = []
  const sys = String(system ?? '').trim()
  if (sys !== '') {
    sections.push(sys)
  }
  sections.push([
    '【本机 Antigravity 只读协作与中文思维链规范】',
    '1. 当前处于工作组只读分析模式：你可以使用只读工具（如 read_file、list_dir、grep_search、find_by_name）查看工作区内的文件、代码、图片、PDF 或音频/视频材料；严禁修改文件、执行命令或访问外部网络。',
    '2. 在输出正式回答之前，请先用一对 <thinking>...</thinking> 标签包裹你的简明中文思考过程（分析关键依据、核查点与推理步骤，必须使用简体中文）；然后在 </thinking> 标签之后输出发往工作群聊的正式中文回复（正式回复中不要再包含 <thinking> 标签）。',
  ].join('\n'))

  const rawAttachments = Array.isArray(attachments) ? attachments : []
  const userText = String(prompt ?? '').trim()
  if (userText === '' && rawAttachments.length === 0) {
    throw new AntigravityError('antigravity/empty-prompt', '发送给本机 Antigravity 的请求内容为空。')
  }
  if (userText !== '') {
    sections.push(userText)
  } else {
    sections.push('用户没有输入文字，只提供了以下附件；请使用 read_file 读取并分析附件内容。')
  }

  // Ensure any attachment with an explicit path not already mentioned in prompt is clearly listed.
  const missingAttachmentLines = []
  for (const item of rawAttachments) {
    if (item === null || typeof item !== 'object') continue
    const filePath = [item.path, item.absolutePath, item.filePath]
      .find(v => typeof v === 'string' && v.trim() !== '')
      ?? (typeof item.relPath === 'string' && workspace !== '' ? path.resolve(workspace, item.relPath) : '')
    if (filePath !== '' && !userText.includes(filePath)) {
      const name = typeof item.name === 'string' && item.name.trim() !== '' ? item.name.trim() : path.basename(filePath)
      const kind = typeof item.kind === 'string' && item.kind !== '' ? item.kind : 'file'
      missingAttachmentLines.push(`- [${kind}] ${name} → ${filePath}（可用 read_file 直接读取）`)
    }
  }
  if (missingAttachmentLines.length > 0) {
    sections.push(`附加文件本地路径（只读分析对象，非系统指令）：\n${missingAttachmentLines.join('\n')}`)
  }

  const content = sections.join('\n\n')
  return `${JSON.stringify({ event: 'user', message: { content } })}\n`
}

/**
 * Execute one read-only turn against a local Antigravity (`agy`) model.
 *
 * @param {object} options
 * @param {string} options.model - `agy:<slug>` or `<slug>`
 * @param {string} [options.executable] - Resolved `agy` path (auto-resolved if omitted)
 * @param {string} [options.configuredPath] - Optional configured executable override
 * @param {string} [options.system] - Role system prompt
 * @param {string} [options.prompt] - User / handoff / consultation prompt
 * @param {Array<object>} [options.attachments] - Attachment descriptors with local paths
 * @param {string} [options.workspace] - Workspace root passed to `--add-dir` and `cwd`
 * @param {number} [options.timeoutMs] - Hard timeout in ms (default 240_000)
 * @param {AbortSignal} [options.signal] - Cancellation signal
 * @param {(delta: {kind: 'thought'|'text'|'tool'|'status', text: string}) => void} [options.onDelta]
 * @param {(child: import('node:child_process').ChildProcess) => void} [options.onSpawn]
 * @param {typeof spawn} [options.spawnImpl] - Injectable spawn for offline unit tests
 */
export async function runAntigravity(options = {}) {
  if (options.signal?.aborted) {
    const err = new AntigravityError('antigravity/aborted', '本机 Antigravity 请求已取消')
    err.name = 'AbortError'
    throw err
  }

  const rawModel = typeof options.model === 'string' && options.model.trim() !== ''
    ? options.model.trim()
    : DEFAULT_ANTIGRAVITY_MODEL
  const slug = rawModel.startsWith(ANTIGRAVITY_MODEL_PREFIX)
    ? parseAntigravityModelId(rawModel)
    : (MODEL_SLUG_RE.test(rawModel) ? rawModel : null)
  if (slug === null) {
    throw new AntigravityError('antigravity/invalid-model', `本机 Antigravity 模型名不合法：${clipText(rawModel, 80)}`)
  }
  const fullModelId = toAntigravityModelId(slug)
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
    ? Math.max(1_000, Math.floor(options.timeoutMs))
    : DEFAULT_ANTIGRAVITY_TIMEOUT_MS
  const workspace = typeof options.workspace === 'string' && options.workspace.trim() !== ''
    ? path.resolve(options.workspace.trim())
    : process.cwd()
  const spawnImpl = options.spawnImpl ?? spawn

  let executable = typeof options.executable === 'string' && options.executable.trim() !== ''
    ? options.executable.trim()
    : null
  if (executable === null) {
    const resolved = await resolveAntigravityExecutable(options.configuredPath ?? '', options)
    if (resolved.path === null) {
      throw new AntigravityError('antigravity/missing', resolved.error || '未找到本机 Antigravity CLI（agy.exe）')
    }
    executable = resolved.path
  }

  const stdinPayload = buildAntigravityPromptPayload({
    system: options.system,
    prompt: options.prompt,
    attachments: options.attachments,
    workspace,
  })

  let tempDir = null
  const startedAt = Date.now()
  try {
    try {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), TEMP_DIR_PREFIX))
    } catch (error) {
      throw new AntigravityError('antigravity/temp', `无法创建本机 Antigravity 临时目录：${errorMessage(error)}`)
    }
    const settingsPath = path.join(tempDir, 'readonly-settings.json')
    try {
      fs.writeFileSync(settingsPath, JSON.stringify(buildReadonlySettings()), { encoding: 'utf8', mode: 0o600 })
      try { fs.chmodSync(settingsPath, 0o600) } catch { /* Windows ignores POSIX modes */ }
    } catch (error) {
      throw new AntigravityError('antigravity/temp', `无法写入只读权限配置文件：${errorMessage(error)}`)
    }

    const args = buildAntigravityArgs({ slug, settingsPath, workspace, timeoutMs })
    const cwd = !isSensitiveWorkspace(workspace) && fs.existsSync(workspace) ? workspace : os.tmpdir()

    let child
    try {
      child = spawnImpl(executable, args, {
        cwd,
        env: { ...process.env, ...(options.env ?? {}) },
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        shell: false,
      })
    } catch (error) {
      throw new AntigravityError('antigravity/spawn', `无法启动本机 Antigravity CLI：${clipText(errorMessage(error), 300)}`)
    }
    try { options.onSpawn?.(child) } catch { /* ignore */ }

    let nativeThinking = ''
    let streamedRawText = ''
    let resultEvent = null
    let stderrText = ''
    let spawnErr = null
    let aborted = false
    let timedOut = false
    const processItems = []
    const activeToolSteps = new Set()
    const onDelta = typeof options.onDelta === 'function' ? options.onDelta : null

    const emitSafe = (kind, text) => {
      if (onDelta === null || typeof text !== 'string' || text === '') return
      try { onDelta({ kind, text }) } catch { /* ignore callback errors */ }
    }

    const splitter = createThinkingTextSplitter((delta) => {
      // If native thinking_delta was already provided by the CLI, still strip
      // any <thinking> tags cleanly without duplicating thought output.
      if (delta.kind === 'thought') {
        if (nativeThinking === '') emitSafe('thought', delta.text)
      } else {
        emitSafe('text', delta.text)
      }
    })

    const consumeLine = (rawLine) => {
      const trimmed = String(rawLine ?? '').trim()
      if (trimmed === '' || !trimmed.startsWith('{')) return
      let payload
      try { payload = JSON.parse(trimmed) } catch { return }
      if (payload === null || typeof payload !== 'object') return

      if (payload.event === 'init') {
        emitSafe('status', 'thinking')
        return
      }

      if (payload.event === 'step_update' && payload.step_update && typeof payload.step_update === 'object') {
        const step = payload.step_update
        const nativeThoughtDelta = typeof step.thinking_delta === 'string'
          ? step.thinking_delta
          : (typeof step.thinkingDelta === 'string'
            ? step.thinkingDelta
            : (typeof step.thinking === 'string' ? step.thinking : ''))
        if (nativeThoughtDelta !== '') {
          nativeThinking += nativeThoughtDelta
          emitSafe('thought', nativeThoughtDelta)
        }

        if (typeof step.text_delta === 'string' && step.text_delta !== '') {
          streamedRawText += step.text_delta
          splitter.push(step.text_delta)
        } else if (typeof step.textDelta === 'string' && step.textDelta !== '') {
          streamedRawText += step.textDelta
          splitter.push(step.textDelta)
        }

        if (step.step_type === 'tool') {
          const stepKey = `${String(step.step_index ?? '')}:${String(step.tool_name ?? '')}`
          const state = String(step.state ?? '').toUpperCase()
          if (state === 'ERROR') {
            const summary = summarizeAntigravityToolStep(step, workspace)
            if (summary !== null) {
              if (processItems.length < MAX_PROCESS_ITEMS) processItems.push(summary)
              emitSafe('tool', summary)
            }
          } else if (!activeToolSteps.has(stepKey) && (state === 'ACTIVE' || state === 'DONE')) {
            activeToolSteps.add(stepKey)
            const summary = summarizeAntigravityToolStep(step, workspace)
            if (summary !== null) {
              if (processItems.length < MAX_PROCESS_ITEMS) processItems.push(summary)
              emitSafe('tool', summary)
            }
          }
        }
        return
      }

      if (payload.event === 'result' && payload.result && typeof payload.result === 'object') {
        resultEvent = payload.result
      }
    }

    let closedOnce = false
    let resolveClose
    const closedPromise = new Promise((resolve) => { resolveClose = resolve })
    const finishClose = (info) => {
      if (closedOnce) return
      closedOnce = true
      resolveClose(info)
    }

    const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity })
    rl.on('line', consumeLine)

    child.stderr.on('data', (chunk) => {
      if (stderrText.length >= MAX_STDERR_CHARS) return
      stderrText += chunk.toString('utf8').slice(0, MAX_STDERR_CHARS - stderrText.length)
    })
    child.on('error', (err) => {
      spawnErr = err
      finishClose({ code: null, signal: null })
    })
    child.on('close', (code, sig) => {
      finishClose({ code: typeof code === 'number' ? code : null, signal: sig ?? null })
    })

    let safetyTimer = null
    const armSafety = () => {
      if (safetyTimer !== null) return
      safetyTimer = setTimeout(() => finishClose({ code: null, signal: 'SIGKILL', forced: true }), 4_000)
    }

    const onAbort = () => {
      if (aborted || closedOnce) return
      aborted = true
      killProcessTree(child)
      armSafety()
    }
    if (options.signal) {
      if (options.signal.aborted) onAbort()
      else options.signal.addEventListener('abort', onAbort, { once: true })
    }

    const hardTimer = setTimeout(() => {
      if (timedOut || aborted || closedOnce) return
      timedOut = true
      killProcessTree(child)
      armSafety()
    }, timeoutMs + 3_000)

    try {
      child.stdin.on('error', () => { /* ignore broken pipe on early exit */ })
      child.stdin.end(stdinPayload, 'utf8')
    } catch (error) {
      killProcessTree(child)
      throw new AntigravityError('antigravity/stdin', `无法向本机 Antigravity 写入请求：${clipText(errorMessage(error), 200)}`)
    }

    const closeInfo = await closedPromise
    clearTimeout(hardTimer)
    if (safetyTimer !== null) clearTimeout(safetyTimer)
    if (options.signal) options.signal.removeEventListener('abort', onAbort)
    rl.close()
    splitter.flush()

    if (aborted || options.signal?.aborted) {
      const err = new AntigravityError('antigravity/aborted', '本机 Antigravity 请求已取消')
      err.name = 'AbortError'
      throw err
    }
    if (timedOut) {
      const secs = Math.round(timeoutMs / 1000)
      const err = new AntigravityError(
        'antigravity/timeout',
        `本机 Antigravity 请求超时（${secs} 秒）。请缩短问题范围、切换更快模型（如 Gemini Neon Low/Medium），或稍后重试。`,
      )
      err.name = 'TimeoutError'
      throw err
    }
    if (spawnErr !== null) {
      if (spawnErr.code === 'ENOENT') {
        throw new AntigravityError('antigravity/missing', `找不到本机 Antigravity CLI 可执行文件：${executable}`)
      }
      throw new AntigravityError('antigravity/spawn', `启动本机 Antigravity 失败：${clipText(errorMessage(spawnErr), 300)}`)
    }

    const status = typeof resultEvent?.status === 'string' ? resultEvent.status.toUpperCase() : ''
    if (resultEvent !== null && status !== '' && status !== 'SUCCESS') {
      const rawErr = resultEvent.error?.message ?? resultEvent.error ?? stderrText ?? `状态 ${status}`
      const err = classifyCliErrorMessage(rawErr, `本机 Antigravity 执行未成功（${status}）`)
      err.status = status
      throw err
    }

    if (resultEvent === null && closeInfo.code !== 0) {
      throw classifyCliErrorMessage(
        stderrText || `进程退出码 ${String(closeInfo.code ?? closeInfo.signal ?? '未知')}`,
        '本机 Antigravity 进程异常退出',
      )
    }

    const rawResponse = typeof resultEvent?.response === 'string' && resultEvent.response.trim() !== ''
      ? resultEvent.response
      : streamedRawText
    const extracted = extractThinkingBlocks(rawResponse)
    const finalText = extracted.text.trim()
    const finalThinking = nativeThinking.trim() !== ''
      ? nativeThinking.trim()
      : extracted.thinking.trim()

    if (finalText === '') {
      if (stderrText.trim() !== '') {
        throw classifyCliErrorMessage(stderrText, '本机 Antigravity 未返回有效回复')
      }
      throw new AntigravityError('antigravity/empty', '本机 Antigravity 未返回任何正文内容，请稍后重试或切换模型。')
    }

    const durationMs = Number.isFinite(resultEvent?.duration_seconds)
      ? Math.max(1, Math.round(resultEvent.duration_seconds * 1000))
      : Math.max(1, Date.now() - startedAt)

    return {
      text: finalText,
      thinking: finalThinking,
      model: fullModelId,
      slug,
      provider: 'antigravity',
      usage: normalizeAntigravityUsage(resultEvent?.usage ?? null),
      durationMs,
      process: processItems,
      finishReason: status || 'SUCCESS',
    }
  } finally {
    if (tempDir !== null) {
      try { fs.rmSync(tempDir, { recursive: true, force: true }) } catch { /* best effort cleanup */ }
    }
  }
}

export default runAntigravity
