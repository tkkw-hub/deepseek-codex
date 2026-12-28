/**
 * Direct Gemini API member for the workgroup.
 *
 * Gemini is a multimodal / long-context analyst rather than a local
 * tool-using agent: requests go straight to Google's `generateContent`
 * endpoint with the user's AI Studio API key. The key must never appear in
 * process arguments or diagnostics. We therefore invoke `curl.exe` with:
 *
 *   - a temporary curl config file (mode 600) holding the API-key header and
 *     the optional proxy setting;
 *   - a temporary JSON body file passed with `--data-binary @file`.
 *
 * Both files live in a private temporary directory that is removed before the
 * call settles (success, error, timeout or abort). Nothing in this module logs
 * or returns the API key, and error details are redacted defensively.
 *
 * Public exports:
 *   GEMINI_MODELS, GEMINI_MODEL_IDS, DEFAULT_GEMINI_MODEL,
 *   DEFAULT_GEMINI_TIMEOUT_MS, MAX_INLINE_MEDIA_BYTES,
 *   generateGemini(options) -> { text, model, usage, finishReason },
 *   resolveSystemProxy(), GeminiError.
 */

import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta'
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash'
export const DEFAULT_GEMINI_TIMEOUT_MS = 180_000
export const MAX_INLINE_MEDIA_BYTES = 18 * 1024 * 1024
export const MAX_REQUEST_BODY_BYTES = 20 * 1024 * 1024
export const MAX_TEXT_ATTACHMENT_CHARS = 30_000
export const MAX_TOTAL_TEXT_CHARS = 120_000

const MAX_CURL_STDOUT_BYTES = 32 * 1024 * 1024
const MAX_CURL_STDERR_BYTES = 512 * 1024
const MAX_TEXT_READ_BYTES = 256 * 1024
const MAX_ERROR_DETAIL_CHARS = 900
const HTTP_STATUS_MARKER = '\n__WG_HTTP_STATUS__:'
const CURL_PATH_ENV = 'WORKGROUP_CURL_PATH'
const PROXY_ENV_KEYS = ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy', 'HTTP_PROXY', 'http_proxy']
const PROXY_ENV_KEYS_TO_STRIP = [...PROXY_ENV_KEYS, 'NO_PROXY', 'no_proxy']
const WINDOWS_INTERNET_SETTINGS = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'
const WINDOWS_PROXY_CACHE_TTL_MS = 15_000
const TEMP_DIR_PREFIX = 'codex-workgroup-gemini-'

const ATTACHMENT_KINDS = new Set(['image', 'video', 'audio', 'pdf', 'text', 'file'])
const INLINE_MEDIA_KINDS = new Set(['image', 'video', 'audio', 'pdf'])
const KIND_LABELS = { image: '图片', video: '视频', audio: '音频', pdf: 'PDF', text: '文本', file: '文件' }
const BLOCKED_FINISH_REASONS = new Set([
  'SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'LANGUAGE',
  'IMAGE_SAFETY', 'IMAGE_PROHIBITED_CONTENT', 'IMAGE_RECITATION',
])

const MIME_BY_EXT = new Map(Object.entries({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.mp4': 'video/mp4',
  '.m4v': 'video/x-m4v',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.mpeg': 'video/mpeg',
  '.mpg': 'video/mpeg',
  '.wmv': 'video/x-ms-wmv',
  '.3gp': 'video/3gpp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.aiff': 'audio/aiff',
  '.aif': 'audio/aiff',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.markdown': 'text/markdown',
  '.json': 'application/json',
  '.jsonl': 'application/x-ndjson',
  '.csv': 'text/csv',
  '.tsv': 'text/tab-separated-values',
  '.xml': 'application/xml',
  '.yaml': 'text/yaml',
  '.yml': 'text/yaml',
  '.toml': 'text/plain',
  '.ini': 'text/plain',
  '.log': 'text/plain',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.cjs': 'text/javascript',
  '.ts': 'text/plain',
  '.tsx': 'text/plain',
  '.jsx': 'text/plain',
  '.py': 'text/x-python',
  '.java': 'text/x-java',
  '.c': 'text/x-c',
  '.h': 'text/x-c',
  '.cpp': 'text/x-c++',
  '.cs': 'text/plain',
  '.go': 'text/plain',
  '.rs': 'text/plain',
  '.php': 'text/plain',
  '.rb': 'text/plain',
  '.sh': 'text/x-shellscript',
  '.ps1': 'text/plain',
  '.bat': 'text/plain',
  '.sql': 'text/plain',
  '.vue': 'text/plain',
  '.svelte': 'text/plain',
}))

function geminiModel(id, name, description) {
  return Object.freeze({
    id,
    name,
    description,
    efforts: Object.freeze([]),
    defaultEffort: '',
    provider: 'gemini',
    providerName: 'Gemini',
  })
}

/**
 * User-selectable Gemini models. The first entry is the default. Only the
 * model IDs are sent to the API; names are for the Workgroup model picker.
 */
export const GEMINI_MODELS = Object.freeze([
  geminiModel('gemini-3.5-flash', 'Gemini 3.5 Flash', 'Default: fast multimodal and long-context analysis'),
  geminiModel('gemini-3.5-flash-lite', 'Gemini 3.5 Flash Lite', 'Lighter and faster for quick analysis'),
  geminiModel('gemini-3.8-flash', 'Gemini 3.8 Flash', 'Stronger multimodal and long-context reasoning'),
  geminiModel('gemini-4-neon', 'Gemini 4 Neon', 'Gemini 4: fast multimodal'),
  geminiModel('gemini-4-carbon', 'Gemini 4 Carbon', 'Gemini 4: balanced analysis'),
  geminiModel('gemini-4-hydrogen', 'Gemini 4 Hydrogen', 'Gemini 4: deeper reasoning'),
  geminiModel('gemini-4-helium', 'Gemini 4 Helium', 'Gemini 4: flagship deep analysis'),
])

