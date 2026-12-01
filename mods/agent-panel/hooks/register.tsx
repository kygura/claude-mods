import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { AgentRow, AgentStatus, ContentSlice, ContextView, TaskItem, TaskStatus, UsageView } from '../types'

const PANE = 'agent-panel'
const MAIN = 'main'
const WARN_AT = 80
/** A finished agent keeps its row this long, then leaves the view. */
export const LINGER_MS = 10_000

const agents = atom({ plugin: 'agent-panel', key: 'agents' } as const, {} as Record<string, AgentRow>)
const tasks = atom({ plugin: 'agent-panel', key: 'tasks' } as const, [] as TaskItem[])
const context = atom({ plugin: 'agent-panel', key: 'context' } as const, null as ContextView | null)
const usage = atom({ plugin: 'agent-panel', key: 'usage' } as const, { limits: [] } as UsageView)
const isDetailed = atom({ plugin: 'agent-panel', key: 'isDetailed' } as const, true)
const now = atom({ plugin: 'agent-panel', key: 'now' } as const, 0)
const warnedAt = atom({ plugin: 'agent-panel', key: 'warnedAt' } as const, 0)

type Agents = Record<string, AgentRow>

// Hex, so the terminal and the desktop app draw the same colors.
const CONTENT_COLORS = ['#7aa2d6', '#b4a7d6', '#7fc4c0', '#d9c08f', '#a8c5a0', '#e0b99a', '#d4a5a5', '#ddd4a3']
const FREE = '#3f444e'
const MUTED = '#9ca3af'
const fillColor = (percent: number) => (percent >= 90 ? '#f87171' : percent >= WARN_AT ? '#facc15' : '#a8c5a0')
const STATUS: Record<AgentStatus, { glyph: string; color: string }> = {
  running: { glyph: '●', color: '#60a5fa' },
  idle: { glyph: '◌', color: MUTED },
  done: { glyph: '✓', color: '#4ade80' },
  failed: { glyph: '✗', color: '#f87171' },
  aborted: { glyph: '■', color: '#fb923c' },
}
const TASK_GLYPH: Record<TaskStatus, string> = { pending: '○', in_progress: '▸', completed: '✓' }
const LIMIT_LABEL: Record<string, string> = { five_hour: '5h', seven_day: '7d', spend_limit: 'spend' }
const SHORT_NAME: Record<string, string> = {
  'System prompt': 'system',
  'System tools': 'tools',
  'MCP tools': 'mcp',
  'Custom agents': 'agents',
  'Memory files': 'memory',
  'Skills': 'skills',
  'Messages': 'messages',
}
export const shortName = (name: string) => SHORT_NAME[name] ?? name.split(' ')[0]!.toLowerCase()
/** Short names, except where two would read the same: those keep their full name, lowercased. */
export const legendNames = (names: string[]) => {
  const short = names.map(shortName)
  return names.map((n, i) => (short.filter(s => s === short[i]).length > 1 ? n.toLowerCase() : short[i]!))
}

export const tokens = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : `${n}`

