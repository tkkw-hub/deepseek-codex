/**
 * Model catalogs and selection helpers for the two workgroup participants:
 * DSH (DeepSeek lead) and the local Codex CLI worker.
 */

import fs from 'node:fs'
import path from 'node:path'

import { resolveCodexHome } from './contexts.js'

const EFFORT_NAMES = {
  off: '关闭',
  minimal: '极低',
  low: '低',
  medium: '中',
  high: '高',
  xhigh: '超高',
  max: '最大',
  ultra: '极限',
  persistent: '持续思考',
}

export function effortLabel(id) {
  const key = String(id ?? '')
  return EFFORT_NAMES[key] ?? key
}

/**
 * Parse only the top-level TOML string keys this plugin needs. Codex's model
 * and reasoning defaults live at the top of config.toml; profiles and plugin
 * sections are intentionally ignored.
 */
export function parseCodexConfigText(text) {
  const result = {}
  let inSection = false
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line === '' || line.startsWith('#')) continue
    if (line.startsWith('[')) {
      inSection = true
      continue
    }
    if (inSection) continue
    const match = /^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/.exec(line)
    if (match === null) continue
    let value = match[2].trim()
    if (value.startsWith('"')) {
      let end = 1
      let escaped = false
      for (; end < value.length; end += 1) {
        const char = value[end]
        if (escaped) { escaped = false; continue }
        if (char === '\\') { escaped = true; continue }
        if (char === '"') break
      }
      if (end < value.length) {
        try { value = JSON.parse(value.slice(0, end + 1)) } catch { value = value.slice(1, end) }
      }
    } else if (value.startsWith("'")) {
      const end = value.indexOf("'", 1)
      if (end > 0) value = value.slice(1, end)
    } else {
      value = value.replace(/\s+#.*$/, '').trim()
    }
    result[match[1]] = value
  }
  return {
    model: typeof result.model === 'string' ? result.model.trim() : '',
    reasoningEffort: typeof result.model_reasoning_effort === 'string' ? result.model_reasoning_effort.trim() : '',
  }
}

export function readCodexConfig(codexHome) {
  const home = resolveCodexHome(codexHome)
  const file = path.join(home, 'config.toml')
  try {
    return { ...parseCodexConfigText(fs.readFileSync(file, 'utf8')), file, warning: null }
  } catch (error) {
    return { model: '', reasoningEffort: '', file, warning: `无法读取 Codex 配置：${error instanceof Error ? error.message : String(error)}` }
  }
}

function normalizeCodexModel(entry) {
  if (entry === null || typeof entry !== 'object' || typeof entry.slug !== 'string' || entry.slug === '') return null
  const efforts = []
  const seen = new Set()
  for (const level of Array.isArray(entry.supported_reasoning_levels) ? entry.supported_reasoning_levels : []) {
    if (level === null || typeof level !== 'object' || typeof level.effort !== 'string' || level.effort === '') continue
    if (seen.has(level.effort)) continue
    seen.add(level.effort)
    efforts.push({
      id: level.effort,
      description: typeof level.description === 'string' ? level.description : '',
    })
  }
  return {
    id: entry.slug,
    name: typeof entry.display_name === 'string' && entry.display_name.trim() !== '' ? entry.display_name.trim() : entry.slug,
    description: typeof entry.description === 'string' ? entry.description : '',
    efforts,
    defaultEffort: typeof entry.default_reasoning_level === 'string' && seen.has(entry.default_reasoning_level)
      ? entry.default_reasoning_level
      : (efforts[0]?.id ?? ''),
    visibility: entry.visibility === 'hide' ? 'hide' : 'list',
    priority: Number.isFinite(entry.priority) ? entry.priority : 999,
  }
}

