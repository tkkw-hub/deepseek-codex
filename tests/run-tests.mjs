/**
 * Zero-dependency tests for the workgroup's pure pieces. Run with:
 *   node codex-workgroup/tests/run-tests.mjs
 */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { PassThrough, Readable } from 'node:stream'

import { detectQuotaLimit, quotaResumeAt } from '../host/quota.js'
import { formatCodexDuration, runCodex } from '../host/codex.js'
import { WorkgroupEngine } from '../host/engine.js'
import {
  DEFAULT_CODEX_IDLE_TIMEOUT_MS, DEFAULT_CODEX_TIMEOUT_MS, STATE_VERSION,
  createDefaultState, normalizeState,
} from '../host/state.js'
import {
  handoffSafeCodexEffort, listDshModelOptions, parseCodexConfigText, readCodexCatalog,
  resolveCodexState, validateCodexSelection,
} from '../host/models.js'
import {
  cleanContextTitle, isVisibleCodexThread, isVisibleDeepSeekHeader,
  renderCodexTranscript, renderDeepSeekTranscript,
} from '../host/contexts.js'
import {
  buildCodexHandoffBody, buildCodexPrompt, buildContextHandoffPrompt, buildUserWakePrompt, contextBriefingLines,
} from '../host/prompts.js'
import { bridgeToolEligibility } from '../index.js'
import { classifyUpload, resolveUploadPath, sanitizeUploadName } from '../host/uploads.js'
import { buildGeminiContextHandoffPrompt } from '../host/prompts.js'

const OK = (name) => console.log(`ok - ${name}`)

// ---------------------------------------------------------------------------
// quota parsing
const base = new Date('2026-12-27T17:00:00+08:00').getTime()
assert.equal(detectQuotaLimit('ordinary ENOENT failure', base), null)
{
  const q = detectQuotaLimit('You’ve hit your usage limit ... try again at 6:58 PM.', base)
  assert.equal(q.kind, 'absolute')
  assert.equal(q.raw, '6:58 PM')
  assert.equal(new Date(q.at).getHours(), 18)
  assert.equal(new Date(q.at).getMinutes(), 58)
  assert.equal(new Date(q.at).getDate(), 27)
  const late = detectQuotaLimit('usage limit; try again at 6:58 PM', new Date('2026-12-27T20:00:00+08:00').getTime())
  assert.equal(new Date(late.at).getDate(), 28)
  const rel = detectQuotaLimit('usage limit hit; try again in 3 hours 5 minutes', base)
  assert.equal(rel.kind, 'relative')
  assert.equal(rel.at - base, (3 * 60 + 5) * 60_000)
}
assert.equal(detectQuotaLimit('usage limit reached but no timing', base).kind, 'fallback')
assert.equal(quotaResumeAt({ at: null, kind: 'fallback' }, base, 60_000), base + 60_000)
OK('quota parsing')

// ---------------------------------------------------------------------------
// bridge-tool eligibility across restarts
assert.equal(bridgeToolEligibility({
  agentId: 'session-root', workerId: 'session-worker', preset: 'standard',
  header: { origin: undefined, delegationDepth: 0 },
}), true, 'a restored root Session may carry delegationDepth 0')
assert.equal(bridgeToolEligibility({
  agentId: 'session-child', workerId: 'session-worker', preset: 'standard',
  header: { origin: 'subagent', delegationDepth: 1 },
}), false)
assert.equal(bridgeToolEligibility({
  agentId: 'session-child', workerId: 'session-worker', preset: 'standard',
  header: { delegationDepth: 1 },
}), false)
assert.equal(bridgeToolEligibility({
  agentId: 'session-qq', workerId: 'session-worker', preset: 'qq-chat-v2',
  header: { delegationDepth: 0 },
}), false)
assert.equal(bridgeToolEligibility({
  agentId: 'session-worker', workerId: 'session-worker', preset: 'standard',
  header: { delegationDepth: 0 },
}), false)
OK('bridge tool eligibility')

// ---------------------------------------------------------------------------
// imported conversation eligibility, titles and transcripts
assert.equal(
  cleanContextTitle('# Files mentioned by the user:\n\n## My request:\n接手这个项目', ''),
  '接手这个项目',
)
assert.equal(
  cleanContextTitle('# Files mentioned by the user:\n\n## 示例项目-AI官网改稿.md: C:/tmp/x.md\n\n## My request:', ''),
  '示例项目-AI官网改稿',
)
assert.equal(cleanContextTitle('', '', '未命名对话'), '未命名对话')
assert.equal(isVisibleCodexThread({ id: 't1', source: 'vscode', first_user_message: 'hello' }), true)
assert.equal(isVisibleCodexThread({ id: 't2', source: '{"subagent":{"other":"guardian"}}', first_user_message: '' }), false)
assert.equal(isVisibleCodexThread({ id: 't3', source: 'exec', first_user_message: '你正在一个多人工作群中作为 Codex 执行任务。' }), false)
assert.equal(isVisibleCodexThread({ id: 't4', source: 'exec', first_user_message: 'Reply with exactly OK and nothing else.' }), false)
assert.equal(isVisibleCodexThread({ id: 't5', source: 'exec', first_user_message: '[历史对话交接任务]' }), false)
const rootHeader = { id: 'session-root', cwd: 'C:\\work\\project', createdAt: 1, delegationDepth: 0, agentPreset: 'standard' }
assert.equal(isVisibleDeepSeekHeader(rootHeader, 'session-worker'), true)
assert.equal(isVisibleDeepSeekHeader({ ...rootHeader, id: 'session-worker' }, 'session-worker'), false)
assert.equal(isVisibleDeepSeekHeader({ ...rootHeader, origin: 'side' }, 'session-worker'), false)
assert.equal(isVisibleDeepSeekHeader({ ...rootHeader, delegationDepth: 1 }, 'session-worker'), false)
assert.equal(isVisibleDeepSeekHeader({ ...rootHeader, agentPreset: 'qq-chat-v2' }, 'session-worker'), false)
assert.equal(isVisibleDeepSeekHeader({ ...rootHeader, cwd: path.join(os.tmpdir(), 'dsh-probe') }, 'session-worker'), false)