export const GEMINI_MODEL_IDS = Object.freeze(GEMINI_MODELS.map(model => model.id))

/** Error shape used for every failure raised by this module. */
export class GeminiError extends Error {
  constructor(code, message, options = {}) {
    super(message)
    this.name = 'GeminiError'
    this.code = code
    this.status = Number.isFinite(options.status) ? options.status : null
    if (typeof options.cause !== 'undefined') this.cause = options.cause
  }
}

// ---------------------------------------------------------------------------
// Small text helpers

function errorMessage(error) {
  if (error instanceof Error) return error.message || error.name
  return String(error)
}

function clipText(value, maxChars) {
  const text = String(value ?? '')
  if (text.length <= maxChars) return text
  const chars = Array.from(text)
  if (chars.length <= maxChars) return text
  return `${chars.slice(0, maxChars).join('')}…`
}

function redactSecrets(value, secrets) {
  let text = String(value ?? '')
  for (const secret of secrets) {
    if (typeof secret !== 'string' || secret === '') continue
    if (text.includes(secret)) text = text.split(secret).join('***')
  }
  return text
}

function formatSize(bytes) {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value <= 0) return '0 B'
  if (value < 1024) return `${Math.round(value)} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / 1024 / 1024).toFixed(2)} MB`
}

function formatTimeout(timeoutMs) {
  if (timeoutMs >= 1000) return `${Math.round(timeoutMs / 100) / 10} 秒`
  return `${Math.round(timeoutMs)} 毫秒`
}

function throwIfAborted(signal) {
  if (signal !== undefined && signal !== null && signal.aborted) throw abortError()
}

function abortError() {
  const error = new GeminiError('gemini/aborted', 'Gemini 请求已取消')
  error.name = 'AbortError'
  return error
}

function timeoutError(timeoutMs) {
  const error = new GeminiError(
    'gemini/timeout',
    `Gemini 请求超时（${formatTimeout(timeoutMs)}）。请稍后重试，或减少附件/缩短输入。`,
  )
  error.name = 'TimeoutError'
  return error
}

// ---------------------------------------------------------------------------
// Proxy detection (explicit param -> env -> Windows registry)

/**
 * Normalize a proxy URL. Plain `host:port` values become `http://host:port`.
 * `direct` / `none` / `off` are treated as "no proxy". Returns null when the
 * value is empty or unusable so callers can keep looking for another source.
 */
function normalizeProxyUrl(value) {
  if (typeof value !== 'string') return null
  let raw = value.trim()
  if (raw === '' || /^(direct|none|off)$/i.test(raw)) return null
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `http://${raw}`
  try {
    const url = new URL(raw)
    if (url.hostname === '') return null
    if (!['http:', 'https:', 'socks4:', 'socks4a:', 'socks5:', 'socks5h:'].includes(url.protocol)) return null
    const rendered = url.toString()
    if (url.pathname === '/' && url.search === '' && url.hash === '' && rendered.endsWith('/')) {
      return rendered.slice(0, -1)
    }
    return rendered
  } catch {
    return null
  }
}

function proxyFromEnv(env) {
  if (env === null || typeof env !== 'object') return null
  for (const key of PROXY_ENV_KEYS) {
    const proxy = normalizeProxyUrl(env[key])
    if (proxy !== null) return proxy
  }
  return null
}

