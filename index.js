/**
 * Codex Workgroup Host plugin.
 *
 * It owns a durable two-agent room, exposes authenticated browser RPC for the
 * workgroup page, and adds small bridge tools to ordinary DSH Sessions.
 */

import { WorkgroupEngine, WorkgroupError } from './host/engine.js'
import { createRoomControlTool, createRoomInspectTool, createRoomSendTool } from './host/tools.js'

export const name = 'codex-workgroup'
export const inject = ['agents', 'tools', 'systemPrompt', 'connection', 'agentDefaultModel']

/**
 * Whether one live Agent should receive the bridge tools. Root Sessions have
 * `delegationDepth: 0` after some Desktop restarts, so only a positive depth
 * (or the explicit subagent origin) excludes a child Session.
 */
export function bridgeToolEligibility({ agentId, workerId, header = {}, preset = null }) {
  if (workerId !== undefined && workerId !== null && agentId === workerId) return false
  if (header.origin === 'subagent') return false
  if (typeof header.delegationDepth === 'number' && header.delegationDepth > 0) return false
  if (preset !== null && /^qq/i.test(preset)) return false
  return true
}

function rpcFailure(error) {
  return {
    ok: false,
    error: {
      code: error instanceof WorkgroupError ? error.code : (typeof error?.code === 'string' ? error.code : 'workgroup/failed'),
      message: error instanceof Error ? error.message : String(error),
      details: {},
    },
  }
}

export function apply(ctx, config = {}) {
  const engine = new WorkgroupEngine(ctx, config)
  const attached = new Map()
  const sendTool = createRoomSendTool(engine)
  const inspectTool = createRoomInspectTool(engine)
  const controlTool = createRoomControlTool(engine)

  function presetOf(agent) {
    const presets = ctx.get('agentPresets')
    if (presets === undefined) return null
    try {
      return presets.composedPreset(agent.ctx) ?? presets.presetForSession(agent.session) ?? null
    } catch {
      return null
    }
  }

  function canAttach(agent) {
    if (agent === null || agent === undefined) return false
    const workerId = engine.workerAgent?.id ?? engine.state.room.workerSessionId
    return bridgeToolEligibility({
      agentId: agent.id,
      workerId,
      header: agent.session?.header ?? {},
      preset: presetOf(agent),
    })
  }

  const skippedAgents = new Set()

  function describeAgent(agent) {
    const header = agent.session?.header ?? {}
    return `${agent.id} preset=${String(presetOf(agent))} origin=${String(header.origin)} depth=${String(header.delegationDepth)}`
  }

  function attach(agent) {
    if (attached.has(agent.id)) return
    if (!canAttach(agent)) {
      if (!skippedAgents.has(agent.id)) {
        skippedAgents.add(agent.id)
        engine.diag(`bridge tools not attached to ${describeAgent(agent)} (workgroup worker or excluded preset)`)
      }
      return
    }
    const disposers = []
    try {
      disposers.push(agent.ctx.tools.register(sendTool))
      disposers.push(agent.ctx.tools.register(inspectTool))
      disposers.push(agent.ctx.tools.register(controlTool))
    } catch (error) {
      for (const dispose of disposers) {
        try { dispose() } catch { /* ignore */ }
      }
      engine.diag(`could not attach room tools to ${agent.id}: ${String(error)}`)
      return
    }
    attached.set(agent.id, () => {
      for (const dispose of disposers) {
        try { dispose() } catch { /* the Agent context may already be disposed */ }
      }
    })
    skippedAgents.delete(agent.id)
    engine.diag(`room tools attached to agent ${agent.id} preset=${String(presetOf(agent))}`)
  }

  const removeAgentTools = () => {
    for (const dispose of attached.values()) {
      try { dispose() } catch { /* ignore */ }
    }
    attached.clear()
  }

  // Browser RPC for the workgroup page. Exact fetch routes are authenticated by
  // Connection and admitted only for the local owner Peer.
  const jsonResponse = (body) => new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
  const routes = []
  const routeMethods = [
    'state', 'send', 'recallMessage', 'setWorkspace', 'setSettings', 'cancelTask', 'retryTask',
    'contextSources', 'importContext',
    'modelOptions', 'setModel',
  ]
  for (const method of routeMethods) {
    try {
      routes.push(ctx.connection.fetch.register({
        path: `/api/workgroup/${method}`,
        methods: ['POST'],
        requestBody: 'buffered',
        fetch: async (request) => {
          try {
            let payload
            try { payload = await request.json() } catch {
              return jsonResponse({ ok: false, error: { code: 'workgroup/bad-request', message: 'RPC 请求体不是合法 JSON。', details: {} } })
            }
            const args = payload !== null && typeof payload === 'object' && payload.args !== null
              && typeof payload.args === 'object' && !Array.isArray(payload.args)
              ? payload.args
              : {}
            const value = await engine.handleRpc(method, args)
            return jsonResponse({ ok: true, value })
          } catch (error) {
            return jsonResponse(rpcFailure(error))
          }
        },
      }))
    } catch (error) {
      engine.diag(`RPC route ${method} registration failed: ${String(error)}`)
    }
  }
  engine.diag(`workgroup RPC routes registered: ${routes.length}/${routeMethods.length}`)

  const offCreated = ctx.on('agent/created', ({ agent }) => {
    attach(agent)
  })
  const offDisposed = ctx.on('agent/disposed', ({ agent }) => {
    // Registrations made through agent.ctx are unwound with that Agent; only
    // drop the bookkeeping reference here.
    attached.delete(agent.id)
    skippedAgents.delete(agent.id)
  })

  // Session/Agent restoration during a Desktop restart can finish after this
  // plugin activates and without an agent/created event reaching a late
  // plugin. Reconcile periodically so every live root Session still gets the
  // bridge tools.
  const scanLiveAgents = () => {
    for (const agent of ctx.agents.list()) attach(agent)
  }
  const initialAgents = ctx.agents.list()
  engine.diag(`initial agent scan: live=${initialAgents.length}${initialAgents.length === 0 ? '' : ` [${initialAgents.map(describeAgent).join(' | ')}]`}`)
  for (const agent of initialAgents) attach(agent)
  const agentScanTimer = setInterval(scanLiveAgents, 5000)

  ctx.effect(() => {
    engine.start()
    return async () => {
      removeAgentTools()
      clearInterval(agentScanTimer)
      try { offCreated() } catch { /* ignore */ }
      try { offDisposed() } catch { /* ignore */ }
      for (const dispose of routes) {
        try { await dispose() } catch { /* ignore */ }
      }
      await engine.dispose()
    }
  }, 'codex-workgroup.lifecycle')
}