const codexRollout = [
  JSON.stringify({ timestamp: '2026-12-27T10:00:00.000Z', type: 'session_meta', payload: { id: 't1', cwd: 'C:\\work' } }),
  JSON.stringify({ timestamp: '2026-12-27T10:00:01.000Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '开始处理' }] } }),
  JSON.stringify({ timestamp: '2026-12-27T10:00:02.000Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>\n<cwd>C:\\work</cwd>\n</environment_context>' }] } }),
  JSON.stringify({ timestamp: '2026-12-27T10:00:03.000Z', type: 'response_item', payload: { type: 'message', role: 'developer', content: [{ type: 'input_text', text: 'hidden developer note' }] } }),
  JSON.stringify({ timestamp: '2026-12-27T10:00:04.000Z', type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '好的，我来处理。' }] } }),
  JSON.stringify({ timestamp: '2026-12-27T10:00:05.000Z', type: 'response_item', payload: { type: 'custom_tool_call', name: 'exec', input: 'console.log(1)', call_id: 'call-1' } }),
  JSON.stringify({ timestamp: '2026-12-27T10:00:06.000Z', type: 'response_item', payload: { type: 'custom_tool_call_output', call_id: 'call-1', output: [{ type: 'input_text', text: 'OUTPUT-123' }, { type: 'input_text', text: 'B'.repeat(9000) }] } }),
  JSON.stringify({ timestamp: '2026-12-27T10:00:07.000Z', type: 'response_item', payload: { type: 'function_call', name: 'read', arguments: '{"file_path":"a"}', call_id: 'call-2' } }),
  JSON.stringify({ timestamp: '2026-12-27T10:00:08.000Z', type: 'response_item', payload: { type: 'function_call_output', call_id: 'call-2', output: 'FILE-CONTENT' } }),
].join('\n')
{
  const rendered = renderCodexTranscript({
    title: '测试 Codex 对话', sourceId: 't1', cwd: 'C:\\work',
    createdAt: Date.parse('2026-12-27T10:00:00Z'), updatedAt: Date.parse('2026-12-27T10:00:08Z'),
    rawFileName: 't1.raw.jsonl', rawBytes: 1234, rawText: codexRollout,
  })
  assert.equal(rendered.stats.userMessages, 1)
  assert.equal(rendered.stats.assistantMessages, 1)
  assert.equal(rendered.stats.toolCalls, 2)
  assert.equal(rendered.stats.toolOutputs, 2)
  assert.equal(rendered.stats.skippedContextMessages, 2)
  assert.match(rendered.markdown, /# Codex 历史对话：测试 Codex 对话/)
  assert.match(rendered.markdown, /### 用户 #1/)
  assert.match(rendered.markdown, /开始处理/)
  assert.match(rendered.markdown, /工具调用 · exec/)
  assert.match(rendered.markdown, /OUTPUT-123/)
  assert.match(rendered.markdown, /已截断/)
  assert.doesNotMatch(rendered.markdown, /hidden developer note/)
  assert.match(rendered.markdown, /用户消息索引/)
}

const deepSeekEvents = [
  { type: 'session/title', seq: 1, time: 1000, data: { title: '旧 DeepSeek 对话' } },
  { type: 'user/message', seq: 8, time: 2000, data: { source: { kind: 'user' }, content: [{ type: 'text', text: '继续完成这件事' }, { type: 'image', attachment: { attachmentId: 'sha256:abc', name: 'screen.png', width: 10, height: 20 } }] } },
  { type: 'developer/message', seq: 9, time: 2100, data: { message: { content: [{ type: 'text', text: 'hidden developer' }] } } },
  { type: 'assistant/message', seq: 16, time: 3000, data: { message: { content: [{ type: 'reasoning', text: 'hidden reasoning' }, { type: 'text', text: '我已经检查过。' }] } } },
  { type: 'tool/call', seq: 20, time: 3100, data: { name: 'read', arguments: '{"file_path":"a.txt"}', callId: 'c1' } },
  { type: 'tool/result', seq: 21, time: 3200, data: { toolCallId: 'c1', message: { content: [{ type: 'text', text: `RESULT-${'C'.repeat(9000)}` }] } } },
  { type: 'user/message', seq: 30, time: 4000, data: { source: { kind: 'runtime-context' }, content: [{ type: 'text', text: 'runtime-injection' }] } },
  { type: 'compaction/summary', seq: 40, time: 5000, data: { summary: [{ type: 'text', text: '压缩摘要内容' }] } },
]
{
  const header = { id: 'session-test', createdAt: 1000, cwd: 'C:\\work\\project', agentPreset: 'standard' }
  const rendered = renderDeepSeekTranscript({
    title: '旧 DeepSeek 对话', header, events: deepSeekEvents,
    rawFileName: 'x.raw.jsonl', rawBytes: 4321,
  })
  assert.equal(rendered.stats.userMessages, 1)
  assert.equal(rendered.stats.assistantMessages, 1)
  assert.equal(rendered.stats.toolCalls, 1)
  assert.equal(rendered.stats.toolOutputs, 1)
  assert.equal(rendered.stats.summaries, 1)
  assert.equal(rendered.stats.skippedContexts, 2)
  assert.match(rendered.markdown, /# DeepSeek 历史对话：旧 DeepSeek 对话/)
  assert.match(rendered.markdown, /继续完成这件事/)
  assert.match(rendered.markdown, /我已经检查过/)
  assert.match(rendered.markdown, /工具调用 · read · c1 · seq 20/)
  assert.match(rendered.markdown, /RESULT-/)
  assert.match(rendered.markdown, /已截断/)
  assert.match(rendered.markdown, /压缩摘要内容/)
  assert.match(rendered.markdown, /图片附件/)
  assert.doesNotMatch(rendered.markdown, /hidden developer/)
  assert.doesNotMatch(rendered.markdown, /hidden reasoning/)
  assert.match(rendered.markdown, /用户消息索引/)
}

const sampleContext = {
  source: 'codex', target: 'deepseek', title: '旧 Codex 项目',
  transcriptPath: 'C:\\work\\.workgroup\\contexts\\a.md',
  rawPath: 'C:\\work\\.workgroup\\contexts\\a.raw.jsonl',
  userMessages: 3, assistantMessages: 4, toolCalls: 5,
}
{
  const briefing = contextBriefingLines([sampleContext]).join('\n')
  assert.match(briefing, /Codex → DeepSeek 接手/)
  assert.match(briefing, /a\.md/)
  const wake = buildUserWakePrompt({
    text: '继续', workspace: 'C:\\work', quotaLine: '当前没有检测到额度限制', taskSummary: '', bothMentioned: false,
    contexts: [sampleContext],
  })
  assert.match(wake, /a\.md/)
  const handoff = buildContextHandoffPrompt({ context: sampleContext, contexts: [sampleContext], workspace: 'C:\\work' })
  assert.match(handoff, /历史对话交接/)
  assert.match(handoff, /只读/)
  assert.match(handoff, /a\.md/)
  assert.match(handoff, /不要重做已完成的部分/)
  assert.match(handoff, /不要修改、创建或删除任何文件/)
  assert.match(handoff, /\[WG_INTERNAL kind=user\]$/)
  const codexBody = buildCodexHandoffBody({
    context: { ...sampleContext, source: 'deepseek', target: 'codex', title: '旧 DeepSeek 项目' },
    workspace: 'C:\\work',
  })
  assert.ok(codexBody.startsWith('[历史对话交接任务]'))
  assert.match(codexBody, /a\.md/)
  assert.match(codexBody, /不要重做已完成的部分/)
  assert.match(codexBody, /只读/)
  const handoffTaskPrompt = buildCodexPrompt({
    task: { id: 'task-9', kind: 'handoff', body: codexBody },
    workspace: 'C:\\work',
    contexts: [],
  })
  assert.match(handoffTaskPrompt, /只读/)
  assert.match(handoffTaskPrompt, /不要修改、创建或删除任何文件/)
  assert.doesNotMatch(handoffTaskPrompt, /直接动手完成/)
  const normalTaskPrompt = buildCodexPrompt({
    task: { id: 'task-10', kind: 'task', body: '修复测试' },
    workspace: 'C:\\work',
    contexts: [],
  })
  assert.match(normalTaskPrompt, /直接动手完成/)
}
OK('imported context eligibility, titles, transcripts and prompts')

// ---------------------------------------------------------------------------
// Codex JSONL runner with deterministic fake children
function fakeCodex(events, exitCode, stderrText = '') {
  const calls = []
  const spawnImpl = (executable, args, options) => {
    calls.push({ executable, args, options })
    const child = new EventEmitter()
    child.pid = 424242
    child.stdin = new PassThrough()
    child.stdout = new PassThrough()
    child.stderr = new PassThrough()
    child.killed = false
    child.kill = () => {
      child.killed = true
      child.emit('close', null, 'SIGKILL')
    }
    let input = ''
    child.stdin.on('data', chunk => { input += chunk.toString('utf8') })
    child.stdin.on('finish', () => {
      setTimeout(() => {
        for (const event of events) child.stdout.write(`${JSON.stringify(event)}\n`)
        if (stderrText !== '') child.stderr.write(stderrText)
        child.stdout.end()
        child.stderr.end()
        setTimeout(() => child.emit('close', exitCode, null), 5)
      }, 5)
    })
    return child
  }
  return { spawnImpl, calls }
}

/**
 * Fake Codex that keeps emitting progress ticks and optionally finishes or
 * stays silent. It has no pid so killProcessTree uses child.kill() and never
 * invokes taskkill against a synthetic process id.
 */
function fakeStreamingCodex({ ticks = 0, intervalMs = 60, finishAfterTicks = false, finalText = 'streamed done' } = {}) {
  const spawnImpl = (executable, args, options) => {
    const child = new EventEmitter()
    child.pid = undefined
    child.stdin = new PassThrough()
    child.stdout = new PassThrough()
    child.stderr = new PassThrough()
    child.killed = false
    let timer = null
    let closed = false
    let tick = 0
    child.kill = () => {
      child.killed = true
      child.emit('close', null, 'SIGKILL')
    }
    child.on('close', () => {
      closed = true
      if (timer !== null) { clearTimeout(timer); timer = null }
    })
    child.stdin.on('finish', () => {
      const step = () => {
        if (closed) return
        tick += 1
        child.stdout.write(`${JSON.stringify({
          type: 'item.started',
          item: { id: `item_${tick}`, type: 'command_execution', command: `echo tick ${tick}`, status: 'in_progress' },
        })}\n`)
        if (finishAfterTicks && tick >= ticks) {
          child.stdout.write(`${JSON.stringify({ type: 'item.completed', item: { id: 'final', type: 'agent_message', text: finalText } })}\n`)
          child.stdout.write(`${JSON.stringify({ type: 'turn.completed' })}\n`)
          child.stdout.end()
          child.stderr.end()
          timer = setTimeout(() => child.emit('close', 0, null), 10)
          return
        }
        if (tick < ticks) timer = setTimeout(step, intervalMs)
      }
      timer = setTimeout(step, 10)
    })
    return child
  }
  return { spawnImpl }
}

{
  const { spawnImpl, calls } = fakeCodex([
    { type: 'thread.started', thread_id: '01a2-test' },
    { type: 'turn.started' },
    { type: 'item.started', item: { id: 'item_1', type: 'command_execution', command: 'echo hello', status: 'in_progress' } },
    { type: 'item.completed', item: { id: 'item_1', type: 'command_execution', command: 'echo hello', exit_code: 0, status: 'completed' } },
    { type: 'item.completed', item: { id: 'item_2', type: 'agent_message', text: 'All done.\n可交给 DeepSeek：整理说明。' } },
    { type: 'turn.completed' },
  ], 0)
  const result = await runCodex({
    executable: '/fake/codex', cwd: process.cwd(), prompt: 'do the thing', spawnImpl,
  })
  assert.equal(result.ok, true)
  assert.equal(result.finalText, 'All done.\n可交给 DeepSeek：整理说明。')
  assert.equal(result.quota, null)
  assert.equal(result.threadId, '01a2-test')
  assert.match(result.processLog[0], /echo hello/)
  assert.match(calls[0].args.join(' '), /--ask-for-approval never --sandbox workspace-write exec/)
  assert.match(calls[0].args.join(' '), / -$/)
}
OK('Codex successful JSONL run')

{
  const { spawnImpl, calls } = fakeCodex([
    { type: 'thread.started', thread_id: '01a2-model' },
    { type: 'turn.started' },
    { type: 'item.completed', item: { id: 'item_1', type: 'agent_message', text: 'ok' } },
    { type: 'turn.completed' },
  ], 0)
  const result = await runCodex({
    executable: '/fake/codex', cwd: process.cwd(), prompt: 'do the thing',
    model: 'gpt-6.3-astra', reasoningEffort: 'persistent', spawnImpl,
  })
  assert.equal(result.ok, true)
  const args = calls[0].args
  assert.equal(args[args.length - 1], '-')
  assert.match(args.join(' '), /--model gpt-6\.3-astra --effort persistent -$/)
}
OK('Codex model and persistent effort flags')

{
  const limit = 'You’ve hit your usage limit. Visit https://chatgpt.com/settings/usage or try again at 6:58 PM.'
  const { spawnImpl } = fakeCodex([
    { type: 'thread.started', thread_id: '01a2-limit' },
    { type: 'turn.started' },
    { type: 'error', message: limit },
    { type: 'turn.failed', error: { message: limit } },
  ], 1)
  const result = await runCodex({
    executable: '/fake/codex', cwd: process.cwd(), prompt: 'do the thing', spawnImpl,
  })
  assert.equal(result.ok, false)
  assert.equal(result.quota.kind, 'absolute')
  assert.equal(result.quota.raw, '6:58 PM')
  assert.match(result.errorText, /usage limit/)
}
OK('Codex quota failure')

{
  const { spawnImpl } = fakeCodex([
    { type: 'thread.started', thread_id: '01a2-empty' },
    { type: 'turn.started' },
    { type: 'turn.completed' },
  ], 0)
  const result = await runCodex({
    executable: '/fake/codex', cwd: process.cwd(), prompt: 'do the thing', spawnImpl,
  })
  assert.equal(result.ok, false)
  assert.match(result.errorText, /未返回最终文本|最终文本/)
}
OK('Codex missing final answer')

{
  // Active output resets the idle watchdog even when the run is much longer
  // than both the idle timeout and the old hard-coded 30-minute default.
  const { spawnImpl } = fakeStreamingCodex({ ticks: 6, intervalMs: 55, finishAfterTicks: true })
  const result = await runCodex({
    executable: '/fake/codex', cwd: process.cwd(), prompt: 'keep working',
    timeoutMs: 2_500, idleTimeoutMs: 170, spawnImpl,
  })
  assert.equal(result.ok, true)
  assert.equal(result.timedOut, false)
  assert.equal(result.timeoutKind, null)
  assert.equal(result.finalText, 'streamed done')
  assert.ok(result.durationMs >= 280, `expected active run to outlive the idle window, got ${result.durationMs}ms`)
}
OK('Codex streamed activity keeps a long run alive past the idle watchdog')

{
  const { spawnImpl } = fakeStreamingCodex({ ticks: 1, finishAfterTicks: false })
  const result = await runCodex({
    executable: '/fake/codex', cwd: process.cwd(), prompt: 'go silent',
    timeoutMs: 2_500, idleTimeoutMs: 160, spawnImpl,
  })
  assert.equal(result.ok, false)
  assert.equal(result.timedOut, true)
  assert.equal(result.timeoutKind, 'idle')
  assert.match(result.errorText, /没有任何输出/)
  assert.match(result.errorText, /可能已卡住/)
  assert.ok(result.durationMs < 2_000)
}
OK('Codex idle watchdog terminates a silent/stuck run with a clear reason')

{
  const { spawnImpl } = fakeStreamingCodex({ ticks: 1_000, intervalMs: 35, finishAfterTicks: false })
  const result = await runCodex({
    executable: '/fake/codex', cwd: process.cwd(), prompt: 'run forever',
    timeoutMs: 360, idleTimeoutMs: 260, spawnImpl,
  })
  assert.equal(result.ok, false)
  assert.equal(result.timedOut, true)
  assert.equal(result.timeoutKind, 'hard')
  assert.match(result.errorText, /单任务上限/)
  assert.ok(result.durationMs >= 300 && result.durationMs < 2_000, `hard cap should fire around 360ms, got ${result.durationMs}ms`)
}
OK('Codex hard task cap still stops a continuously active task')

{
  const defaults = createDefaultState({ workspace: 'C:\\work', roomName: 'Codex 工作组', workerPreset: 'standard' })
  assert.equal(STATE_VERSION, 5)
  assert.equal(defaults.settings.codexTimeoutMs, DEFAULT_CODEX_TIMEOUT_MS)
  assert.equal(defaults.settings.codexIdleTimeoutMs, DEFAULT_CODEX_IDLE_TIMEOUT_MS)
  assert.equal(defaults.settings.continuousMode, true)
  assert.equal(defaults.settings.continuousMinMs, 90 * 60_000)
  assert.equal(defaults.settings.continuousMaxMs, 4 * 60 * 60_000)
  assert.equal(DEFAULT_CODEX_TIMEOUT_MS, 4 * 60 * 60_000)
  assert.equal(DEFAULT_CODEX_IDLE_TIMEOUT_MS, 30 * 60_000)
  assert.equal(formatCodexDuration(DEFAULT_CODEX_TIMEOUT_MS), '4 小时')
  assert.equal(formatCodexDuration(DEFAULT_CODEX_IDLE_TIMEOUT_MS), '30 分钟')

  // A v2 state stored the old 30-minute default. It must migrate to the new
  // 4-hour default instead of silently keeping the too-short limit.
  const legacy = normalizeState({ version: 2, settings: { codexTimeoutMs: 30 * 60_000 } }, defaults)
  assert.equal(legacy.version, 5)
  assert.equal(legacy.settings.codexTimeoutMs, DEFAULT_CODEX_TIMEOUT_MS)
  assert.equal(legacy.settings.codexIdleTimeoutMs, DEFAULT_CODEX_IDLE_TIMEOUT_MS)
  assert.equal(legacy.settings.continuousMode, true)
  assert.deepEqual(legacy.sessions, [])
  const legacyTaskState = normalizeState({
    version: 4,
    room: { id: 'main' },
    tasks: [{ id: 'task-9', status: 'done' }],
    messages: [],
    contexts: [],
  }, defaults)
  assert.equal(legacyTaskState.tasks[0].sessionId, 'main')
  assert.equal(legacyTaskState.version, 5)

  // An explicit value in a v3 state (including 30 minutes or a disabled idle
  // watchdog) is preserved on later loads.
  const explicit = normalizeState({
    version: 5,
    settings: {
      codexTimeoutMs: 30 * 60_000, codexIdleTimeoutMs: 0,
      continuousMode: false, continuousMinMs: 20 * 60_000, continuousMaxMs: 2 * 60 * 60_000,
    },
  }, defaults)
  assert.equal(explicit.settings.codexTimeoutMs, 30 * 60_000)
  assert.equal(explicit.settings.codexIdleTimeoutMs, 0)
  assert.equal(explicit.settings.continuousMode, false)
  assert.equal(explicit.settings.continuousMinMs, 20 * 60_000)
  assert.equal(explicit.settings.continuousMaxMs, 2 * 60 * 60_000)
}
OK('long-task timeout and continuous-mode defaults with state migration')

// ---------------------------------------------------------------------------
// Engine transitions with a minimal context
function makeEngine(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-workgroup-test-'))
  const codexHome = path.join(dir, 'codex-home')
  fs.mkdirSync(codexHome, { recursive: true })
  const services = options.services ?? {}
  const ctx = {
    agentDefaultModel: { currentSelection: () => ({ provider: 'test', model: 'test-model', reasoningEffort: 'off' }) },
    agents: { get: () => undefined, list: () => [] },
    get: (name) => services[name],
    on: () => () => {},
  }
  const engine = new WorkgroupEngine(ctx, { workspace: process.cwd(), stateDir: dir, codexHome, ...(options.config ?? {}) })
  engine.persistNow = () => {}
  engine.schedulePump = () => {}
  engine.reviewPrompts = []
  engine.enqueueWorkerWake = (prompt) => { engine.reviewPrompts.push(prompt) }
  return { engine, dir, codexHome }
}

function enableGemini(engine, reply = 'Gemini 回复') {
  engine.geminiConfigured = true
  engine.geminiKeyChecked = true
  engine.geminiRequests = []
  engine.geminiRequest = async (payload) => {
    engine.geminiRequests.push(payload)
    const value = typeof reply === 'function' ? await reply(payload) : reply
    if (value !== null && typeof value === 'object' && typeof value.text === 'string') {
      return { model: payload.model ?? 'gemini-3.5-flash', durationMs: 12, finishReason: 'STOP', ...value }
    }
    return { text: value, model: payload.model ?? 'gemini-3.5-flash', durationMs: 12, finishReason: 'STOP' }
  }
  return engine
}

function makeTask(engine, id, extra = {}) {
  const now = Date.now()
  const task = {
    id, title: `Task ${id}`, body: 'Fix the tests and report commands.',
    sessionId: engine.state.room.id,
    source: 'lead', parentTaskId: null, rootTaskId: id, round: 0, status: 'queued',
    createdAt: now, startedAt: now, finishedAt: null, durationMs: null, attempts: 1,
    resumeAt: null, error: null, progress: '', processLog: [], logPath: null, result: null,
    threadId: null, originalRequest: null, roundNote: null, autoReviewRequestedAt: null, ...extra,
  }
  engine.state.tasks.push(task)
  return task
}

function fakeRun(overrides = {}) {
  return {
    ok: true, exitCode: 0, signal: null, threadId: 'thr-1', finalText: 'Done. Tests pass.',
    errors: [], errorText: '', warnings: [], processLog: ['$ npm test'], quota: null,
    timedOut: false, aborted: false, spawnError: null, durationMs: 1234, logPath: null,
    sawTurnCompleted: true, sawTurnFailed: false, ...overrides,
  }
}

{
  const { engine, dir } = makeEngine()
  try {
    const task = makeTask(engine, 'task-1')
    engine.completeCodexRun(task, fakeRun())
    assert.equal(task.status, 'done')
    assert.equal(task.result, 'Done. Tests pass.')
    assert.equal(engine.state.messages.filter(m => m.author === 'codex' && m.kind === 'message').length, 1)
    assert.equal(engine.reviewPrompts.length, 1)
    assert.match(engine.reviewPrompts[0], /Done\. Tests pass\./)
    assert.match(engine.reviewPrompts[0], /第 0 轮自动复查/)
    assert.match(engine.reviewPrompts[0], /持续工作模式/)
    assert.match(engine.reviewPrompts[0], /Codex 保持当前思考强度/)
    assert.match(engine.reviewPrompts[0], /最低目标 1\.5 小时/)
    assert.match(engine.reviewPrompts[0], /不要停下来等用户确认/)
    assert.match(engine.reviewPrompts[0], /workgroup_dispatch_codex/)
    assert.match(engine.reviewPrompts[0], /WG_INTERNAL kind=review task=task-1 round=0/)
    assert.ok(Number.isFinite(task.autoReviewRequestedAt))
    engine.state.settings.autoReview = false
    const second = makeTask(engine, 'task-2')
    engine.completeCodexRun(second, fakeRun({ finalText: 'Second done.' }))
    assert.equal(engine.reviewPrompts.length, 1)
    assert.equal(second.status, 'done')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('auto-review wake on Codex completion')

{
  const { engine, dir } = makeEngine()
  try {
    engine.state.settings.autoResume = true
    const task = makeTask(engine, 'task-1', { status: 'running' })
    const queued = makeTask(engine, 'task-2', { status: 'queued' })
    const now = Date.now()
    engine.handleQuotaFailure(task, fakeRun({
      ok: false, exitCode: 1, finalText: '', quota: { at: now + 5_000, raw: '5 seconds', kind: 'absolute' }, errorText: 'usage limit next at 17:01',
    }), now)
    assert.equal(task.status, 'waiting_quota')
    assert.equal(queued.status, 'waiting_quota')
    assert.ok(engine.state.quota.limitedUntil >= now + 60_000)
    assert.equal(engine.reviewPrompts.length, 0)
    // Simulate the clock reaching the reset instant.
    engine.state.quota.limitedUntil = Date.now() - 1
    task.resumeAt = Date.now() - 1
    queued.resumeAt = Date.now() - 1
    engine.tick()
    assert.equal(engine.state.quota.limitedUntil, null)
    assert.equal(task.status, 'queued')
    assert.equal(queued.status, 'queued')
    assert.ok(engine.state.messages.some(m => /额度窗口已恢复/.test(m.text)))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('quota wait and automatic requeue')

{
  const { engine, dir } = makeEngine()
  try {
    engine.state.settings.autoResume = false
    const task = makeTask(engine, 'task-1', { status: 'running' })
    const now = Date.now()
    engine.handleQuotaFailure(task, fakeRun({
      ok: false, exitCode: 1, finalText: '', quota: { at: null, raw: null, kind: 'fallback' }, errorText: 'usage limit no time',
    }), now)
    assert.equal(task.status, 'waiting_quota')
    engine.state.quota.limitedUntil = Date.now() - 1
    engine.tick()
    assert.equal(engine.state.quota.limitedUntil, null)
    assert.equal(task.status, 'waiting_quota')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('auto-resume off keeps waiting tasks for manual retry')

{
  const { engine, dir } = makeEngine()
  try {
    engine.state.settings.maxAutoReviewRounds = 2
    engine.state.settings.continuousMode = false
    engine.state.room.workerSessionId = 'session-test'
    const parent = makeTask(engine, 'task-1', { status: 'done', rootTaskId: 'task-1' })
    engine.workerTurnContext = { kind: 'review', taskId: parent.id, round: 1 }
    const message = engine.dispatchFromLead({ task: 'Fix the failing line', title: 'Fix round' })
    assert.match(message, /已交给 Codex/)
    const child = engine.state.tasks[engine.state.tasks.length - 1]
    assert.equal(child.round, 2)
    assert.equal(child.rootTaskId, 'task-1')
    assert.equal(child.parentTaskId, 'task-1')
    engine.workerTurnContext = { kind: 'review', taskId: 'task-1', round: 2 }
    assert.throws(() => engine.dispatchFromLead({ task: 'One more fix' }), /自动复查已到达上限/)
    engine.workerTurnContext = { kind: 'user' }
    const fresh = engine.dispatchFromLead({ task: 'A new task' })
    assert.match(fresh, /已交给 Codex/)
    const newTask = engine.state.tasks[engine.state.tasks.length - 1]
    assert.equal(newTask.round, 0)
    assert.equal(newTask.rootTaskId, newTask.id)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('lead dispatch lineage and automatic-review cap')

{
  const { engine, dir } = makeEngine()
  try {
    const root = makeTask(engine, 'task-30', {
      status: 'done', rootTaskId: 'task-30', round: 0,
      startedAt: Date.now() - 15 * 60_000,
      body: 'ROOT-GOAL: 完成官网上传前的全部前后端与合规工作',
    })
    const child = makeTask(engine, 'task-31', {
      status: 'running', rootTaskId: 'task-30', parentTaskId: 'task-30', round: 1,
      startedAt: Date.now() - 5 * 60_000,
      body: '本轮子任务：补齐合规页面',
    })
    engine.completeCodexRun(child, fakeRun({ finalText: '子任务完成，合规页已补齐。' }))
    assert.equal(engine.reviewPrompts.length, 1)
    const prompt = engine.reviewPrompts[0]
    assert.match(prompt, /持续工作模式/)
    assert.match(prompt, /根任务 #30/)
    assert.match(prompt, /ROOT-GOAL/)
    assert.match(prompt, /最低目标 1\.5 小时/)
    assert.match(prompt, /单次上限 4 小时/)
    assert.match(prompt, /Codex 保持当前思考强度/)
    assert.match(prompt, /不要停下来等用户确认/)
    assert.match(prompt, /第 1 轮自动复查/)
    assert.match(prompt, /WG_INTERNAL kind=review task=task-31 round=1/)
    assert.ok(root.startedAt < child.startedAt)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('continuous review prompt carries the root objective, 90-minute target and Max guidance')

{
  const { engine, dir } = makeEngine()
  try {
    engine.state.settings.continuousMode = true
    engine.state.settings.maxAutoReviewRounds = 2
    const parent = makeTask(engine, 'task-20', {
      status: 'done', rootTaskId: 'task-20', startedAt: Date.now() - 10 * 60_000,
    })
    engine.workerTurnContext = { kind: 'review', taskId: parent.id, round: 2 }
    const message = engine.dispatchFromLead({ task: '继续做下一阶段并验收', title: '下一阶段' })
    assert.match(message, /已交给 Codex/)
    const child = engine.state.tasks[engine.state.tasks.length - 1]
    assert.equal(child.round, 3)
    assert.equal(child.rootTaskId, 'task-20')
    assert.equal(child.parentTaskId, 'task-20')
    assert.match(child.roundNote, /持续工作模式/)

    const expiredRoot = makeTask(engine, 'task-21', {
      status: 'done', rootTaskId: 'task-21', startedAt: Date.now() - 5 * 60 * 60_000,
    })
    engine.workerTurnContext = { kind: 'review', taskId: expiredRoot.id, round: 0 }
    assert.throws(() => engine.dispatchFromLead({ task: '超过时间预算' }), /持续任务已运行|单次连续任务上限/)

    engine.state.settings.continuousMode = false
    const normalRoot = makeTask(engine, 'task-22', { status: 'done', rootTaskId: 'task-22' })
    engine.workerTurnContext = { kind: 'review', taskId: normalRoot.id, round: 2 }
    assert.throws(() => engine.dispatchFromLead({ task: '普通自动复查上限' }), /自动复查已到达上限/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('continuous mode lets DeepSeek keep dispatching past the old 2-round cap until the 4-hour budget')

{
  const { engine, dir } = makeEngine()
  try {
    let attempts = 0
    engine.ensureWorker = async () => {
      attempts += 1
      if (attempts < 3) throw new Error('preset tools not ready')
      return { id: 'stub-worker' }
    }
    engine.scheduleWorkerRetry = () => {
      setTimeout(() => engine.startWorkerWithRetry(), 1)
    }
    engine.workerError = 'boot failure'
    engine.startWorkerWithRetry()
    await new Promise(resolve => setTimeout(resolve, 40))
    assert.equal(attempts, 3)
    assert.equal(engine.workerError, null)
    assert.equal(engine.workerRetryCount, 0)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('worker startup retry after a transient boot-race failure')

{
  const { engine, dir } = makeEngine()
  try {
    const fakeExport = (source, id, title) => async () => ({
      source, sourceId: id, title, cwd: 'C:\\work', importedAt: Date.now(),
      transcriptPath: `C:\\work\\.workgroup\\contexts\\${source}-${id}.md`,
      rawPath: `C:\\work\\.workgroup\\contexts\\${source}-${id}.raw.jsonl`,
      transcriptRel: `.workgroup/contexts/${source}-${id}.md`,
      rawRel: `.workgroup/contexts/${source}-${id}.raw.jsonl`,
      userMessages: 2, assistantMessages: 3, toolCalls: 4, toolOutputs: 4,
      transcriptBytes: 1024, rawBytes: 2048, assetCount: 0,
    })
    engine.exportContextForImport = fakeExport('codex', 'thread-1', '旧 Codex 项目')
    await engine.importContext({ source: 'codex', id: 'thread-1', handoff: true })
    assert.equal(engine.state.contexts.length, 1)
    assert.equal(engine.state.tasks.length, 0)
    assert.equal(engine.reviewPrompts.length, 1)
    assert.match(engine.reviewPrompts[0], /历史对话交接/)
    assert.match(engine.reviewPrompts[0], /codex-thread-1\.md/)
    assert.match(engine.reviewPrompts[0], /\[WG_INTERNAL kind=user\]$/)
    const first = engine.state.contexts[0]
    assert.equal(first.target, 'deepseek')
    assert.equal(first.handoff, true)
    let lastMessage = engine.state.messages[engine.state.messages.length - 1]
    assert.equal(lastMessage.author, 'system')
    assert.match(lastMessage.text, /已通知 DeepSeek 领队/)
    assert.equal(lastMessage.meta.contextId, first.id)

    engine.exportContextForImport = fakeExport('deepseek', 'session-1', '旧 DeepSeek 项目')
    await engine.importContext({ source: 'deepseek', id: 'session-1', handoff: false })
    assert.equal(engine.state.contexts.length, 2)
    assert.equal(engine.state.tasks.length, 0)
    assert.equal(engine.reviewPrompts.length, 1)
    lastMessage = engine.state.messages[engine.state.messages.length - 1]
    assert.match(lastMessage.text, /未自动唤醒/)
    assert.equal(engine.state.contexts[1].target, 'codex')
    assert.equal(engine.state.contexts[1].handoff, false)

    engine.exportContextForImport = fakeExport('deepseek', 'session-1', '旧 DeepSeek 项目')
    const state = await engine.importContext({ source: 'deepseek', id: 'session-1', handoff: true })
    assert.equal(engine.state.contexts.length, 3)
    assert.equal(engine.state.tasks.length, 1)
    const task = engine.state.tasks[0]
    assert.equal(task.source, 'handoff')
    assert.equal(task.status, 'queued')
    assert.equal(task.kind, 'handoff')
    assert.equal(task.sandboxMode, 'read-only')
    assert.equal(task.contextId, engine.state.contexts[2].id)
    assert.equal(engine.state.contexts[2].handoffTaskId, task.id)
    assert.match(task.body, /^\[历史对话交接任务\]/)
    assert.match(task.body, /deepseek-session-1\.md/)
    assert.equal(state.contexts.length, 3)
    lastMessage = engine.state.messages[engine.state.messages.length - 1]
    assert.match(lastMessage.text, /已交给 Codex 阅读并整理/)
    assert.match(lastMessage.text, /只读准备/)
    assert.equal(engine.reviewPrompts.length, 1)
    engine.completeCodexRun(task, fakeRun({ finalText: '只读摘要与下一步建议。' }))
    assert.equal(task.status, 'done')
    assert.equal(task.autoReviewRequestedAt, null)
    assert.equal(engine.reviewPrompts.length, 1)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('context import handoff to DeepSeek / Codex and import-only')

// ---------------------------------------------------------------------------
// Model catalogs and switching
function writeCodexModelFixture(codexHome) {
  fs.writeFileSync(path.join(codexHome, 'config.toml'), [
    'model = "gpt-6.3-astra"',
    'model_reasoning_effort = "high"',
    '',
    '[profiles.should-not-be-read]',
    'model = "gpt-6.2-astra"',
    'model_reasoning_effort = "low"',
    '',
  ].join('\n'))
  fs.writeFileSync(path.join(codexHome, 'models_cache.json'), JSON.stringify({
    models: [
      {
        slug: 'gpt-6.3-astra', display_name: 'GPT-6.3-Astra', visibility: 'list', priority: 2,
        default_reasoning_level: 'low',
        supported_reasoning_levels: [
          { effort: 'low', description: 'Fast' },
          { effort: 'high', description: 'Deep' },
          { effort: 'persistent', description: 'Keep working on long-running tasks' },
        ],
      },
      {
        slug: 'gpt-6.2-astra', display_name: 'GPT-6.2-Astra', visibility: 'list', priority: 3,
        default_reasoning_level: 'high',
        supported_reasoning_levels: [
          { effort: 'low', description: 'Fast' },
          { effort: 'high', description: 'Deep' },
        ],
      },
      {
        slug: 'gpt-reserve', display_name: 'GPT Reserve', visibility: 'hide', priority: 1,
        default_reasoning_level: 'high',
        supported_reasoning_levels: [{ effort: 'high', description: 'Deep' }],
      },
    ],
  }))
}

{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-workgroup-models-'))
  try {
    writeCodexModelFixture(dir)
    assert.deepEqual(
      parseCodexConfigText(fs.readFileSync(path.join(dir, 'config.toml'), 'utf8')),
      { model: 'gpt-6.3-astra', reasoningEffort: 'high' },
    )
    assert.equal(readCodexCatalog(dir).models.length, 3)
    const state = resolveCodexState({ codexHome: dir })
    assert.deepEqual(state.current, { model: 'gpt-6.3-astra', reasoningEffort: 'high' })
    assert.equal(state.explicit, false)
    assert.ok(state.models.some(model => model.id === 'gpt-6.3-astra'))
    assert.ok(!state.models.some(model => model.id === 'gpt-reserve'))
    assert.equal(state.models.find(model => model.id === 'gpt-6.3-astra').efforts.find(effort => effort.id === 'persistent').description, 'Keep working on long-running tasks')

    const explicit = resolveCodexState({ codexHome: dir, explicitModel: 'gpt-6.2-astra', explicitEffort: 'low' })
    assert.deepEqual(explicit.current, { model: 'gpt-6.2-astra', reasoningEffort: 'low' })
    assert.equal(explicit.explicit, true)
    const hiddenCurrent = resolveCodexState({ codexHome: dir, explicitModel: 'gpt-reserve', explicitEffort: 'high' })
    assert.equal(hiddenCurrent.current.model, 'gpt-reserve')
    assert.ok(hiddenCurrent.models.some(model => model.id === 'gpt-reserve'))

    const validated = validateCodexSelection({ codexHome: dir, model: 'gpt-6.3-astra', reasoningEffort: 'persistent' })
    assert.equal(validated.effortName, '持续思考')
    assert.equal(handoffSafeCodexEffort(validated.info, 'persistent'), 'high')
    assert.equal(handoffSafeCodexEffort(validated.info, 'high'), 'high')
    assert.throws(() => validateCodexSelection({ codexHome: dir, model: 'gpt-6.3-astra', reasoningEffort: 'ultra' }), /不支持思考强度/)
    assert.throws(() => validateCodexSelection({ codexHome: dir, model: 'not-a-model', reasoningEffort: 'high' }), /找不到模型/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('Codex model catalog, config defaults and persistent validation')

{
  const llm = {
    listProviders: async () => [
      { id: 'deepseek-account', name: 'DeepSeek Account' },
      { id: 'openai-codex', name: 'OpenAI Codex' },
      { id: 'local', name: 'Local' },
    ],
    listModels: async (provider) => ({
      'deepseek-account': [{ id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }],
      'openai-codex': [{ id: 'gpt-6-astra', name: 'GPT-6 Astra' }],
      local: [{ id: 'qwen3-8b', name: 'Qwen3 8B' }],
    }[provider] ?? []),
    resolveModelInfo: async (provider, model) => ({
      'deepseek-account/deepseek-flash': { name: 'DeepSeek-V4.1-Flash', reasoning: { defaultEffort: 'max', efforts: [{ id: 'low', name: 'Low' }, { id: 'max', name: 'Max' }] } },
      'openai-codex/gpt-6-astra': { name: 'GPT-6 Astra', reasoning: { defaultEffort: 'high', efforts: [{ id: 'minimal', name: 'Minimal' }, { id: 'high', name: 'High' }, { id: 'max', name: 'Max' }] } },
      'local/qwen3-8b': { name: 'Qwen3 8B' },
    }[`${provider}/${model}`]),
  }
  const options = await listDshModelOptions({ llm })
  assert.equal(options.models.length, 3)
  assert.equal(options.models[0].key, 'deepseek-account::deepseek-flash')
  assert.deepEqual(options.models[0].efforts.map(effort => effort.id), ['low', 'max'])
  assert.equal(options.models[0].defaultEffort, 'max')
  assert.equal(options.models[2].key, 'local::qwen3-8b')
  assert.deepEqual(options.models[2].efforts, [])
}
OK('DSH model catalog exposes reasoning efforts')

{
  const { engine, dir, codexHome } = makeEngine()
  try {
    writeCodexModelFixture(codexHome)
    let state = await engine.setModel({ target: 'codex', model: 'gpt-6.3-astra', reasoningEffort: 'persistent' })
    assert.equal(engine.state.settings.codexModel, 'gpt-6.3-astra')
    assert.equal(engine.state.settings.codexReasoningEffort, 'persistent')
    assert.deepEqual(state.models.codex, { model: 'gpt-6.3-astra', reasoningEffort: 'persistent', explicit: true })
    assert.match(engine.state.messages[engine.state.messages.length - 1].text, /持续思考/)
    const options = await engine.modelOptions()
    assert.equal(options.codex.current.model, 'gpt-6.3-astra')
    assert.equal(options.codex.current.reasoningEffort, 'persistent')
    assert.ok(options.codex.models.some(model => model.id === 'gpt-6.3-astra' && model.efforts.some(effort => effort.id === 'persistent')))
    await assert.rejects(
      () => engine.setModel({ target: 'codex', model: 'gpt-6.3-astra', reasoningEffort: 'ultra' }),
      /不支持思考强度/,
    )
    engine.running = {}
    assert.throws(() => engine.setCodexModel({ model: 'gpt-6.2-astra', reasoningEffort: 'high' }), /正在运行任务/)
    engine.running = null
    state = await engine.setModel({ target: 'codex', model: 'gpt-6.2-astra', reasoningEffort: 'high' })
    assert.equal(state.models.codex.model, 'gpt-6.2-astra')
    assert.equal(state.models.codex.reasoningEffort, 'high')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('Codex model switching via engine and validation')

{
  const selected = []
  const agent = {
    status: 'idle',
    model: {
      current: () => selected.at(-1) ?? null,
      select: (selection) => { selected.push({ ...selection }) },
    },
  }
  const infos = {
    'deepseek-account/deepseek-flash': { name: 'DeepSeek-V4.1-Flash', reasoning: { defaultEffort: 'max', efforts: [{ id: 'low', name: 'Low' }, { id: 'max', name: 'Max' }] } },
    'openai-codex/gpt-6-astra': { name: 'GPT-6 Astra', reasoning: { defaultEffort: 'high', efforts: [{ id: 'minimal', name: 'Minimal' }, { id: 'high', name: 'High' }, { id: 'max', name: 'Max' }] } },
    'local/qwen3-8b': { name: 'Qwen3 8B' },
  }
  const models = {
    'deepseek-account': [{ id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' }],
    'openai-codex': [{ id: 'gpt-6-astra', name: 'GPT-6 Astra' }],
    local: [{ id: 'qwen3-8b', name: 'Qwen3 8B' }],
  }
  const llm = {
    listProviders: async () => [
      { id: 'deepseek-account', name: 'DeepSeek Account' },
      { id: 'openai-codex', name: 'OpenAI Codex' },
      { id: 'local', name: 'Local' },
    ],
    listModels: async (provider) => models[provider] ?? [],
    resolveModelInfo: async (provider, model) => infos[`${provider}/${model}`],
    resolveCallConfig: async (selection) => {
      const info = infos[`${selection.provider}/${selection.model}`]
      if (info === undefined) throw new Error('model unavailable')
      const efforts = info.reasoning?.efforts ?? []
      if (selection.reasoningEffort !== undefined && !efforts.some(effort => effort.id === selection.reasoningEffort)) {
        throw new Error('effort unavailable')
      }
      return { selection }
    },
  }
  const { engine, dir } = makeEngine({ services: { llm } })
  try {
    engine.workerAgent = agent
    await engine.setModel({ target: 'lead', provider: 'openai-codex', model: 'gpt-6-astra', reasoningEffort: 'max' })
    assert.deepEqual(selected.at(-1), { provider: 'openai-codex', model: 'gpt-6-astra', reasoningEffort: 'max' })
    assert.equal(engine.state.settings.leadProvider, 'openai-codex')
    assert.equal(engine.state.settings.leadModel, 'gpt-6-astra')
    assert.equal(engine.state.settings.leadReasoningEffort, 'max')
    let state = engine.publicState()
    assert.deepEqual(state.models.lead, { provider: 'openai-codex', model: 'gpt-6-astra', reasoningEffort: 'max', explicit: true })
    assert.equal(state.members.deepseek.model, 'gpt-6-astra')
    assert.match(engine.state.messages[engine.state.messages.length - 1].text, /GPT-6 Astra/)

    await assert.rejects(
      () => engine.setModel({ target: 'lead', provider: 'openai-codex', model: 'gpt-6-astra', reasoningEffort: 'ultra' }),
      /不支持思考强度/,
    )
    agent.status = 'running'
    await assert.rejects(
      () => engine.setModel({ target: 'lead', provider: 'openai-codex', model: 'gpt-6-astra', reasoningEffort: 'max' }),
      /正在处理消息/,
    )
    agent.status = 'idle'

    const options = await engine.modelOptions()
    assert.equal(options.lead.current.model, 'gpt-6-astra')
    assert.ok(options.lead.models.some(item => item.provider === 'openai-codex' && item.id === 'gpt-6-astra' && item.efforts.some(effort => effort.id === 'max')))

    await engine.setModel({ target: 'lead', provider: 'local', model: 'qwen3-8b', reasoningEffort: '' })
    assert.deepEqual(selected.at(-1), { provider: 'local', model: 'qwen3-8b' })
    state = engine.publicState()
    assert.equal(state.models.lead.model, 'qwen3-8b')
    assert.equal(state.models.lead.reasoningEffort, '')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('Lead model switching via engine')

{
  const { engine, dir } = makeEngine()
  try {
    const secret = '这是一条误发的秘密内容-12345'
    const message = engine.addMessage({ author: 'user', kind: 'message', text: secret, meta: { via: 'window' } })
    const state = await engine.handleRpc('recallMessage', { messageId: message.id })
    const recalled = state.messages.find(item => item.id === message.id)
    assert.equal(recalled.recalled, true)
    assert.equal(recalled.text, '')
    assert.equal(recalled.meta.via, 'window')
    assert.equal(JSON.stringify(engine.state).includes(secret), false)
    const again = engine.recallMessage(message.id)
    assert.equal(again.messages.find(item => item.id === message.id).recalled, true)

    const aiMessage = engine.addMessage({ author: 'deepseek', kind: 'message', text: 'AI 回复' })
    assert.throws(() => engine.recallMessage(aiMessage.id), /只能撤回自己发送的消息/)
    assert.throws(() => engine.recallMessage('m-missing'), /找不到这条消息/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('message recall clears content and only allows own messages')

{
  const { engine, dir } = makeEngine()
  try {
    engine.sendUserMessage('@codex 修复 README 中的拼写错误')
    const first = engine.state.messages.filter(message => message.author === 'user').at(-1)
    assert.ok(first.meta.taskId)
    const firstTask = engine.findTask(first.meta.taskId)
    assert.equal(firstTask.status, 'queued')
    engine.recallMessage(first.id)
    assert.equal(firstTask.status, 'cancelled')
    assert.equal(first.recalled, true)
    assert.equal(first.text, '')

    engine.sendUserMessage('@codex 再修一个地方')
    const second = engine.state.messages.filter(message => message.author === 'user').at(-1)
    const secondTask = engine.findTask(second.meta.taskId)
    secondTask.status = 'running'
    assert.throws(() => engine.recallMessage(second.id), /无法撤回/)
    assert.equal(second.recalled, undefined)
    assert.equal(second.text, '@codex 再修一个地方')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('recalling a queued @codex message cancels its task; a running task blocks recall')

{
  const { engine, dir } = makeEngine()
  try {
    const delivered = []
    engine.ensureWorker = async () => ({
      followup: async (payload) => { delivered.push(payload) },
    })
    const enqueue = WorkgroupEngine.prototype.enqueueWorkerWake
    assert.equal(typeof enqueue, 'function')

    const cancelled = engine.addMessage({ author: 'user', kind: 'message', text: '排队中但即将撤回', meta: { via: 'test' } })
    enqueue.call(engine, 'WAKE CANCELLED', cancelled.id)
    engine.recallMessage(cancelled.id)
    await engine.workerQueue
    assert.equal(delivered.length, 0)

    const normal = engine.addMessage({ author: 'user', kind: 'message', text: '正常消息', meta: { via: 'test' } })
    enqueue.call(engine, 'WAKE NORMAL', normal.id)
    await engine.workerQueue
    assert.equal(delivered.length, 1)
    assert.equal(delivered[0].content[0].text, 'WAKE NORMAL')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('pending lead wake is skipped when its message is recalled')

{
  const { engine, dir } = makeEngine()
  try {
    const work = path.join(dir, 'work')
    fs.mkdirSync(work, { recursive: true })
    engine.state.room.workspace = work
    enableGemini(engine, (payload) => payload.attachments.length > 0 ? 'Gemini 看到了附图。' : 'Gemini 的第二意见。')

    const classified = classifyUpload('../../evil.mp4', 'application/octet-stream')
    assert.equal(classified.kind, 'video')
    assert.equal(sanitizeUploadName('../../evil.mp4'), 'evil.mp4')
    assert.throws(() => resolveUploadPath(work, '../outside.txt'), /不合法/)

    const upload = await engine.registerUpload(Readable.from([Buffer.from('fake-png-bytes')]), { name: 'screen.png', mime: 'image/png' })
    assert.equal(upload.kind, 'image')
    assert.ok(fs.existsSync(path.join(work, upload.relPath)))
    await engine.sendUserMessage('帮我看看这张图', 'window', { attachments: [upload.id] })
    await engine.waitForGeminiIdle()
    assert.equal(engine.reviewPrompts.length, 0)
    assert.equal(engine.geminiRequests.length, 1)
    assert.equal(engine.geminiRequests[0].attachments.length, 1)
    assert.match(engine.geminiRequests[0].system, /Gemini 成员/)
    assert.match(engine.geminiRequests[0].prompt, /用户随消息附带的文件/)
    assert.ok(fs.existsSync(engine.geminiRequests[0].attachments[0].path))
    const userWithImage = engine.state.messages.filter(message => message.author === 'user').at(-1)
    assert.equal(userWithImage.meta.attachments[0].id, upload.id)
    const geminiReply = engine.state.messages.filter(message => message.author === 'gemini').at(-1)
    assert.equal(geminiReply.text, 'Gemini 看到了附图。')
    assert.equal(geminiReply.meta.model, 'gemini-3.5-flash')
    assert.equal(engine.geminiMember().status, 'idle')

    await engine.sendUserMessage('@gemini 给个第二意见', 'window')
    await engine.waitForGeminiIdle()
    assert.equal(engine.geminiRequests.length, 2)
    assert.equal(engine.reviewPrompts.length, 0)

    await engine.sendUserMessage('普通文本问题', 'window')
    assert.equal(engine.reviewPrompts.length, 1)
    assert.match(engine.reviewPrompts[0], /普通文本问题/)
    assert.equal(engine.geminiRequests.length, 2)

    const notes = await engine.registerUpload(Readable.from([Buffer.from('hello attachment')]), { name: 'notes.txt', mime: 'text/plain' })
    await engine.sendUserMessage('@codex 读附件', 'window', { attachments: [notes.id] })
    assert.equal(engine.state.tasks.length, 1)
    assert.match(engine.state.tasks[0].body, /notes\.txt/)
    assert.match(engine.state.tasks[0].body, new RegExp(notes.id))
    const codexUser = engine.state.messages.filter(message => message.author === 'user').at(-1)
    engine.recallMessage(codexUser.id)
    assert.equal(codexUser.recalled, true)
    assert.equal(codexUser.meta.attachments, undefined)
    await assert.rejects(() => engine.openAttachment(notes.id), /找不到/)

    const leadImage = await engine.registerUpload(Readable.from([Buffer.from('lead-image')]), { name: 'chart.jpg', mime: 'image/jpeg' })
    await engine.sendUserMessage('@deepseek 看下这张图', 'window', { attachments: [leadImage.id] })
    assert.equal(engine.reviewPrompts.length, 2)
    assert.match(engine.reviewPrompts[1], new RegExp(leadImage.id))
    const asked = await engine.askGeminiFromLead({ question: '请描述这张图的趋势', attachmentIds: [leadImage.id] })
    assert.equal(asked.text, 'Gemini 看到了附图。')
    assert.equal(engine.geminiRequests.length, 3)
    assert.equal(engine.geminiRequests[2].attachments[0].id, leadImage.id)
    const leadAskedReply = engine.state.messages.filter(message => message.author === 'gemini' && message.meta.askedByLead === true).at(-1)
    assert.match(leadAskedReply.text, /Gemini 看到了附图/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('Gemini routing, attachments, upload staging and lead consultation')

{
  const { engine, dir } = makeEngine()
  try {
    const work = path.join(dir, 'work')
    fs.mkdirSync(work, { recursive: true })
    engine.state.room.workspace = work
    enableGemini(engine, (payload) => `Gemini read: ${payload.prompt.includes('CODEX-TRANSCRIPT') ? 'codex' : 'deepseek'}`)
    engine.exportContextForImport = async ({ source, id }) => {
      const title = `${source} 历史项目`
      const transcriptPath = path.join(work, `${source}-${id}.md`)
      fs.writeFileSync(transcriptPath, `# ${title}\n\n${source === 'codex' ? 'CODEX-TRANSCRIPT' : 'DEEPSEEK-TRANSCRIPT'}\n`, 'utf8')
      return {
        source, sourceId: id, title, cwd: work, importedAt: Date.now(),
        transcriptPath,
        rawPath: `${transcriptPath}.raw`,
        transcriptRel: `.workgroup/contexts/${source}-${id}.md`,
        rawRel: `.workgroup/contexts/${source}-${id}.raw`,
        userMessages: 1, assistantMessages: 1, toolCalls: 0, toolOutputs: 0,
        transcriptBytes: 64, rawBytes: 64, assetCount: 0,
      }
    }

    await engine.importContext({ source: 'codex', id: 'c1', handoff: true })
    await engine.waitForGeminiIdle()
    const first = engine.state.contexts.at(-1)
    assert.deepEqual(first.targets, ['deepseek', 'gemini'])
    assert.equal(first.target, 'deepseek')
    assert.equal(engine.state.tasks.length, 0)
    assert.equal(engine.reviewPrompts.length, 1)
    assert.match(engine.reviewPrompts[0], /Gemini 也在并行独立阅读/)
    assert.equal(engine.geminiRequests.length, 1)
    assert.match(engine.geminiRequests[0].prompt, /CODEX-TRANSCRIPT/)
    assert.match(engine.geminiRequests[0].prompt, /只读/)
    const firstStatus = engine.state.messages.find(message => message.kind === 'status' && message.meta?.contextId === first.id)
    assert.match(firstStatus.text, /已通知 DeepSeek 领队/)
    assert.match(firstStatus.text, /已请 Gemini 并行独立阅读/)
    assert.match(firstStatus.text, /DeepSeek 领队、Gemini/)
    const firstGemini = engine.state.messages.filter(message => message.author === 'gemini').at(-1)
    assert.equal(firstGemini.meta.contextId, first.id)
    assert.equal(firstGemini.meta.handoff, true)

    await engine.importContext({ source: 'deepseek', id: 'd1', handoff: true })
    await engine.waitForGeminiIdle()
    const second = engine.state.contexts.at(-1)
    assert.deepEqual(second.targets, ['codex', 'gemini'])
    assert.equal(second.target, 'codex')
    assert.equal(engine.state.tasks.length, 1)
    assert.equal(engine.state.tasks[0].kind, 'handoff')
    assert.equal(engine.state.tasks[0].sandboxMode, 'read-only')
    assert.equal(engine.reviewPrompts.length, 1)
    assert.equal(engine.geminiRequests.length, 2)
    assert.match(engine.geminiRequests[1].prompt, /DEEPSEEK-TRANSCRIPT/)

    await engine.importContext({ source: 'codex', id: 'c2', handoff: false })
    await engine.waitForGeminiIdle()
    const third = engine.state.contexts.at(-1)
    assert.deepEqual(third.targets, ['deepseek'])
    assert.equal(engine.geminiRequests.length, 2)
    assert.equal(engine.reviewPrompts.length, 1)
    const thirdStatus = engine.state.messages.find(message => message.kind === 'status' && message.meta?.contextId === third.id)
    assert.match(thirdStatus.text, /未自动唤醒/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('importing context activates both non-source AIs (DeepSeek/Codex + Gemini)')

{
  const { engine, dir } = makeEngine()
  try {
    let release
    const gate = new Promise(resolve => { release = resolve })
    enableGemini(engine, async () => { await gate; return '迟到的 Gemini 回复' })
    await engine.sendUserMessage('@gemini 这条会被撤回', 'window')
    const user = engine.state.messages.filter(message => message.author === 'user').at(-1)
    engine.recallMessage(user.id)
    release()
    await engine.waitForGeminiIdle()
    assert.equal(engine.state.messages.filter(message => message.author === 'gemini').length, 0)
    assert.equal(user.recalled, true)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('recalled user message suppresses a queued/in-flight Gemini direct reply')

{
  let stored = null
  const calls = []
  const credentials = {
    resolve: async (ref) => ref === 'GEMINI_API_KEY' && stored !== null ? { value: stored, source: 'stored' } : undefined,
    set: async (ref, value) => { calls.push(`set:${ref}`); stored = value },
    unset: async (ref) => { calls.push(`unset:${ref}`); stored = null },
  }
  const { engine, dir } = makeEngine({ services: { credentials } })
  try {
    assert.equal(engine.geminiConfigured, false)
    await engine.refreshGeminiAvailability()
    assert.equal(engine.geminiConfigured, false)
    const state = await engine.setGeminiKey('test-secret-key-value')
    assert.equal(engine.geminiConfigured, true)
    assert.deepEqual(calls, ['set:GEMINI_API_KEY'])
    assert.equal(JSON.stringify(state).includes('test-secret-key-value'), false)
    assert.equal(JSON.stringify(engine.state).includes('test-secret-key-value'), false)
    const options = await engine.modelOptions()
    assert.equal(options.gemini.current.model, 'gemini-3.5-flash')
    assert.ok(options.gemini.models.some(model => model.id === 'gemini-3.5-flash'))
    engine.geminiError = '上一次模型调用失败'
    await engine.setModel({ target: 'gemini', model: 'gemini-4-neon' })
    assert.equal(engine.state.settings.geminiModel, 'gemini-4-neon')
    assert.equal(engine.geminiError, null)
    assert.equal(engine.publicState().models.gemini.model, 'gemini-4-neon')
    await assert.rejects(() => engine.setModel({ target: 'gemini', model: 'no-such-model' }), /不可用/)
    await engine.clearGeminiKey()
    assert.equal(engine.geminiConfigured, false)
    assert.deepEqual(calls, ['set:GEMINI_API_KEY', 'unset:GEMINI_API_KEY'])
    assert.equal(engine.publicState().members.gemini.status, 'unconfigured')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('Gemini key is stored via DSH credentials and never exposed; model switching works')

{
  const { engine, dir } = makeEngine()
  try {
    assert.equal(engine.state.settings.codexTimeoutMs, DEFAULT_CODEX_TIMEOUT_MS)
    assert.equal(engine.state.settings.codexIdleTimeoutMs, DEFAULT_CODEX_IDLE_TIMEOUT_MS)
    assert.equal(engine.state.settings.continuousMode, true)
    assert.equal(engine.state.settings.continuousMinMs, 90 * 60_000)
    assert.equal(engine.state.settings.continuousMaxMs, 4 * 60 * 60_000)
    assert.equal(engine.publicState().settings.codexTimeoutMs, DEFAULT_CODEX_TIMEOUT_MS)
    assert.equal(engine.publicState().settings.codexIdleTimeoutMs, DEFAULT_CODEX_IDLE_TIMEOUT_MS)
    assert.equal(engine.publicState().settings.continuousMode, true)
    assert.equal(engine.publicState().settings.continuousMinMs, 90 * 60_000)
    assert.equal(engine.publicState().settings.continuousMaxMs, 4 * 60 * 60_000)
    engine.updateSettings({ codexTimeoutMs: 2 * 60 * 60_000, codexIdleTimeoutMs: 10 * 60_000 })
    assert.equal(engine.state.settings.codexTimeoutMs, 2 * 60 * 60_000)
    assert.equal(engine.state.settings.codexIdleTimeoutMs, 10 * 60_000)
    assert.match(engine.state.messages.at(-1).text, /普通任务超时上限改为 2 小时/)
    engine.updateSettings({ codexIdleTimeoutMs: 0 })
    assert.equal(engine.state.settings.codexIdleTimeoutMs, 0)
    engine.updateSettings({ continuousMode: false, continuousMinMs: 20 * 60_000, continuousMaxMs: 2 * 60 * 60_000 })
    assert.equal(engine.state.settings.continuousMode, false)
    assert.equal(engine.state.settings.continuousMinMs, 20 * 60_000)
    assert.equal(engine.state.settings.continuousMaxMs, 2 * 60 * 60_000)
    assert.throws(() => engine.updateSettings({ codexTimeoutMs: 1_000 }), /超时上限/)
    assert.throws(() => engine.updateSettings({ codexIdleTimeoutMs: 1_000 }), /无输出超时/)
    assert.throws(() => engine.updateSettings({ continuousMinMs: 3 * 60 * 60_000, continuousMaxMs: 60 * 60_000 }), /不能小于最低目标/)
    assert.throws(() => engine.updateSettings({ continuousMaxMs: 5 * 60_000 }), /单次上限/)
    assert.equal(engine.state.settings.codexTimeoutMs, 2 * 60 * 60_000)
    assert.equal(engine.state.settings.codexIdleTimeoutMs, 0)
    assert.equal(engine.state.settings.continuousMode, false)
    assert.equal(engine.state.settings.continuousMinMs, 20 * 60_000)
    assert.equal(engine.state.settings.continuousMaxMs, 2 * 60 * 60_000)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('Codex timeout settings are validated, applied to the next task, and exposed')

{
  const { engine, dir } = makeEngine()
  try {
    const task = makeTask(engine, 'task-77')
    engine.completeCodexRun(task, fakeRun({
      ok: false, exitCode: null, finalText: '',
      timedOut: true, timeoutKind: 'hard',
      errorText: 'Codex 超过 4 小时仍未结束，已达到单任务上限，已终止。',
      durationMs: 14_400_000,
    }))
    assert.equal(task.status, 'failed')
    assert.equal(task.timeoutKind, 'hard')
    assert.match(task.error, /已完成的改动会保留/)
    assert.match(task.error, /persistent/)
    const errorMessage = engine.state.messages.at(-1)
    assert.equal(errorMessage.author, 'system')
    assert.equal(errorMessage.kind, 'error')
    assert.match(errorMessage.text, /Codex 执行失败/)
    assert.match(errorMessage.text, /单任务上限/)
    assert.equal(engine.reviewPrompts.length, 1)
    const notice = engine.reviewPrompts[0]
    assert.match(notice, /任务超时终止/)
    assert.match(notice, /任务 #77/)
    assert.match(notice, /单任务上限/)
    assert.match(notice, /不要原样重跑整个大任务/)
    assert.match(notice, /workgroup_dispatch_codex/)

    engine.state.settings.autoReview = false
    const quietTask = makeTask(engine, 'task-78')
    engine.completeCodexRun(quietTask, fakeRun({
      ok: false, exitCode: null, finalText: '', timedOut: true, timeoutKind: 'idle',
      errorText: 'Codex 已超过 30 分钟没有任何输出，可能已卡住，已终止。',
      durationMs: 1_800_000,
    }))
    assert.equal(quietTask.status, 'failed')
    assert.equal(engine.reviewPrompts.length, 1)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('Codex timeout wakes the lead once with partial-work recovery guidance')

{
  const { engine, dir } = makeEngine()
  try {
    engine.startWorkerWithRetry = () => {}
    const firstId = engine.state.room.id
    engine.addMessage({ author: 'user', kind: 'message', text: '第一会话的消息' })
    const created = await engine.createSession({ name: '官网项目' })
    assert.equal(created.activeSessionId, 'conv-1')
    assert.equal(created.sessions.length, 2)
    assert.equal(created.room.name, '官网项目')
    assert.equal(created.messages.length, 0)
    const secondId = created.activeSessionId
    engine.addMessage({ author: 'user', kind: 'message', text: '第二会话的消息' })
    assert.ok(created.sessions.find(session => session.id === firstId).messageCount >= 1)
    engine.workerAgent = { id: 'busy-lead', status: 'running' }
    await assert.rejects(() => engine.switchSession(firstId), /DeepSeek 领队正在处理/)
    await assert.rejects(() => engine.createSession({ name: '不应该成功' }), /DeepSeek 领队正在处理/)
    engine.workerAgent = null
    engine.geminiActive = 1
    await assert.rejects(() => engine.switchSession(firstId), /Gemini 正在分析/)
    engine.geminiActive = 0
    let switched = await engine.switchSession(firstId)
    assert.equal(switched.activeSessionId, firstId)
    assert.ok(switched.messages.some(message => message.text === '第一会话的消息'))
    assert.ok(!switched.messages.some(message => message.text === '第二会话的消息'))
    const renamed = engine.renameSession('官网改版', secondId)
    assert.equal(renamed.sessions.find(session => session.id === secondId).name, '官网改版')
    await engine.switchSession(secondId)
    const afterDelete = await engine.deleteSession(firstId)
    assert.equal(afterDelete.sessions.some(session => session.id === firstId), false)
    assert.equal(afterDelete.activeSessionId, secondId)
    assert.equal(afterDelete.sessions.length, 1)
    const summary = afterDelete.sessions.find(session => session.active)
    assert.equal(summary.id, secondId)
    assert.equal(summary.name, '官网改版')
    assert.equal(summary.status, 'idle')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('workgroup sessions: create, isolate messages, switch, rename and delete')

{
  const { engine, dir } = makeEngine()
  try {
    engine.startWorkerWithRetry = () => {}
    const firstId = engine.state.room.id
    const task = engine.createCodexTask({ body: 'Do background work', title: 'Background work', source: 'user', round: 0, rootTaskId: null })
    task.status = 'running'
    task.startedAt = Date.now()
    const record = { taskId: task.id, sessionId: firstId }
    engine.running = record
    await engine.createSession({ name: '另一个会话' })
    const secondId = engine.state.room.id
    assert.notEqual(secondId, firstId)
    engine.running = null
    engine.completeCodexRun(task, fakeRun({ finalText: '后台任务完成' }))
    assert.equal(task.status, 'done')
    assert.equal(task.autoReviewPending, true)
    assert.equal(engine.state.messages.some(message => message.author === 'codex'), false)
    const first = engine.state.sessions.find(session => session.id === firstId)
    assert.ok(first.messages.some(message => message.author === 'codex' && /后台任务完成/.test(message.text)))
    assert.equal(engine.reviewPrompts.length, 0)
    const switched = await engine.switchSession(firstId)
    assert.equal(switched.activeSessionId, firstId)
    assert.equal(task.autoReviewPending, false)
    assert.equal(engine.reviewPrompts.length, 1)
    assert.match(engine.reviewPrompts[0], /Background work/)
    assert.equal(switched.sessions.find(session => session.id === secondId).messageCount, 0)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('Codex task in a background session posts to its own session and reviews on return')

{
  const { engine, dir } = makeEngine()
  try {
    engine.startWorkerWithRetry = () => {}
    engine.workerAgent = { id: 'worker-live', status: 'running' }
    engine.onSessionEvent({ id: 'worker-live' }, { type: 'turn/start', data: { turn: 1 } })
    engine.onAssistantStream({ agent: { id: 'worker-live' }, frame: { type: 'start', attemptId: 'a1', revision: 1, turn: 1, step: 1 } })
    engine.onAssistantStream({ agent: { id: 'worker-live' }, frame: { type: 'chunk', attemptId: 'a1', revision: 1, index: 0, time: 1, chunk: { type: 'reasoning-delta', index: 0, text: '先检查工作区与浏览器测试。' } } })
    engine.onAssistantStream({ agent: { id: 'worker-live' }, frame: { type: 'chunk', attemptId: 'a1', revision: 1, index: 1, time: 2, chunk: { type: 'text-delta', index: 1, text: '初步结论：' } } })
    let live = engine.publicState().live.deepseek
    assert.equal(live.active, true)
    assert.match(live.thinking, /先检查工作区/)
    assert.match(live.text, /初步结论/)
    assert.equal(live.status, 'speaking')
    engine.onSessionEvent({ id: 'worker-live' }, { type: 'tool/call', data: { name: 'read', arguments: '{"file_path":"a.txt"}' } })
    live = engine.publicState().live.deepseek
    assert.ok(live.tools.some(line => /读取文件/.test(line)))
    engine.onSessionEvent({ id: 'worker-live' }, {
      type: 'assistant/message', data: { turn: 1, message: { content: [{ type: 'text', text: '最终答复' }] }, stream: [] },
    })
    engine.onSessionEvent({ id: 'worker-live' }, { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } })
    const message = engine.state.messages.filter(item => item.author === 'deepseek').at(-1)
    assert.equal(message.text, '最终答复')
    assert.match(message.meta.thinking, /先检查工作区/)
    assert.equal(engine.publicState().live.deepseek.active, false)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('DeepSeek lead streams live reasoning/tools and keeps the thinking chain on its message')

{
  const { engine, dir } = makeEngine()
  try {
    engine.startWorkerWithRetry = () => {}
    const task = engine.createCodexTask({ body: 'Run long work', title: 'Long work', source: 'user', round: 0, rootTaskId: null })
    task.status = 'running'
    const record = { taskId: task.id, sessionId: task.sessionId }
    engine.running = record
    engine.onCodexUpdate(record, { kind: 'thinking', text: '先核对旧交付包与哈希。' })
    engine.onCodexUpdate(record, { kind: 'progress', text: '运行命令：npm test' })
    engine.onCodexUpdate(record, { kind: 'process', text: '$ npm test' })
    let live = engine.publicState().live.codex
    assert.equal(live.active, true)
    assert.match(live.thinking, /先核对旧交付包/)
    assert.match(live.progress, /npm test/)
    assert.ok(live.tools.some(line => /npm test/.test(line)))
    engine.running = null
    engine.completeCodexRun(task, fakeRun({ finalText: '全部测试通过。', thinking: '先核对旧交付包与哈希。\n最终验证通过。' }))
    const message = engine.state.messages.filter(item => item.author === 'codex' && item.kind === 'message').at(-1)
    assert.match(message.meta.thinking, /最终验证通过/)
    assert.equal(engine.publicState().live.codex.active, false)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('Codex live commentary/progress and thinking chain are streamed and attached to its message')

{
  const { engine, dir } = makeEngine()
  try {
    enableGemini(engine, async (payload) => {
      payload.onDelta?.({ kind: 'thought', text: '先看图中的布局与颜色。' })
      payload.onDelta?.({ kind: 'text', text: '这张图是蓝色的。' })
      return { text: '这张图是蓝色的。', model: 'gemini-3.5-flash', durationMs: 20, finishReason: 'STOP', thinking: '先看图中的布局与颜色。' }
    })
    await engine.sendUserMessage('@gemini 这张图什么颜色', 'window')
    await engine.waitForGeminiIdle()
    const message = engine.state.messages.filter(item => item.author === 'gemini').at(-1)
    assert.match(message.meta.thinking, /先看图中的布局与颜色/)
    assert.equal(engine.publicState().live.gemini.active, false)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
OK('Gemini streams thought/text deltas live and attaches its thought summary')

console.log('all workgroup tests passed')