export function readCodexCatalog(codexHome) {
  const home = resolveCodexHome(codexHome)
  const cachePath = path.join(home, 'models_cache.json')
  try {
    const raw = JSON.parse(fs.readFileSync(cachePath, 'utf8'))
    const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.models) ? raw.models : [])
    const models = []
    const seen = new Set()
    for (const entry of list) {
      const model = normalizeCodexModel(entry)
      if (model === null || seen.has(model.id)) continue
      seen.add(model.id)
      models.push(model)
    }
    return { models, path: cachePath, warning: models.length === 0 ? 'Codex 模型目录为空' : null }
  } catch (error) {
    return {
      models: [],
      path: cachePath,
      warning: `无法读取 Codex 模型目录（${cachePath}）：${error instanceof Error ? error.message : String(error)}`,
    }
  }
}

function syntheticCodexModel(id, effort = '', name = '') {
  return {
    id,
    name: name !== '' ? name : id,
    description: '',
    efforts: effort !== '' ? [{ id: effort, description: '' }] : [],
    defaultEffort: effort,
    visibility: 'list',
    priority: 999,
    synthetic: true,
  }
}

/**
 * Resolve the effective Codex model/effort plus the UI-facing model catalog.
 * Explicit settings win; otherwise the top-level Codex config defaults apply.
 */
export function resolveCodexState({ codexHome, explicitModel = '', explicitEffort = '' } = {}) {
  const config = readCodexConfig(codexHome)
  const catalog = readCodexCatalog(codexHome)
  const warnings = []
  if (config.warning !== null) warnings.push(config.warning)
  if (catalog.warning !== null) warnings.push(catalog.warning)

  const models = [...catalog.models]
  const configModel = config.model
  const configEffort = config.reasoningEffort
  const modelMap = new Map(models.map(model => [model.id, model]))
  if (configModel !== '' && !modelMap.has(configModel)) {
    const synthetic = syntheticCodexModel(configModel, configEffort, configModel)
    models.push(synthetic)
    modelMap.set(configModel, synthetic)
  }

  let explicitActive = false
  let currentModel = configModel
  let currentEffort = configEffort
  if (typeof explicitModel === 'string' && explicitModel !== '') {
    const explicitInfo = modelMap.get(explicitModel)
    if (explicitInfo !== undefined) {
      explicitActive = true
      currentModel = explicitModel
      currentEffort = typeof explicitEffort === 'string' && explicitEffort !== ''
        ? explicitEffort
        : explicitInfo.defaultEffort
    } else {
      warnings.push(`已保存的 Codex 模型 ${explicitModel} 不在当前模型目录中，已回退到配置默认值`)
    }
  }
  if (currentModel === '' && models.length > 0) {
    const first = models.find(model => model.visibility !== 'hide') ?? models[0]
    currentModel = first.id
  }
  let info = modelMap.get(currentModel)
  if (info === undefined && currentModel !== '') {
    info = syntheticCodexModel(currentModel, currentEffort, currentModel)
    models.push(info)
    modelMap.set(currentModel, info)
  }
  if (info !== undefined) {
    if (currentEffort === '' || !info.efforts.some(effort => effort.id === currentEffort)) {
      currentEffort = info.defaultEffort || info.efforts[0]?.id || ''
    }
  } else {
    currentEffort = ''
  }

  const visibleIds = new Set(
    models
      .filter(model => model.visibility !== 'hide' || model.id === currentModel || model.id === configModel)
      .map(model => model.id),
  )
  const uiModels = models
    .filter(model => visibleIds.has(model.id))
    .map(model => ({ ...model }))

  return {
    current: { model: currentModel, reasoningEffort: currentEffort },
    models: uiModels,
    config: { model: configModel, reasoningEffort: configEffort, path: config.file },
    explicit: explicitActive,
    warnings,
  }
}

/**
 * Validate a user-requested Codex selection. Throws a readable error when the
 * model or reasoning level is not offered by the Codex catalog.
 */
