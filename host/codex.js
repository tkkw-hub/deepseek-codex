/**
 * Local Codex runner used by the workgroup.  It drives the installed Codex
 * CLI's non-interactive JSON mode, streams small process summaries for the
 * chat window, and extracts usage-limit details so the caller can schedule a
 * later automatic retry.
 */

import { spawn, execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { detectQuotaLimit } from './quota.js'

const WINDOWS_LAUNCH_TIMEOUT_MS = 20_000

function truncate(value, max = 220) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** Human-readable duration for timeout messages and settings summaries. */
export function formatCodexDuration(ms) {
  const value = Number(ms)
  if (!Number.isFinite(value) || value <= 0) return '0 秒'
  if (value >= 60 * 60_000) {
    const hours = Math.round((value / (60 * 60_000)) * 10) / 10
    return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} 小时`
  }
  if (value >= 60_000) return `${Math.max(1, Math.round(value / 60_000))} 分钟`
  return `${Math.max(1, Math.round(value / 1000))} 秒`
}

function logLine(log, line) {
  try { log?.write(`${line}\n`) } catch { /* a diagnostic log must never break a run */ }
}

function appendSummary(update, text) {
  const value = truncate(text, 300)
  if (value.length === 0) return
  update({ kind: 'process', text: value })
}

/**
 * Turn one Codex JSONL item into a compact process line for the chat UI.
 * Returns a short progress label when one is available.
 */
function processItem(item, phase, update) {
  if (item === null || typeof item !== 'object') return undefined
  const type = String(item.type ?? '')
  const status = typeof item.status === 'string' ? item.status : undefined

  if (type === 'command_execution') {
    const command = item.command ?? item.command_line ?? item.commandText ?? ''
    if (phase === 'started') {
      appendSummary(update, `$ ${command}`)
      return command === '' ? '运行命令' : `运行命令：${truncate(command, 90)}`
    }
    if (status === 'failed' || (typeof item.exit_code === 'number' && item.exit_code !== 0)) {
      appendSummary(update, `命令失败（退出码 ${String(item.exit_code ?? '?')}）：${truncate(command, 150)}`)
    }
    return undefined
  }

  if (type === 'file_change') {
    if (phase !== 'completed') return '修改文件'
    const paths = Array.isArray(item.changes)
      ? item.changes.map(change => change?.path ?? change?.file ?? '').filter(Boolean)
      : Array.isArray(item.paths) ? item.paths
        : item.path !== undefined ? [item.path] : []
    appendSummary(update, paths.length > 0 ? `修改文件：${truncate(paths.join(', '), 220)}` : '修改文件')
    return '修改文件'
  }

  if (type === 'mcp_tool_call') {
    if (phase !== 'started') return undefined
    const server = item.server ?? item.serverName ?? ''
    const tool = item.tool ?? item.name ?? ''
    const label = [server, tool].filter(Boolean).join('.') || '外部工具'
    appendSummary(update, `调用工具：${truncate(label, 160)}`)
    return `调用工具：${truncate(label, 80)}`
  }

  if (type === 'web_search') {
    if (phase !== 'started') return undefined
    const query = item.query ?? item.arguments?.query ?? ''
    appendSummary(update, `联网搜索：${truncate(query || '(查询)', 180)}`)
    return `联网搜索：${truncate(query || '(查询)', 80)}`
  }

  return undefined
}

function reasoningItemText(item) {
  if (item === null || typeof item !== 'object') return ''
  if (typeof item.text === 'string' && item.text.trim() !== '') return item.text
  if (typeof item.summary === 'string' && item.summary.trim() !== '') return item.summary
  if (Array.isArray(item.summary)) {
    return item.summary
      .map(entry => (typeof entry === 'string' ? entry : (entry !== null && typeof entry === 'object' && typeof entry.text === 'string' ? entry.text : '')))
      .filter(Boolean)
      .join('\n')
  }
  return ''
}

function normalizeArgs(executable, cwd, sandboxMode, model, reasoningEffort) {
  return [
    '--ask-for-approval', 'never',
    '--sandbox', sandboxMode,
    'exec',
    '--json',
    '--skip-git-repo-check',
    '--cd', cwd,
    ...(typeof model === 'string' && model !== '' ? ['--model', model] : []),
    ...(typeof reasoningEffort === 'string' && reasoningEffort !== '' ? ['--effort', reasoningEffort] : []),
    '-',
  ]
}

function killProcessTree(child) {
  if (child === undefined || child === null) return
  if (child.pid === undefined) {
    // Used by the deterministic test doubles; real children always have a pid.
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
 * Run one Codex turn non-interactively.
 *
 * @param {object} options
 * @param {string} options.executable - Absolute Codex CLI executable path.
 * @param {string} options.cwd - Task workspace.
 * @param {string} options.prompt - Complete prompt; fed to stdin so no command-line length limit applies.
 * @param {string} [options.sandboxMode] - read-only, workspace-write, or danger-full-access.
 * @param {string} [options.model] - Optional Codex model override (for example gpt-6.3-astra).
 * @param {string} [options.reasoningEffort] - Optional Codex reasoning effort (for example persistent).
 * @param {AbortSignal} [options.signal]
 * @param {number} [options.timeoutMs]
 * @param {number} [options.idleTimeoutMs] - Kill after this long without any stdout/stderr output; 0 disables the idle watchdog.
 * @param {string} [options.logPath]
 * @param {(child: import('node:child_process').ChildProcessWithoutNullStreams) => void} [options.onSpawn]
 * @param {(update: { kind: 'progress' | 'process', text?: string, value?: string }) => void} [options.onUpdate]
 * @param {typeof spawn} [options.spawnImpl]
 */
export async function runCodex(options) {
  const {
    executable, cwd, prompt, sandboxMode = 'workspace-write', model = '', reasoningEffort = '', signal,
    timeoutMs = 4 * 60 * 60_000, idleTimeoutMs = 0,
    logPath, onSpawn, onUpdate, spawnImpl = spawn, env = {},
  } = options
  const startedAt = Date.now()
  const args = normalizeArgs(executable, cwd, sandboxMode, model, reasoningEffort)
  const errors = []
  const warnings = []
  const processLog = []
  const update = (entry) => {
    if (entry.kind === 'process') {
      if (processLog.length < 80) processLog.push(entry.text)
    }
    try { onUpdate?.(entry) } catch { /* UI progress is best effort */ }
  }

  let log = null
  if (logPath !== undefined && logPath !== null) {
    try {
      fs.mkdirSync(path.dirname(logPath), { recursive: true })
      log = fs.createWriteStream(logPath, { flags: 'w', encoding: 'utf8' })
    } catch { log = null }
  }
  logLine(log, `# codex workgroup run ${new Date(startedAt).toISOString()}`)
  logLine(log, `# argv: ${JSON.stringify([executable, ...args])}`)

  let child
  try {
    child = spawnImpl(executable, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    })
  } catch (error) {
    logLine(log, `# spawn failed: ${String(error)}`)
    if (log !== null) log.end()
    return {
      ok: false, exitCode: null, signal: null, threadId: null, finalText: '', errors: [String(error)],
      warnings: [], processLog: [], quota: null, timedOut: false, aborted: false,
      spawnError: String(error), durationMs: Date.now() - startedAt, logPath: logPath ?? null,
      sawTurnCompleted: false, sawTurnFailed: false,
    }
  }
  onSpawn?.(child)

  let threadId = null
  let finalText = ''
  let thinkingText = ''
  let lastCommentary = ''
  let sawTurnCompleted = false
  let sawTurnFailed = false
  let timedOut = false
  let timeoutKind = null
  let aborted = false
  let spawnError = null
  let stderr = ''
  let killSafetyTimer = null
  let resolveClose
  const closed = new Promise(resolve => { resolveClose = resolve })
  let closedOnce = false
  const finish = (value) => {
    if (closedOnce) return
    closedOnce = true
    resolveClose(value)
  }

  const consume = (line) => {
    touchActivity()
    logLine(log, line)
    const trimmed = line.trim()
    if (trimmed === '') return
    let event
    try { event = JSON.parse(trimmed) } catch { return }
    if (event === null || typeof event !== 'object') return
    switch (event.type) {
      case 'thread.started':
        if (typeof event.thread_id === 'string') threadId = event.thread_id
        break
      case 'turn.started':
        update({ kind: 'progress', text: '开始执行' })
        break
      case 'item.started': {
        const startedItem = event.item ?? {}
        if (startedItem.type === 'reasoning') {
          const text = reasoningItemText(startedItem)
          if (text !== '') {
            if (!thinkingText.includes(text)) thinkingText += `${thinkingText === '' ? '' : '\n\n'}${text}`
            update({ kind: 'thinking', text })
          }
        }
        const progress = processItem(event.item, 'started', update)
        if (progress !== undefined) update({ kind: 'progress', text: progress })
        break
      }
      case 'item.completed': {
        const item = event.item ?? {}
        if (item.type === 'reasoning') {
          const text = reasoningItemText(item)
          if (text !== '') {
            if (!thinkingText.includes(text)) thinkingText += `${thinkingText === '' ? '' : '\n\n'}${text}`
            update({ kind: 'thinking', text })
          }
        }
        if (item.type === 'agent_message' && typeof item.text === 'string' && item.text.trim() !== '') {
          if (item.phase === 'commentary') {
            thinkingText += `${thinkingText === '' ? '' : '\n\n'}${item.text}`
            lastCommentary = item.text
            update({ kind: 'thinking', text: item.text })
          } else {
            finalText = item.text
          }
        }
        if (item.type === 'error') {
          const message = String(item.message ?? '')
          if (item.severity === 'warning') warnings.push(message)
          else if (message.trim() !== '') errors.push(message)
        }
        const progress = processItem(item, 'completed', update)
        if (progress !== undefined) update({ kind: 'progress', text: progress })
        break
      }
      case 'item.updated':
        {
          const item = event.item ?? {}
          if (item.type === 'reasoning') {
            const text = reasoningItemText(item)
            if (text !== '' && !thinkingText.includes(text)) {
              thinkingText += `${thinkingText === '' ? '' : '\n\n'}${text}`
              update({ kind: 'thinking', text })
            }
          }
        }
        break
      case 'error': {
        const message = String(event.message ?? '')
        if (message.trim() !== '') errors.push(message)
        update({ kind: 'progress', text: truncate(message, 100) })
        break
      }
      case 'turn.failed': {
        sawTurnFailed = true
        const message = String(event.error?.message ?? event.message ?? 'Codex 回合失败')
        errors.push(message)
        update({ kind: 'progress', text: '执行失败' })
        break
      }
      case 'turn.completed':
        sawTurnCompleted = true
        break
      default:
        break
    }
  }

  const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity })
  rl.on('line', consume)
  child.stderr.on('data', (chunk) => {
    touchActivity()
    const text = chunk.toString('utf8')
    logLine(log, text.replace(/\n+$/, ''))
    if (stderr.length < 200_000) stderr += text
  })
  child.on('error', (error) => {
    spawnError = String(error)
    errors.push(spawnError)
    finish(null)
  })
  child.on('close', (code, signalName) => {
    finish({ exitCode: code, signalName })
  })

  let hardTimer = null
  let idleTimer = null
  const clearWatchdogs = () => {
    if (hardTimer !== null) { clearTimeout(hardTimer); hardTimer = null }
    if (idleTimer !== null) { clearTimeout(idleTimer); idleTimer = null }
  }
  const onTimeout = (kind) => {
    if (timedOut || aborted || closedOnce) return
    timedOut = true
    timeoutKind = kind
    if (kind === 'idle') {
      errors.push(`Codex 已超过 ${formatCodexDuration(idleTimeoutMs)}没有任何输出，可能已卡住，已终止。`)
      update({ kind: 'progress', text: '长时间无输出，正在终止' })
    } else {
      errors.push(`Codex 超过 ${formatCodexDuration(timeoutMs)}仍未结束，已达到单任务上限，已终止。`)
      update({ kind: 'progress', text: '达到单任务上限，正在终止' })
    }
    clearWatchdogs()
    killProcessTree(child)
    armKillSafetyTimer()
  }
  function touchActivity() {
    if (timedOut || aborted || closedOnce) return
    if (idleTimer !== null) clearTimeout(idleTimer)
    if (Number.isFinite(idleTimeoutMs) && idleTimeoutMs > 0) {
      idleTimer = setTimeout(() => onTimeout('idle'), Math.max(50, idleTimeoutMs))
    }
  }
  hardTimer = setTimeout(() => onTimeout('hard'), Math.max(50, timeoutMs))
  touchActivity()

  const onAbort = () => {
    aborted = true
    killProcessTree(child)
    armKillSafetyTimer()
  }
  if (signal !== undefined) {
    if (signal.aborted) onAbort()
    else signal.addEventListener('abort', onAbort, { once: true })
  }

  try {
    child.stdin?.end(prompt)
  } catch (error) {
    errors.push(`无法向 Codex 写入任务：${String(error)}`)
  }

  function armKillSafetyTimer() {
    if (killSafetyTimer !== null) return
    killSafetyTimer = setTimeout(() => finish({ exitCode: null, signalName: null, hardStop: true }), 15_000)
  }

  const result = await closed
  clearWatchdogs()
  if (killSafetyTimer !== null) clearTimeout(killSafetyTimer)
  if (signal !== undefined) signal.removeEventListener('abort', onAbort)
  rl.close()
  if (log !== null) {
    logLine(log, `# closed ${JSON.stringify(result)}`)
    log.end()
  }

  const exitCode = result?.exitCode ?? null
  if (finalText === '' && lastCommentary !== '') finalText = lastCommentary
  const semanticErrors = errors.filter(message => String(message).trim() !== '')
  // Only diagnostics count here. A task that merely talks about "usage limit"
  // must not be mistaken for Codex being rate-limited.
  const quotaText = [...semanticErrors, stderr].filter(Boolean).join('\n')
  const quota = detectQuotaLimit(quotaText, Date.now())
  const errorText = semanticErrors.length > 0
    ? semanticErrors[semanticErrors.length - 1]
    : (stderr.trim() !== '' ? truncate(stderr.trim().split(/\r?\n/).slice(-1)[0], 800) : '')

  const ok = exitCode === 0 && !timedOut && !aborted && !sawTurnFailed && quota === null
    && finalText.trim() !== ''
  return {
    ok,
    exitCode,
    signal: result?.signalName ?? null,
    threadId,
    finalText,
    thinking: thinkingText.trim().slice(0, 12_000),
    errors: semanticErrors,
    errorText: ok ? '' : (errorText || (timedOut ? '执行超时' : aborted ? '任务已取消' : 'Codex 未返回最终文本')),
    warnings,
    processLog,
    quota,
    timedOut,
    timeoutKind,
    aborted,
    spawnError,
    durationMs: Date.now() - startedAt,
    logPath: logPath ?? null,
    sawTurnCompleted,
    sawTurnFailed,
  }
}

