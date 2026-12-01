import { expect, test } from 'claude-code/testing'

import { LINGER_MS, legendNames, ordered, prune, shortModel, splitBar } from '../hooks/register'

const row = (id: string, patch: object = {}) => ({
  id, label: id, type: 'general-purpose', status: 'running', steps: 0, toolCalls: 0,
  contextTokens: 0, outputTokens: 0, startedAt: 0, ...patch,
}) as any

test('the used cells split by content share and always sum to the used width', () => {
  const parts = splitBar([{ name: 'System prompt', tokens: 8000 }, { name: 'Messages', tokens: 120000 }, { name: 'Skills', tokens: 10 }], 17)
  expect(parts.reduce((n, p) => n + p.cells, 0)).toBe(17)
  expect(parts.every(p => p.cells >= 1)).toBe(true)
  expect(parts.find(p => p.name === 'Messages')!.cells).toBeGreaterThan(10)
  expect(splitBar([], 5)).toEqual([])
})

test('finished agents linger, then go; clear drops them at once; running and main stay', () => {
  const rows = {
    main: row('main', { status: 'idle' }),
    a: row('a', { status: 'done', endedAt: 1000 }),
    b: row('b'),
    c: row('c', { status: 'failed', endedAt: 1000 }),
  }
  expect(prune(rows, 1000 + LINGER_MS - 1)).toBe(rows)
  expect(Object.keys(prune(rows, 1000 + LINGER_MS))).toEqual(['main', 'b'])
  expect(Object.keys(prune(rows, 1001, true))).toEqual(['main', 'b'])
})

test('two categories that shorten alike keep their full names', () => {
  expect(legendNames(['MCP tools', 'MCP instructions', 'Messages'])).toEqual(['mcp tools', 'mcp instructions', 'messages'])
})

test('nested agents follow their parent; main is left out of the agent list', () => {
  const list = ordered({
    main: row('main'),
    a: row('a', { startedAt: 1 }),
    b: row('b', { startedAt: 2, parentId: 'a' }),
    c: row('c', { startedAt: 3, parentId: 'gone' }),
  })
  expect(list.map(r => `${r.row.id}${r.depth}`)).toEqual(['a0', 'b1', 'c0'])
  expect(shortModel('claude-sonnet-5-5')).toBe('sonnet 5.5')
})

const SEED: Record<string, unknown> = {
  context: { tokens: 167000, window: 1000000, percent: 17, slices: [{ name: 'System prompt', tokens: 9000 }, { name: 'Messages', tokens: 150000 }] },
  usage: { costUsd: 1.25, limits: [{ kind: 'five_hour', percentUsed: 34 }] },
  agents: {
    main: row('main', { status: 'idle', outputTokens: 40000 }),
    a1: row('a1', { label: 'Tokens and Night theme pass across the app', model: 'claude-sonnet-5-5', effort: 'medium', contextTokens: 102000, outputTokens: 5000, startedAt: 1 }),
    a2: row('a2', { label: 'Geo data rebuild', status: 'done', endedAt: 5000, contextTokens: 106000, outputTokens: 7000, startedAt: 2 }),
  },
  now: 6000,
}
const seed = (on: any) =>
  on('state.get', ($: unknown, e: { plugin: string; key: string }, next: (e: unknown) => unknown) =>
    e.plugin === 'agent-panel' && e.key in SEED ? { value: { value: SEED[e.key], version: 1 } } : next(e))

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: the band draws one content-split bar, the usage figures and each agent`, async ($, on) => {
    seed(on)
    const ui = await $.ui.mount({ plugin: 'agent-panel', component: 'AbovePrompt', surface, props: { hasSurvey: false, bodyColumns: 80 } } as never)
    expect(await ui.find({ type: 'Text', text: ' 17%' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: ' 167k/1.0M' })).toBeTruthy()
    // Two content colors, then the free part: one bar, not a ctx line plus a mix line.
    expect(await ui.find({ type: 'Text', text: /^█+$/, props: { color: '#b4a7d6' } } as never)).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^█+$/, props: { color: '#3f444e' } } as never)).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /░/ })).toBeFalsy()
    expect(await ui.find({ type: 'Text', text: ' messages 150k' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /out 52k · ~\$1\.25 · 5h 34%/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /mix/ })).toBeFalsy()
    expect(await ui.find({ type: 'Text', text: 'agents 1 running · 1 done' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /Tokens and Night theme/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: 'sonnet 5.5 · medium' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: ' 102k ctx   5k out' })).toBeTruthy()
    expect(await ui.find({ type: 'Button', key: 'clear' } as never)).toBeTruthy()
    await ui.unmount()
  })
}

test('the pane lists main and the agents with a clear button', async ($, on) => {
  seed(on)
  const ui = await $.ui.mount({
    plugin: 'agent-panel', component: 'Pane', requestId: 'agent-panel', surface: 'terminal',
    props: { title: 'Agents', isFocused: false, bodyColumns: 50, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
  } as never)
  expect(await ui.find({ type: 'Text', text: '1 running · 1 done' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'Geo data rebuild' })).toBeTruthy()
  expect(await ui.find({ type: 'Button', key: 'clear' } as never)).toBeTruthy()
  await ui.unmount()
})