export function validateCodexSelection({ codexHome, model, reasoningEffort } = {}) {
  const id = typeof model === 'string' ? model.trim() : ''
  if (id === '') throw new Error('缺少 Codex 模型 ID')
  const catalog = readCodexCatalog(codexHome)
  const info = catalog.models.find(entry => entry.id === id)
  if (info === undefined) {
    throw new Error(catalog.warning ?? `Codex 模型目录中找不到模型：${id}`)
  }
  let effort = typeof reasoningEffort === 'string' ? reasoningEffort.trim() : ''
  if (effort === '') {
    effort = info.defaultEffort || info.efforts[0]?.id || ''
  } else if (!info.efforts.some(entry => entry.id === effort)) {
    throw new Error(`模型 ${id} 不支持思考强度：${effort}`)
  }
  return {
    model: id,
    modelName: info.name,
    reasoningEffort: effort,
    effortName: effortLabel(effort),
    info,
  }
}

/** For read-only handoff tasks, avoid persistent/ultra long-running efforts. */
export function handoffSafeCodexEffort(info, requestedEffort) {
  if (info === undefined || info === null) return requestedEffort
  if (requestedEffort !== 'persistent' && requestedEffort !== 'ultra') return requestedEffort
  if (info.efforts.some(effort => effort.id === 'high')) return 'high'
  return info.defaultEffort || info.efforts[0]?.id || ''
}

/**
 * List the DSH model catalog for the DeepSeek lead. Each model carries the
 * reasoning levels advertised by its adapter.
 */
export async function listDshModelOptions({ llm, signal, timeoutMs = 15_000 } = {}) {
  if (llm === undefined || llm === null || typeof llm.listProviders !== 'function') {
    return { models: [], providers: [], warnings: ['DSH 模型服务不可用'] }
  }
  const warnings = []
  let providers = []
  try {
    providers = await llm.listProviders()
  } catch (error) {
    return { models: [], providers: [], warnings: [`读取 DSH 模型提供方失败：${error instanceof Error ? error.message : String(error)}`] }
  }
  const models = []
  for (const provider of providers) {
    const providerId = typeof provider?.id === 'string' ? provider.id : ''
    if (providerId === '') continue
    let entries = []
    try {
      entries = await llm.listModels(providerId)
    } catch (error) {
      warnings.push(`${provider?.name ?? providerId}: ${error instanceof Error ? error.message : String(error)}`)
      continue
    }
    for (const entry of Array.isArray(entries) ? entries : []) {
      if (entry === null || typeof entry !== 'object' || typeof entry.id !== 'string' || entry.id === '') continue
      let info = null
      const localSignal = signal ?? (typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined)
      try {
        info = await llm.resolveModelInfo(providerId, entry.id, localSignal)
      } catch (error) {
        warnings.push(`${entry.id}: ${error instanceof Error ? error.message : String(error)}`)
        continue
      }
      const efforts = []
      const seen = new Set()
      for (const effort of Array.isArray(info?.reasoning?.efforts) ? info.reasoning.efforts : []) {
        if (effort === null || typeof effort !== 'object' || typeof effort.id !== 'string' || effort.id === '') continue
        if (seen.has(effort.id)) continue
        seen.add(effort.id)
        efforts.push({
          id: effort.id,
          name: typeof effort.name === 'string' && effort.name !== '' ? effort.name : effortLabel(effort.id),
          description: typeof effort.description === 'string' ? effort.description : '',
        })
      }
      const defaultEffort = typeof info?.reasoning?.defaultEffort === 'string' && seen.has(info.reasoning.defaultEffort)
        ? info.reasoning.defaultEffort
        : ''
      models.push({
        key: `${providerId}::${entry.id}`,
        provider: providerId,
        providerName: typeof provider.name === 'string' && provider.name !== '' ? provider.name : providerId,
        id: entry.id,
        name: typeof entry.name === 'string' && entry.name !== '' ? entry.name : entry.id,
        description: typeof entry.description === 'string' ? entry.description : '',
        efforts,
        defaultEffort,
        contextWindow: info?.context?.contextWindow ?? null,
      })
    }
  }
  return { models, providers, warnings }
}