function parseWindowsProxyServer(raw) {
  const text = String(raw ?? '').trim()
  if (text === '') return null
  if (!text.includes('=')) return normalizeProxyUrl(text)
  const entries = new Map()
  for (const part of text.split(';')) {
    const index = part.indexOf('=')
    if (index <= 0) continue
    entries.set(part.slice(0, index).trim().toLowerCase(), part.slice(index + 1).trim())
  }
  const scheme = entries.has('https') ? 'https' : entries.has('http') ? 'http' : entries.has('socks') ? 'socks' : ''
  if (scheme === '') return null
  const value = entries.get(scheme)
  if (typeof value !== 'string' || value === '') return null
  if (scheme === 'socks' && !/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return normalizeProxyUrl(`socks5h://${value}`)
  return normalizeProxyUrl(value)
}

let windowsProxyCache = null

function readWindowsSystemProxy() {
  const now = Date.now()
  if (windowsProxyCache !== null && now - windowsProxyCache.at < WINDOWS_PROXY_CACHE_TTL_MS) {
    return windowsProxyCache.value
  }
  let value = null
  try {
    const enabledOut = execFileSync(
      'reg.exe',
      ['query', WINDOWS_INTERNET_SETTINGS, '/v', 'ProxyEnable'],
      { encoding: 'utf8', timeout: 3000, windowsHide: true },
    )
    const enabledMatch = /ProxyEnable\s+REG_DWORD\s+(0x[0-9a-f]+|\d+)/i.exec(enabledOut)
    const enabled = enabledMatch === null ? 0 : Number(enabledMatch[1])
    if (enabled === 1) {
      const serverOut = execFileSync(
        'reg.exe',
        ['query', WINDOWS_INTERNET_SETTINGS, '/v', 'ProxyServer'],
        { encoding: 'utf8', timeout: 3000, windowsHide: true },
      )
      const serverMatch = /ProxyServer\s+REG_SZ\s+(.+)/i.exec(serverOut)
      if (serverMatch !== null) value = parseWindowsProxyServer(serverMatch[1].trim())
    }
  } catch {
    value = null
  }
  windowsProxyCache = { at: now, value }
  return value
}

/**
 * Resolve the system proxy used for Gemini requests.
 *
 * Order: `HTTPS_PROXY` / `https_proxy` (then `ALL_PROXY`, `HTTP_PROXY` for
 * common setups), then the Windows "Internet Settings" registry values
 * `ProxyEnable` + `ProxyServer` (for example `127.0.0.1:7897`). Returns a
 * normalized `http://` / `socks5h://` URL, or null when no proxy is enabled.
 *
 * Synchronous by design so callers can use it in configuration code without
 * extra async plumbing. Environment values are read on every call; the
 * Windows registry lookup is cached briefly.
 */
export function resolveSystemProxy(options = {}) {
  const env = options !== null && typeof options === 'object' && options.env !== undefined ? options.env : process.env
  const fromEnv = proxyFromEnv(env)
  if (fromEnv !== null) return fromEnv
  if (process.platform === 'win32') return readWindowsSystemProxy()
  return null
}

function safeProxyLabel(proxyUrl) {
  try {
    const url = new URL(proxyUrl)
    return `${url.protocol}//${url.host}`
  } catch {
    return '（代理）'
  }
}

function resolveRequestProxy(proxyUrl) {
  if (proxyUrl === false) return null
  if (typeof proxyUrl === 'string') {
    const trimmed = proxyUrl.trim()
    if (trimmed !== '' && /^(direct|none|off)$/i.test(trimmed)) return null
    if (trimmed !== '') {
      const normalized = normalizeProxyUrl(trimmed)
      if (normalized === null) {
        throw new GeminiError('gemini/config', 'Gemini 代理地址不合法；应为 http://host:port、socks5://host:port，或 direct 表示不使用代理。')
      }
      return normalized
    }
  }
  return resolveSystemProxy()
}

// ---------------------------------------------------------------------------
// Attachment preparation

function inferMime(name, declaredMime, fallbackName = '') {
  const declared = typeof declaredMime === 'string' ? declaredMime.split(';')[0].trim().toLowerCase() : ''
  if (declared !== '' && declared !== 'application/octet-stream') return declared
  const ext = path.extname(String(name ?? '')).toLowerCase() || path.extname(String(fallbackName ?? '')).toLowerCase()
  const fromExt = MIME_BY_EXT.get(ext)
  if (fromExt !== undefined) return fromExt
  if (declared !== '') return declared
  return 'application/octet-stream'
}

function deriveAttachmentKind(declaredKind, mime) {
  const declared = typeof declaredKind === 'string' ? declaredKind.trim().toLowerCase() : ''
  if (ATTACHMENT_KINDS.has(declared)) return declared
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'audio'
  if (mime === 'application/pdf') return 'pdf'
  if (mime.startsWith('text/') || mime === 'application/json' || mime === 'application/xml' || mime === 'application/x-ndjson') {
    return 'text'
  }
  return 'file'
}

function validateInlineMime(kind, mime, label) {
  if (kind === 'image' && !mime.startsWith('image/')) {
    throw new GeminiError('gemini/attachment-mime', `附件「${label}」标记为图片，但 MIME 类型为 ${mime || '未知'}，无法内联发送。`)
  }
  if (kind === 'video' && !mime.startsWith('video/')) {
    throw new GeminiError('gemini/attachment-mime', `附件「${label}」标记为视频，但 MIME 类型为 ${mime || '未知'}，无法内联发送。`)
  }
  if (kind === 'audio' && !mime.startsWith('audio/')) {
    throw new GeminiError('gemini/attachment-mime', `附件「${label}」标记为音频，但 MIME 类型为 ${mime || '未知'}，无法内联发送。`)
  }
  if (kind === 'pdf' && mime !== 'application/pdf') {
    throw new GeminiError('gemini/attachment-mime', `附件「${label}」标记为 PDF，但 MIME 类型为 ${mime || '未知'}，无法内联发送。`)
  }
  if (mime === '' || mime === 'application/octet-stream') {
    throw new GeminiError('gemini/attachment-mime', `无法确定附件「${label}」的 MIME 类型，无法内联发送。`)
  }
}

function attachmentLabel(item, filePath = '') {
  const raw = typeof item.name === 'string' && item.name.trim() !== ''
    ? item.name.trim()
    : (filePath === '' ? '附件' : path.basename(filePath))
  const clean = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  return clipText(clean === '' ? '附件' : clean, 160)
}

function resolveAttachmentPath(item, workspace, label) {
  const candidates = [item.path, item.absolutePath, item.filePath, item.localPath]
  const direct = candidates.find(value => typeof value === 'string' && value.trim() !== '')
  if (direct !== undefined) {
    const raw = direct.trim()
    return path.isAbsolute(raw) ? path.normalize(raw) : path.resolve(workspace === '' ? process.cwd() : workspace, raw)
  }
  if (typeof item.relPath === 'string' && item.relPath.trim() !== '') {
    if (workspace === '') {
      throw new GeminiError('gemini/attachment-path', `附件「${label}」只提供了相对路径 relPath，调用 generateGemini 时需要同时传入 workspace。`)
    }
    return path.resolve(workspace, item.relPath.trim())
  }
  throw new GeminiError('gemini/attachment-path', `附件「${label}」缺少本地文件路径（path）。`)
}

async function readFileHead(filePath, maxBytes) {
  const limit = Math.max(1, Math.floor(maxBytes))
  const handle = await fsp.open(filePath, 'r')
  try {
    const buffer = Buffer.allocUnsafe(limit)
    const { bytesRead } = await handle.read(buffer, 0, limit, 0)
    return buffer.subarray(0, bytesRead)
  } finally {
    await handle.close().catch(() => {})
  }
}

function clipChars(value, maxChars) {
  const text = String(value ?? '')
  if (maxChars <= 0) return { text: '', chars: 0, truncated: text !== '' }
  const chars = Array.from(text)
  if (chars.length <= maxChars) return { text, chars: chars.length, truncated: false }
  return { text: chars.slice(0, maxChars).join(''), chars: maxChars, truncated: true }
}

/**
 * Build the ordered `parts` list for Gemini. Media becomes `inline_data`,
 * text files become clipped text parts, and other files become path notes.
 * Throws before reading media when the inline media budget is exceeded.
 */
async function buildGeminiParts({ prompt, attachments, workspace, signal }) {
  const rawAttachments = attachments === null || attachments === undefined ? [] : attachments
  if (!Array.isArray(rawAttachments)) {
    throw new GeminiError('gemini/invalid-input', 'attachments 必须是数组')
  }
  const userText = String(prompt ?? '').trim()
  if (userText === '' && rawAttachments.length === 0) {
    throw new GeminiError('gemini/empty-prompt', 'Gemini 请求内容为空：需要提供 prompt 或附件。')
  }

  const prepared = []
  let inlineMediaBytes = 0
  for (const item of rawAttachments) {
    throwIfAborted(signal)
    if (item === null || typeof item !== 'object') {
      throw new GeminiError('gemini/invalid-input', '附件项必须是对象')
    }
    const hintPath = [item.path, item.absolutePath, item.filePath, item.localPath, item.relPath]
      .find(value => typeof value === 'string' && value.trim() !== '') ?? ''
    const label = attachmentLabel(item, hintPath)
    const filePath = resolveAttachmentPath(item, workspace, label)
    let stat
    try {
      stat = await fsp.stat(filePath)
    } catch (error) {
      const reason = error?.code === 'ENOENT' ? '文件不存在' : error?.code === 'EACCES' ? '没有读取权限' : errorMessage(error)
      throw new GeminiError('gemini/attachment-read', `无法读取附件「${label}」（${clipText(filePath, 200)}）：${reason}`)
    }
    if (!stat.isFile()) {
      throw new GeminiError('gemini/attachment-read', `附件「${label}」不是普通文件，无法读取：${clipText(filePath, 200)}`)
    }
    const mime = inferMime(label, item.mime, filePath)
    const kind = deriveAttachmentKind(item.kind, mime)
    if (INLINE_MEDIA_KINDS.has(kind)) {
      validateInlineMime(kind, mime, label)
      if (stat.size === 0) {
        throw new GeminiError('gemini/attachment-empty', `附件「${label}」是空文件，无法作为${KIND_LABELS[kind]}内联发送。`)
      }
      if (inlineMediaBytes + stat.size > MAX_INLINE_MEDIA_BYTES) {
        const total = inlineMediaBytes + stat.size
        throw new GeminiError(
          'gemini/attachment-too-large',
          `内联媒体附件总大小超过 ${formatSize(MAX_INLINE_MEDIA_BYTES)} 上限（当前约 ${formatSize(total)}）。请压缩或减少图片、视频、音频、PDF 附件后重试。`,
        )
      }
      inlineMediaBytes += stat.size
    }
    prepared.push({ label, filePath, mime, kind, size: stat.size })
  }

  const parts = []
  if (userText !== '') parts.push({ text: userText })
  else parts.push({ text: '用户没有输入文字，只发来了附件。请查看并分析以下附件。' })

  let totalTextChars = 0
  for (const item of prepared) {
    throwIfAborted(signal)
    if (INLINE_MEDIA_KINDS.has(item.kind)) {
      let data
      try {
        data = await fsp.readFile(item.filePath)
      } catch (error) {
        throw new GeminiError('gemini/attachment-read', `无法读取附件「${item.label}」：${errorMessage(error)}`)
      }
      parts.push({ text: `[${KIND_LABELS[item.kind]}附件：${item.label}（${item.mime}，${formatSize(item.size)}）]` })
      parts.push({ inline_data: { mime_type: item.mime, data: data.toString('base64') } })
      continue
    }
    if (item.kind === 'text') {
      const budget = Math.min(MAX_TEXT_ATTACHMENT_CHARS, Math.max(0, MAX_TOTAL_TEXT_CHARS - totalTextChars))
      if (budget <= 0) {
        parts.push({
          text: `[文本附件：${item.label}（${item.mime}，${formatSize(item.size)}）；文本附件总量已达内联上限，未发送正文。本地路径：${item.filePath}]`,
        })
        continue
      }
      let buffer
      try {
        buffer = await readFileHead(item.filePath, Math.min(MAX_TEXT_READ_BYTES, Math.max(1024, budget * 4 + 16)))
      } catch (error) {
        throw new GeminiError('gemini/attachment-read', `无法读取文本附件「${item.label}」：${errorMessage(error)}`)
      }
      const rawText = buffer.toString('utf8').replace(/\r\n?/g, '\n')
      const clipped = clipChars(rawText, budget)
      totalTextChars += clipped.chars
      const truncated = clipped.truncated || buffer.length < item.size
      const body = clipped.text === '' ? '（空文件）' : clipped.text
      const note = truncated
        ? `\n…（内容过长，仅发送前 ${clipped.chars} 个字符；原始大小 ${formatSize(item.size)}）`
        : ''
      parts.push({ text: `[文本附件：${item.label}（${item.mime}，${formatSize(item.size)}）]\n${body}${note}` })
      continue
    }
    parts.push({
      text: `[文件附件：${item.label}（${item.kind}，${item.mime}，${formatSize(item.size)}）；本地路径：${item.filePath}。该类型不会内联发送；你无法直接读取本地路径，请让用户提供文本内容，或由具备本地文件访问权限的成员读取。]`,
    })
  }
  return { parts, inlineMediaBytes }
}

// ---------------------------------------------------------------------------
// curl transport

function curlConfigValue(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ')
}

function buildCurlConfig({ apiKey, proxy }) {
  const lines = [
    `header = "x-goog-api-key: ${curlConfigValue(apiKey)}"`,
    'header = "Content-Type: application/json"',
    'header = "Accept: application/json"',
  ]
  if (proxy !== null) lines.push(`proxy = "${curlConfigValue(proxy)}"`)
  return `${lines.join('\n')}\n`
}

function curlCommand(curlPath) {
  if (Array.isArray(curlPath) && curlPath.length > 0 && curlPath.every(part => typeof part === 'string' && part !== '')) {
    return [...curlPath]
  }
  if (typeof curlPath === 'string' && curlPath.trim() !== '') return [curlPath.trim()]
  const fromEnv = typeof process.env[CURL_PATH_ENV] === 'string' ? process.env[CURL_PATH_ENV].trim() : ''
  if (fromEnv !== '') return [fromEnv]
  return [process.platform === 'win32' ? 'curl.exe' : 'curl']
}

function curlArgs({ configPath, bodyPath, url, timeoutMs }) {
  const seconds = Math.max(0.2, timeoutMs / 1000)
  const connectSeconds = Math.max(1, Math.min(20, Math.ceil(timeoutMs / 1000)))
  return [
    // Must be the first argument so curl ignores any user .curlrc.
    '-q',
    '--silent',
    '--show-error',
    '--max-time', String(seconds),
    '--connect-timeout', String(connectSeconds),
    '--config', configPath,
    '--request', 'POST',
    '--data-binary', `@${bodyPath}`,
    '--write-out', `${HTTP_STATUS_MARKER}%{http_code}`,
    '--url', url,
  ]
}

function buildCurlEnv(baseEnv = process.env) {
  // Make proxy use deterministic: only the proxy explicitly passed via curl's
  // config file applies. Otherwise curl could pick up another environment
  // proxy (or NO_PROXY) and silently bypass the resolved setting.
  const env = { ...baseEnv }
  for (const key of PROXY_ENV_KEYS_TO_STRIP) delete env[key]
  return env
}

function spawnErrorMessage(error) {
  const code = error?.code
  if (code === 'ENOENT') {
    return `找不到 curl 可执行文件。Windows 10/11 通常自带 curl.exe；也可以设置 ${CURL_PATH_ENV} 指向 curl 可执行文件`
  }
  if (code === 'EACCES') return 'curl 可执行文件没有执行权限'
  return errorMessage(error)
}

/**
 * Run curl and resolve with its exit code and captured output. Abort, timeout
 * and oversized output are converted into typed errors here; HTTP/API errors
 * are interpreted by the caller.
 */
function runCurlProcess({ curlPath, args, timeoutMs, signal }) {
  return new Promise((resolve, reject) => {
    if (signal !== undefined && signal !== null && signal.aborted) {
      reject(abortError())
      return
    }
    const [executable, ...prefix] = curlCommand(curlPath)
    let child
    try {
      child = spawn(executable, [...prefix, ...args], {
        windowsHide: true,
        env: buildCurlEnv(),
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      reject(new GeminiError('gemini/curl', `无法启动 curl：${spawnErrorMessage(error)}`))
      return
    }

    let settled = false
    let aborted = false
    let timedOut = false
    let tooLarge = false
    let spawnFailure = null
    let stdoutBytes = 0
    let stderrBytes = 0
    const stdoutChunks = []
    const stderrChunks = []
    let hardTimer = null
    let fallbackTimer = null

    const cleanup = () => {
      if (hardTimer !== null) { clearTimeout(hardTimer); hardTimer = null }
      if (fallbackTimer !== null) { clearTimeout(fallbackTimer); fallbackTimer = null }
      if (signal !== undefined && signal !== null) signal.removeEventListener('abort', onAbort)
    }
    const settle = (fn, value) => {
      if (settled) return
      settled = true
      cleanup()
      fn(value)
    }
    const killChild = () => {
      try { child.kill() } catch { /* already gone */ }
    }
    const armFallback = (errorFactory) => {
      if (fallbackTimer !== null) return
      fallbackTimer = setTimeout(() => { settle(reject, errorFactory()) }, 2500)
    }
    function onAbort() {
      if (aborted || settled) return
      aborted = true
      killChild()
      armFallback(abortError)
    }
    if (signal !== undefined && signal !== null) {
      signal.addEventListener('abort', onAbort, { once: true })
      if (signal.aborted) onAbort()
    }

    hardTimer = setTimeout(() => {
      if (settled) return
      timedOut = true
      killChild()
      armFallback(() => timeoutError(timeoutMs))
    }, Math.max(1000, timeoutMs + 2000))

    child.stdout.on('data', (chunk) => {
      if (settled) return
      stdoutBytes += chunk.length
      if (stdoutBytes > MAX_CURL_STDOUT_BYTES) {
        tooLarge = true
        killChild()
        armFallback(() => new GeminiError(
          'gemini/response-too-large',
          `Gemini 返回内容超过 ${Math.round(MAX_CURL_STDOUT_BYTES / 1024 / 1024)}MB 上限，已中止。`,
        ))
        return
      }
      stdoutChunks.push(chunk)
    })
    child.stderr.on('data', (chunk) => {
      if (stderrBytes >= MAX_CURL_STDERR_BYTES) return
      stderrBytes += chunk.length
      stderrChunks.push(chunk)
    })
    child.on('error', (error) => {
      spawnFailure = error
      settle(reject, new GeminiError('gemini/curl', `无法启动 curl：${spawnErrorMessage(error)}`))
    })
    child.on('close', (code, signalName) => {
      if (settled) return
      if (aborted || (signal !== undefined && signal !== null && signal.aborted)) {
        settle(reject, abortError())
        return
      }
      if (timedOut) {
        settle(reject, timeoutError(timeoutMs))
        return
      }
      if (tooLarge) {
        settle(reject, new GeminiError(
          'gemini/response-too-large',
          `Gemini 返回内容超过 ${Math.round(MAX_CURL_STDOUT_BYTES / 1024 / 1024)}MB 上限，已中止。`,
        ))
        return
      }
      if (spawnFailure !== null) {
        settle(reject, new GeminiError('gemini/curl', `无法启动 curl：${spawnErrorMessage(spawnFailure)}`))
        return
      }
      settle(resolve, {
        code: typeof code === 'number' ? code : null,
        signal: signalName ?? null,
        stdout: Buffer.concat(stdoutChunks).toString('utf8'),
        stderr: Buffer.concat(stderrChunks).toString('utf8'),
      })
    })
  })
}

function splitCurlOutput(stdout) {
  const text = String(stdout ?? '')
  const markerIndex = text.lastIndexOf(HTTP_STATUS_MARKER)
  if (markerIndex < 0) return { status: 0, bodyText: text }
  const statusToken = text.slice(markerIndex + HTTP_STATUS_MARKER.length).trim().split(/\s+/)[0] ?? ''
  const status = Number.parseInt(statusToken, 10)
  return {
    status: Number.isFinite(status) ? status : 0,
    bodyText: text.slice(0, markerIndex),
  }
}

function curlFailureError(result, { proxy, apiKey, timeoutMs }) {
  if (result.code === 28) return timeoutError(timeoutMs)
  const proxyNote = proxy === null ? '未使用代理' : `已使用代理 ${safeProxyLabel(proxy)}`
  const stderr = redactSecrets(String(result.stderr ?? '').trim(), [apiKey, proxy ?? ''])
  const lastLines = stderr.split(/\r?\n/).map(line => line.trim()).filter(Boolean).slice(-2).join(' ')
  const detail = lastLines === '' ? '' : `：${clipText(redactSecrets(lastLines, [apiKey, proxy ?? '']), 500)}`
  const hint = {
    5: '（无法解析代理服务器）',
    6: '（无法解析主机名）',
    7: '（无法建立连接）',
    35: '（TLS/SSL 握手失败）',
    52: '（服务器未返回内容）',
    56: '（接收数据失败）',
    60: '（证书校验失败）',
    97: '（代理握手失败）',
  }[result.code] ?? ''
  const exitPart = result.code === null
    ? (result.signal === null || result.signal === undefined ? '' : `，curl 被信号 ${result.signal} 终止`)
    : `，curl 退出码 ${result.code}`
  return new GeminiError(
    'gemini/network',
    `无法连接 Gemini 服务（${proxyNote}${exitPart}）${hint}${detail}。请检查网络或代理设置后重试。`,
  )
}

function responseSnippet(bodyText, apiKey, maxChars = 500) {
  const redacted = redactSecrets(String(bodyText ?? '').trim(), [apiKey])
  return clipText(redacted, maxChars)
}

function httpError({ status, bodyText, model, apiKey }) {
  let payload = null
  try { payload = JSON.parse(bodyText) } catch { payload = null }
  const apiError = payload !== null && typeof payload === 'object' && payload.error !== null && typeof payload.error === 'object'
    ? payload.error
    : null
  const rawDetail = typeof apiError?.message === 'string' && apiError.message.trim() !== ''
    ? apiError.message.trim()
    : String(bodyText ?? '').trim()
  const detailText = redactSecrets(rawDetail, [apiKey])
  const detail = detailText === '' ? '' : ` 详情：${clipText(detailText, MAX_ERROR_DETAIL_CHARS)}`
  const apiStatus = typeof apiError?.status === 'string' ? apiError.status : ''
  const apiStatusPart = apiStatus === '' ? '' : `（${apiStatus}）`
  let code
  let message
  if (status === 400) {
    code = 'gemini/bad-request'
    message = `Gemini 请求参数不合法（HTTP 400${apiStatusPart}）。请检查模型、附件类型或输入长度。${detail}`
  } else if (status === 401) {
    code = 'gemini/unauthorized'
    message = `Gemini API Key 无效或已失效（HTTP 401${apiStatusPart}）。请在设置中检查 Google AI Studio API Key 是否正确，并确认已启用 Generative Language API。${detail}`
  } else if (status === 403) {
    code = 'gemini/forbidden'
    message = `Gemini 请求被拒绝（HTTP 403${apiStatusPart}）。请检查 API Key 权限、Generative Language API 是否启用，或网络/地区限制。${detail}`
  } else if (status === 404) {
    code = 'gemini/not-found'
    message = `Gemini 模型或接口不存在（HTTP 404${apiStatusPart}）：${clipText(model, 80)}。请在设置中选择可用的 Gemini 模型。${detail}`
  } else if (status === 429) {
    code = 'gemini/rate-limit'
    message = `Gemini 请求过于频繁或配额已用尽（HTTP 429${apiStatusPart}）。请稍后重试，或检查 AI Studio 的配额与账单。${detail}`
  } else if (status >= 500) {
    code = 'gemini/server'
    message = `Gemini 服务暂时不可用（HTTP ${status}${apiStatusPart}）。请稍后重试。${detail}`
  } else {
    code = 'gemini/http'
    message = `Gemini 请求失败（HTTP ${status}${apiStatusPart}）。${detail}`
  }
  const error = new GeminiError(code, message, { status })
  if (apiStatus !== '') error.apiStatus = apiStatus
  return error
}

function normalizeUsage(raw) {
  if (raw === null || raw === undefined || typeof raw !== 'object') return null
  const pick = (...values) => {
    for (const value of values) {
      if (Number.isFinite(value)) return value
    }
    return null
  }
  const prompt = pick(raw.promptTokenCount, raw.prompt_token_count)
  const candidates = pick(raw.candidatesTokenCount, raw.candidates_token_count)
  const total = pick(raw.totalTokenCount, raw.total_token_count)
  const thoughts = pick(raw.thoughtsTokenCount, raw.thoughts_token_count)
  const cached = pick(raw.cachedContentTokenCount, raw.cached_content_token_count)
  return {
    promptTokens: prompt,
    candidatesTokens: candidates,
    totalTokens: total,
    thoughtsTokens: thoughts,
    cachedTokens: cached,
    // Also expose Gemini's native field names so callers can use either form.
    promptTokenCount: prompt,
    candidatesTokenCount: candidates,
    totalTokenCount: total,
    thoughtsTokenCount: thoughts,
    cachedContentTokenCount: cached,
    raw,
  }
}

function parseGenerateContentResponse({ status, bodyText, model, apiKey }) {
  let payload
  try {
    payload = JSON.parse(bodyText)
  } catch {
    throw new GeminiError(
      'gemini/invalid-response',
      `Gemini 返回内容不是合法 JSON（HTTP ${status}）：${responseSnippet(bodyText, apiKey)}`,
      { status },
    )
  }
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new GeminiError('gemini/invalid-response', `Gemini 返回了意外的响应格式（HTTP ${status}）。`, { status })
  }
  if (payload.error !== null && payload.error !== undefined && typeof payload.error === 'object') {
    // Defensive: some gateways return an error object with HTTP 200.
    const error = httpError({ status, bodyText, model, apiKey })
    throw error
  }

  const promptFeedback = payload.promptFeedback !== null && typeof payload.promptFeedback === 'object'
    ? payload.promptFeedback
    : null
  if (promptFeedback !== null && typeof promptFeedback.blockReason === 'string' && promptFeedback.blockReason !== '') {
    throw new GeminiError(
      'gemini/blocked',
      `Gemini 因安全策略拦截了该请求（blockReason=${clipText(promptFeedback.blockReason, 80)}）。请调整输入内容后重试。`,
      { status },
    )
  }

  const candidates = Array.isArray(payload.candidates) ? payload.candidates : []
  const candidate = candidates.length > 0 && candidates[0] !== null && typeof candidates[0] === 'object' ? candidates[0] : null
  if (candidate === null) {
    throw new GeminiError('gemini/empty', 'Gemini 未返回候选回复（响应中没有 candidates）。请稍后重试或调整输入。', { status })
  }
  const finishReason = typeof candidate.finishReason === 'string' && candidate.finishReason !== ''
    ? candidate.finishReason
    : null
  if (finishReason !== null && BLOCKED_FINISH_REASONS.has(finishReason)) {
    throw new GeminiError(
      'gemini/blocked',
      `Gemini 未生成回复：内容被安全策略拦截（finishReason=${clipText(finishReason, 80)}）。请调整输入内容后重试。`,
      { status },
    )
  }
  const content = candidate.content !== null && typeof candidate.content === 'object' ? candidate.content : null
  const parts = content !== null && Array.isArray(content.parts) ? content.parts : []
  let text = ''
  for (const part of parts) {
    if (part === null || typeof part !== 'object') continue
    // Thinking models may include thought summaries; do not surface them as
    // the final answer.
    if (part.thought === true) continue
    if (typeof part.text === 'string') text += part.text
  }
  if (text.trim() === '') {
    const suffix = finishReason === null ? '' : `（finishReason=${clipText(finishReason, 80)}）`
    throw new GeminiError('gemini/empty', `Gemini 未返回任何文本内容${suffix}。请稍后重试或调整输入。`, { status })
  }

  return {
    text,
    model,
    usage: normalizeUsage(payload.usageMetadata ?? payload.usage_metadata ?? null),
    finishReason,
  }
}

function buildEndpoint(baseUrl, model) {
  const base = typeof baseUrl === 'string' && baseUrl.trim() !== '' ? baseUrl.trim() : GEMINI_API_BASE
  let parsed
  try {
    parsed = new URL(base)
  } catch {
    throw new GeminiError('gemini/config', 'Gemini API 地址不合法。')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new GeminiError('gemini/config', 'Gemini API 地址必须是 http(s) URL。')
  }
  const trimmed = base.replace(/\/+$/, '')
  if (trimmed.endsWith('/models')) return `${trimmed}/${encodeURIComponent(model)}:generateContent`
  return `${trimmed}/models/${encodeURIComponent(model)}:generateContent`
}

function normalizeModel(model) {
  if (typeof model !== 'string' || model.trim() === '') return DEFAULT_GEMINI_MODEL
  const value = model.trim()
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value)) {
    throw new GeminiError('gemini/config', `Gemini 模型名不合法：${clipText(value, 80)}`)
  }
  return value
}