/**
 * Resolve the Codex CLI shipped inside the installed Codex Desktop app.
 * The lookup is cached by the caller; a configured path wins.
 */
export async function resolveCodexExecutable(configuredPath) {
  if (typeof configuredPath === 'string' && configuredPath.trim() !== '') {
    const candidate = configuredPath.trim().replace(/^"|"$/g, '')
    if (fs.existsSync(candidate)) return { path: candidate, source: 'configured' }
    return { path: null, source: 'configured', error: `配置的 Codex 路径不存在：${candidate}` }
  }
  if (typeof process.env.CODEX_CLI_PATH === 'string' && fs.existsSync(process.env.CODEX_CLI_PATH)) {
    return { path: process.env.CODEX_CLI_PATH, source: 'env' }
  }
  if (process.platform !== 'win32') {
    const candidate = await findOnPath('codex')
    return candidate === null
      ? { path: null, source: 'path', error: '找不到 codex 命令' }
      : { path: candidate, source: 'path' }
  }

  const script = "(Get-AppxPackage -Name 'OpenAI.Codex' | Sort-Object Version -Descending | Select-Object -First 1).InstallLocation"
  try {
    const stdout = await new Promise((resolve, reject) => {
      execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
        timeout: WINDOWS_LAUNCH_TIMEOUT_MS, windowsHide: true, encoding: 'utf8', maxBuffer: 128 * 1024,
      }, (error, out) => { if (error) reject(error); else resolve(out) })
    })
    for (const location of String(stdout).split(/\r?\n/).map(line => line.trim()).filter(Boolean)) {
      const candidate = path.join(location, 'app', 'resources', 'codex.exe')
      if (fs.existsSync(candidate)) return { path: candidate, source: 'msix' }
    }
  } catch { /* fall through to PATH */ }

  // The app's versioned install directory is under WindowsApps; direct
  // enumeration is usually denied, but the installed CLI on PATH is still a
  // valid fallback when it exists.
  const pathCandidate = await findOnPath('codex.exe')
  if (pathCandidate !== null) return { path: pathCandidate, source: 'path' }
  return { path: null, source: 'msix', error: '找不到 OpenAI.Codex 安装或 codex.exe（可用 workgroup_control 设置 codexExecutable，或设置环境变量 CODEX_CLI_PATH）' }
}

function findOnPath(command) {
  return new Promise((resolve) => {
    const locator = process.platform === 'win32' ? 'where.exe' : 'which'
    execFile(locator, [command], { timeout: 8_000, windowsHide: true, encoding: 'utf8' }, (error, stdout) => {
      if (error) return resolve(null)
      const first = String(stdout).split(/\r?\n/).map(line => line.trim()).find(Boolean)
      resolve(first ?? null)
    })
  })
}