export const elapsed = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 3600)}h${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`
}

// 'claude-sonnet-5-5' -> 'sonnet 5.5'; unknown ids lose only the prefix and date.
export const shortModel = (id: string | undefined) => {
  if (!id) return ''
  const fam = ['haiku', 'sonnet', 'opus', 'fable'].find(f => id.includes(f))
  const v = id.match(/(\d+)-(\d+)/)
  return fam ? `${fam}${v ? ` ${v[1]}.${v[2]}` : ''}` : id.replace(/^claude-/, '').replace(/-\d{8}$/, '')
}

/**
 * Splits `used` cells among the content slices by their share, largest
 * remainder first, so the cells always sum to `used` and every slice with
 * tokens gets one cell while cells last.
 */
export const splitBar = (slices: ContentSlice[], used: number) => {
  const shown = slices.filter(s => s.tokens > 0)
  const total = shown.reduce((n, s) => n + s.tokens, 0)
  if (used <= 0 || total === 0) return []
  const exact = shown.map(s => (s.tokens / total) * used)
  const cells = exact.map(Math.floor)
  let left = used - cells.reduce((a, b) => a + b, 0)
  const order = exact.map((x, i) => ({ i, rem: x - Math.floor(x), zero: cells[i] === 0 }))
    .sort((a, b) => Number(b.zero) - Number(a.zero) || b.rem - a.rem)
  for (const { i } of order) {
    if (left <= 0) break
    cells[i]! += 1
    left -= 1
  }
  return shown.map((s, i) => ({ name: s.name, tokens: s.tokens, color: CONTENT_COLORS[slices.indexOf(s) % CONTENT_COLORS.length]!, cells: cells[i]! }))
}

const isFinished = (r: AgentRow) => r.status === 'done' || r.status === 'failed' || r.status === 'aborted'

/** Drops finished subagents older than LINGER_MS (all of them with `all`); returns the same object when nothing goes. */
export const prune = (rows: Agents, at: number, all = false): Agents => {
  const keep = Object.entries(rows).filter(([id, r]) =>
    id === MAIN || !isFinished(r) || (!all && at - (r.endedAt ?? at) < LINGER_MS))
  return keep.length === Object.keys(rows).length ? rows : Object.fromEntries(keep)
}

/** Subagents depth-first, each under its parent; an agent whose parent left hangs off the root. */
export const ordered = (all: Agents) => {
  const rows = Object.values(all).filter(r => r.id !== MAIN).sort((a, b) => a.startedAt - b.startedAt)
  const out: { row: AgentRow; depth: number }[] = []
  const walk = (parent: string | undefined, depth: number) => {
    for (const row of rows) {
      const p = row.parentId && all[row.parentId] && row.parentId !== MAIN ? row.parentId : undefined
      if (p === parent) {
        out.push({ row, depth })
        walk(row.id, depth + 1)
      }
    }
  }
  walk(undefined, 0)
  return out
}

const freshRow = (id: string, startedAt: number, patch: Partial<AgentRow> = {}): AgentRow => ({
  id,
  label: id === MAIN ? 'main' : id.slice(0, 8),
  type: id === MAIN ? 'main' : 'agent',
  status: 'running',
  steps: 0,
  toolCalls: 0,
  contextTokens: 0,
  outputTokens: 0,
  startedAt,
  ...patch,
})

const patchAgent = async ($: EngineInterface, id: string, fn: (row: AgentRow) => Partial<AgentRow>) => {
  const at = await $.clock.now()
  await update($, agents, all => {
    const row = all[id] ?? freshRow(id, at)
    return { ...all, [id]: { ...row, ...fn(row) } }
  })
}

const ENGINE_STATUS: Record<string, AgentStatus> = {
  pending: 'running', running: 'running', waiting: 'running', idle: 'idle',
  completed: 'done', failed: 'failed', killed: 'aborted',
}

// 'summary' estimates locally: no token-count API calls.
async function refreshContext($: EngineInterface) {
  const { context: c } = await $.session.usage({ breakdown: 'summary' })
  const b = c.breakdown
  const slices = (b?.categories ?? []).filter(x => x.kind === 'used').map(x => ({ name: x.name, tokens: x.tokens }))
  const live = c.tokens != null && c.percent != null
  // The live figure is the last response against the model's window; the
  // breakdown is a local estimate, used for the headline only until then.
  const view: ContextView = {
    tokens: live ? c.tokens! : (b?.totalTokens ?? 0),
    window: live ? c.window : (b?.rawMaxTokens ?? c.window),
    percent: live ? c.percent! : (b?.percentage ?? 0),
    slices,
  }
  await update($, context, () => view)
  return view
}

const clearFinished = async ($: EngineInterface) => {
  const at = await $.clock.now()
  await update($, agents, all => prune(all, at, true))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await $.command.register({ name: 'agent-panel', description: 'Open the agent panel: every agent, its context and output, and task progress' })
    const at = await $.clock.now()
    await update($, agents, all => ({ ...all, [MAIN]: all[MAIN] ?? freshRow(MAIN, at, { status: 'idle' }) }))
    await update($, now, () => at)
    await refreshContext($).catch(() => undefined)

    // Each second: move elapsed times while anything runs, and let finished agents go.
    $.clock.every(1000, async () => {
      const t = await $.clock.now()
      const all = await read($, agents)
      if (Object.values(all).some(a => a.status === 'running' || isFinished(a))) await update($, now, () => t)
      const kept = prune(all, t)
      if (kept !== all) await update($, agents, cur => prune(cur, t))
    })

    // Resync with the engine for what no hook reports (teammates going idle, kills).
    $.clock.every(4000, async () => {
      const list = await $.agent.list()
      const t = await $.clock.now()
      await update($, agents, all => {
        let changed = false
        const out = { ...all }
        for (const info of list) {
          const status = ENGINE_STATUS[info.status]
          const row = out[info.id]
          if (!row) {
            // A finished agent the panel already let go stays gone.
            if (!status || status === 'done' || status === 'failed' || status === 'aborted') continue
            out[info.id] = freshRow(info.id, t, { label: info.description || info.name || info.id.slice(0, 8), type: info.type, parentId: info.parentId, status })
            changed = true
          } else if (status && row.status !== status && row.status !== 'failed') {
            out[info.id] = { ...row, status, tool: undefined, endedAt: status === 'running' ? undefined : (row.endedAt ?? t) }
            changed = true
          }
        }
        return changed ? out : all
      })
    })
    return result
  })

  on('command.run', { command: 'agent-panel' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Agents', focus: true })
    return { text: 'Agent panel opened.' }
  })

  on('session.measure', async ($, e, next) => {
    const r = await next(e)
    if (e.changed.includes('context')) {
      const view = await refreshContext($).catch(() => null)
      if (view) {
        const last = await read($, warnedAt)
        if (view.percent >= WARN_AT && last < WARN_AT) {
          $.ui.toast(`Context at ${view.percent}%: consider /compact before the next big task`)
          await update($, warnedAt, () => view.percent)
        } else if (view.percent < WARN_AT && last >= WARN_AT) await update($, warnedAt, () => 0)
      }
    }
    if (e.changed.includes('cost') || e.changed.includes('rateLimits')) {
      await update($, usage, () => ({ costUsd: e.cost?.usd, limits: e.rateLimits.map(l => ({ kind: l.kind, percentUsed: l.percentUsed })) }))
    }
    return r
  })

  on('agent.spawn', async ($, e, next) => {
    const ran = await next(e)
    if (ran.agentId) {
      await patchAgent($, ran.agentId, row => ({
        label: e.description || row.label,
        type: e.subagentType ?? row.type,
        parentId: e.parentAgentId,
        model: ran.model ?? row.model,
        status: 'running',
        endedAt: undefined,
      }))
    }
    return ran
  })

  on('turn.start', async ($, e, next) => {
    await patchAgent($, MAIN, () => ({ status: 'running', endedAt: undefined }))
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    const id = e.agentId ?? MAIN
    await patchAgent($, id, row => ({
      model: e.model,
      effort: e.effort === undefined ? row.effort : String(e.effort),
      status: 'running',
      endedAt: undefined,
    }))
    const result = yield* next(e)
    const u = result.usage
    await patchAgent($, id, row => ({
      steps: row.steps + 1,
      model: u?.model ?? row.model,
      contextTokens: u ? u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens : row.contextTokens,
      outputTokens: row.outputTokens + (u?.output_tokens ?? 0),
    }))
    return result
  })

  on('tool.call', async ($, e, next) => {
    const id = e.agentId ?? MAIN
    await patchAgent($, id, row => ({ tool: String(e.tool), toolCalls: row.toolCalls + 1 }))
    const ran = await next(e)
    await patchAgent($, id, row => (row.tool === String(e.tool) ? { tool: undefined } : {}))
    return ran
  })

  // Task progress: TodoWrite replaces a list, TaskCreate and TaskUpdate edit one task.
  on('tool.call', { tool: 'TodoWrite' }, async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny === undefined && !ran.isError) {
      const owner = e.agentId ?? MAIN
      await update($, tasks, list => [
        ...list.filter(t => t.agentId !== owner || !t.id.startsWith('todo:')),
        ...e.todos.map((t, i) => ({ id: `todo:${owner}:${i}`, subject: t.content, status: t.status, activeForm: t.activeForm, agentId: owner })),
      ])
    }
    return ran
  })

  on('tool.call', { tool: 'TaskCreate' }, async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny === undefined && !ran.isError && ran.result) {
      const t = ran.result.task
      const item: TaskItem = { id: t.id, subject: t.subject, status: 'pending', activeForm: e.activeForm, agentId: e.agentId ?? MAIN }
      await update($, tasks, list => [...list.filter(x => x.id !== item.id), item])
    }
    return ran
  })

  on('tool.call', { tool: 'TaskUpdate' }, async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny === undefined && !ran.isError) {
      const s = e.status
      await update($, tasks, list =>
        s === 'deleted'
          ? list.filter(t => t.id !== e.taskId)
          : list.map(t => t.id !== e.taskId ? t : {
              ...t,
              subject: e.subject ?? t.subject,
              activeForm: e.activeForm ?? t.activeForm,
              status: s === 'pending' || s === 'in_progress' || s === 'completed' ? s : t.status,
            }))
    }
    return ran
  })

  on('turn.complete', async ($, e, next) => {
    const id = e.agentId ?? MAIN
    const status: AgentStatus = e.reason === 'aborted' ? 'aborted' : e.reason === 'answer' ? (id === MAIN ? 'idle' : 'done') : 'failed'
    const at = await $.clock.now()
    await patchAgent($, id, () => ({ status, tool: undefined, endedAt: at }))
    return next(e)
  })

  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') {
      const at = await $.clock.now()
      await update($, agents, () => ({ [MAIN]: freshRow(MAIN, at, { status: 'idle' }) }))
      await update($, tasks, () => [])
      await update($, warnedAt, () => 0)
    }
    return next(e)
  })

  // The band: one context bar split by content, the usage figures, and the subagents.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    // One slot shared with other mods: draw beneath theirs, never in place of it.
    const others = await next(e)
    if (e.props.hasSurvey) return others
    const ctx = await read($, context)
    const all = await read($, agents)
    if (!ctx || (ctx.tokens === 0 && Object.keys(all).length <= 1)) return others

    const { Box, Text, Button } = $.ui.resolve(e)
    const width = Math.max(30, e.props.bodyColumns ?? 80)
    const detailed = await read($, isDetailed)
    const u = await read($, usage)
    const t = await read($, now)
    const rows = ordered(all)

    const headline = ` ${ctx.percent}% ${tokens(ctx.tokens)}/${tokens(ctx.window)}`
    const barWidth = Math.max(10, Math.min(40, width - 4 - headline.length - 2))
    const usedCells = Math.min(barWidth, ctx.tokens > 0 ? Math.max(1, Math.round((ctx.percent / 100) * barWidth)) : 0)
    const parts = splitBar(ctx.slices, usedCells)
    const drawn = parts.reduce((n, p) => n + p.cells, 0)
    const names = legendNames(parts.map(p => p.name))

    const totalOut = Object.values(all).reduce((n, r) => n + r.outputTokens, 0)
    const figures = [
      totalOut > 0 && `out ${tokens(totalOut)}`,
      u.costUsd != null && `~$${u.costUsd.toFixed(2)}`,
      ...u.limits.map(l => `${LIMIT_LABEL[l.kind] ?? l.kind} ${Math.round(l.percentUsed)}%`),
    ].filter(Boolean).join(' · ')

    const running = rows.filter(r => r.row.status === 'running').length
    const finished = rows.filter(r => isFinished(r.row)).length
    // Columns, widest first to go on a narrow body.
    const showModel = width >= 64
    const showTime = width >= 52

    return (
      <Box flexDirection="column">
        {others}
        <Box flexDirection="column" borderStyle="round" borderColor="#4b5563" paddingX={1}>
          <Box flexWrap="nowrap">
            {/* Every cell is the same glyph, free ones in the free color: fonts that draw shades wider cannot push the row past its width. One Text, cut at the edge, never wrapped. */}
            <Box flexShrink={1} overflow="hidden">
              <Text wrap="truncate-end">
                <Text dimColor>ctx </Text>
                {parts.filter(p => p.cells > 0).map(p => <Text key={`seg-${p.name}`} color={p.color}>{'█'.repeat(p.cells)}</Text>)}
                {drawn < usedCells ? <Text color={CONTENT_COLORS[0]}>{'█'.repeat(usedCells - drawn)}</Text> : ''}
                <Text color={FREE}>{'█'.repeat(barWidth - usedCells)}</Text>
              </Text>
            </Box>
            <Box flexShrink={0}>
              <Text color={fillColor(ctx.percent)} bold>{` ${ctx.percent}%`}</Text>
              <Text dimColor>{` ${tokens(ctx.tokens)}/${tokens(ctx.window)}`}</Text>
            </Box>
          </Box>
          {detailed && parts.length > 0 && (
            <Text wrap="truncate-end">
              <Text dimColor>{'    '}</Text>
              {parts.map((p, i) => (
                <Text key={`leg-${p.name}`}>
                  {i > 0 ? '  ' : ''}
                  <Text color={p.color}>■</Text>
                  <Text dimColor>{` ${names[i]} ${tokens(p.tokens)}`}</Text>
                </Text>
              ))}
            </Text>
          )}
          {figures && <Text dimColor wrap="truncate-end">{`    ${figures}`}</Text>}

          {rows.length > 0 && (
            <Box justifyContent="space-between" marginTop={0}>
              <Text dimColor wrap="truncate-end">{`agents ${running} running${finished ? ` · ${finished} done` : ''}`}</Text>
              <Box columnGap={2} flexShrink={0}>
                <Button key="detail" hotkey="d" plain dimColor label={detailed ? 'less' : 'more'} onPress={() => update($, isDetailed, v => !v)} />
                {finished > 0 && <Button key="clear" hotkey="x" plain dimColor label="clear done" onPress={() => clearFinished($)} />}
              </Box>
            </Box>
          )}
          {rows.map(({ row, depth }) => {
            const s = STATUS[row.status]
            const model = [shortModel(row.model), row.effort].filter(Boolean).join(' · ')
            const stats = `${tokens(row.contextTokens).padStart(5)} ctx ${tokens(row.outputTokens).padStart(4)} out`
            return (
              <Box key={`agent-${row.id}`}>
                <Box width={2 + depth * 2} flexShrink={0}><Text color={s.color}>{`${'  '.repeat(depth)}${s.glyph}`}</Text></Box>
                <Box flexGrow={1} flexShrink={1} minWidth={8}>
                  <Text wrap="truncate-end" dimColor={isFinished(row)}>
                    {row.label}
                    {detailed && row.tool ? <Text color="#7fc4c0">{` ${row.tool}`}</Text> : ''}
                  </Text>
                </Box>
                {showModel && <Box width={18} flexShrink={0} paddingLeft={1}><Text dimColor wrap="truncate-end">{model}</Text></Box>}
                <Box width={stats.length + 1} flexShrink={0} paddingLeft={1}><Text dimColor>{stats}</Text></Box>
                {showTime && <Box width={7} flexShrink={0} justifyContent="flex-end"><Text dimColor>{elapsed((row.endedAt ?? t) - row.startedAt)}</Text></Box>}
              </Box>
            )
          })}
        </Box>
      </Box>
    )
  })

  // The pane: main loop and every agent with full figures, then task progress.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const all = await read($, agents)
    const list = await read($, tasks)
    const t = await read($, now)
    const width = Math.max(20, e.props.bodyColumns)
    const main = all[MAIN]
    const rows = [...(main ? [{ row: main, depth: 0 }] : []), ...ordered(all).map(r => ({ ...r, depth: r.depth + 1 }))]
    const finished = rows.filter(r => isFinished(r.row)).length
    const doneTasks = list.filter(x => x.status === 'completed').length
    const active = list.find(x => x.status === 'in_progress')
    const taskBar = Math.min(20, Math.max(5, width - 12))
    const full = list.length ? Math.round((doneTasks / list.length) * taskBar) : 0

    return (
      <Box flexDirection="column">
        <Box justifyContent="space-between">
          <Text bold>{`${rows.filter(r => r.row.status === 'running' && r.row.id !== MAIN).length} running · ${finished} done`}</Text>
          {finished > 0 && <Button key="clear" hotkey="x" plain label="clear done" onPress={() => clearFinished($)} />}
        </Box>
        {rows.map(({ row, depth }) => {
          const s = STATUS[row.status]
          const pad = '  '.repeat(depth)
          const model = [shortModel(row.model), row.effort].filter(Boolean).join(' · ')
          return (
            <Box key={`agent-${row.id}`} flexDirection="column">
              <Text wrap="truncate-end">
                {pad}<Text color={s.color}>{s.glyph}</Text>{' '}
                <Text bold={row.id === MAIN} dimColor={isFinished(row)}>{row.id === MAIN ? 'main' : row.label}</Text>
                <Text dimColor>{model ? `  ${model}` : ''}</Text>
              </Text>
              <Text dimColor wrap="truncate-end">
                {`${pad}  ctx ${tokens(row.contextTokens)} · out ${tokens(row.outputTokens)} · ${row.steps} steps · ${row.toolCalls} tools · ${elapsed((row.endedAt ?? t) - row.startedAt)}`}
                {row.tool ? <Text color="#7fc4c0">{` · ${row.tool}`}</Text> : ''}
              </Text>
            </Box>
          )
        })}
        {list.length > 0 && (
          <Box flexDirection="column" marginTop={1}>
            <Text>
              <Text bold>Tasks </Text>
              <Text color={doneTasks === list.length ? '#4ade80' : '#60a5fa'}>{'▰'.repeat(full)}</Text>
              <Text color={FREE}>{'▱'.repeat(taskBar - full)}</Text>
              <Text dimColor>{` ${doneTasks}/${list.length}`}</Text>
            </Text>
            {active && <Text color="#60a5fa" wrap="truncate-end">{`▸ ${active.activeForm ?? active.subject}`}</Text>}
            {list.map(x => (
              <Text key={`task-${x.id}`} dimColor={x.status === 'completed'} wrap="truncate-end">
                {`${TASK_GLYPH[x.status]} ${x.subject}`}
              </Text>
            ))}
          </Box>
        )}
      </Box>
    )
  })
}