function normalizeApiKey(apiKey) {
  if (typeof apiKey !== 'string' || apiKey.trim() === '') {
    throw new GeminiError('gemini/config', '未配置 Gemini API Key；请在设置中填写 Google AI Studio API Key。')
  }
  const key = apiKey.trim()
  if (!/^[\x21-\x7e]+$/.test(key)) {
    throw new GeminiError('gemini/config', 'Gemini API Key 格式不正确（包含空白或控制字符）。')
  }
  return key
}

function normalizeTimeout(timeoutMs) {
  if (Number.isFinite(timeoutMs) && timeoutMs > 0) return Math.max(100, Math.floor(timeoutMs))
  return DEFAULT_GEMINI_TIMEOUT_MS
}

// ---------------------------------------------------------------------------
// Main entry point

/**
 * Call Gemini `generateContent` for one user turn.
 *
 * @param {object} options
 * @param {string} options.apiKey - Google AI Studio API key. Never logged or
 *   placed on a command line; written only to a mode-600 curl config file.
 * @param {string} [options.model] - Model ID; defaults to DEFAULT_GEMINI_MODEL.
 * @param {string} [options.system] - Optional system instruction.
 * @param {string} [options.prompt] - Text prompt. May be empty when attachments
 *   are provided.
 * @param {Array<{id?: string, name?: string, kind?: string, mime?: string, path?: string, relPath?: string, absolutePath?: string, filePath?: string, localPath?: string}>} [options.attachments]
 *   Files to send. `image` / `video` / `audio` / `pdf` are inlined as base64
 *   `inline_data` (total raw media capped at 18 MiB; request body capped at
 *   20 MiB). `text` files become clipped text parts. Other kinds become a
 *   path note. `path` should be absolute for production; `relPath` requires
 *   `options.workspace`.
 * @param {string|false|null} [options.proxyUrl] - Explicit proxy (`http://`,
 *   `socks5://`, ...). `direct` / `none` / `off` / false disables detection.
 *   Empty/omitted falls back to resolveSystemProxy().
 * @param {number} [options.timeoutMs] - Request budget; defaults to 180 s.
 * @param {AbortSignal} [options.signal] - Cancellation.
 * @param {string} [options.workspace] - Base directory for relative attachment
 *   paths and `relPath` items.
 * @param {string} [options.baseUrl] - Optional API base override for local
 *   testing / custom gateways; defaults to Google's public endpoint.
 * @param {string|string[]} [options.curlPath] - Optional curl executable (or
 *   `[executable, ...prefixArgs]`) for testing; defaults to `curl.exe` on
 *   Windows and `curl` elsewhere. `WORKGROUP_CURL_PATH` env is also honored.
 * @returns {Promise<{text: string, model: string, usage: object|null, finishReason: string|null}>}
 */
export async function generateGemini(options = {}) {
  throwIfAborted(options.signal)
  const apiKey = normalizeApiKey(options.apiKey)
  const model = normalizeModel(options.model)
  const timeoutMs = normalizeTimeout(options.timeoutMs)
  const proxy = resolveRequestProxy(options.proxyUrl)
  const workspace = typeof options.workspace === 'string' ? options.workspace.trim() : ''
  const system = String(options.system ?? '').trim()
  throwIfAborted(options.signal)

  // Building parts reads/validates attachments before any temp file exists;
  // oversized inline media fails here without reading the media bytes.
  const { parts } = await buildGeminiParts({
    prompt: options.prompt,
    attachments: options.attachments,
    workspace,
    signal: options.signal,
  })
  throwIfAborted(options.signal)

  const body = {
    contents: [{ role: 'user', parts }],
    ...(system === '' ? {} : { system_instruction: { parts: [{ text: system }] } }),
  }
  const bodyText = JSON.stringify(body)
  const bodyBytes = Buffer.byteLength(bodyText, 'utf8')
  if (bodyBytes > MAX_REQUEST_BODY_BYTES) {
    throw new GeminiError(
      'gemini/request-too-large',
      `Gemini 请求体约 ${formatSize(bodyBytes)}，超过内联请求 ${formatSize(MAX_REQUEST_BODY_BYTES)} 上限。请减少或压缩图片、视频、音频、PDF 附件后重试。`,
    )
  }
  const url = buildEndpoint(options.baseUrl, model)

  let tempDir = null
  try {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), TEMP_DIR_PREFIX))
    const configPath = path.join(tempDir, 'curl.conf')
    const bodyPath = path.join(tempDir, 'request.json')
    fs.writeFileSync(configPath, buildCurlConfig({ apiKey, proxy }), { encoding: 'utf8', mode: 0o600 })
    fs.writeFileSync(bodyPath, bodyText, { encoding: 'utf8', mode: 0o600 })
    try {
      fs.chmodSync(configPath, 0o600)
      fs.chmodSync(bodyPath, 0o600)
    } catch { /* Windows ignores POSIX modes; the private temp dir still isolates them */ }

    const result = await runCurlProcess({
      curlPath: options.curlPath,
      args: curlArgs({ configPath, bodyPath, url, timeoutMs }),
      timeoutMs,
      signal: options.signal,
    })

    const { status, bodyText: responseText } = splitCurlOutput(result.stdout)
    if (result.code === 28) throw timeoutError(timeoutMs)
    if (status === 0) {
      throw curlFailureError(result, { proxy, apiKey, timeoutMs })
    }
    if (status < 200 || status >= 300) {
      throw httpError({ status, bodyText: responseText, model, apiKey })
    }
    if (result.code !== 0) {
      // curl reports a transfer problem even though a status line arrived.
      throw curlFailureError(result, { proxy, apiKey, timeoutMs })
    }
    return parseGenerateContentResponse({ status, bodyText: responseText, model, apiKey })
  } finally {
    if (tempDir !== null) {
      try { fs.rmSync(tempDir, { recursive: true, force: true }) } catch { /* best effort cleanup */ }
    }
  }
}

export default generateGemini
