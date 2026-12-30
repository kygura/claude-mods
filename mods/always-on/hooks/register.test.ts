import { expect, test } from 'claude-code/testing'
import type { AgentSpawnInput } from 'claude-code'
import { SESSION_RULES, WORKER_RULES } from './rules'

const spawn = (over: Partial<AgentSpawnInput> = {}) =>
  ({ prompt: 'Read a.ts.', description: 'read', subagentType: 'general-purpose', parentModel: 'claude-opus-5-5', background: true, fork: false, ...over }) as unknown as AgentSpawnInput

function engine(on: any) {
  const got: { prompt?: string } = {}
  on('prompt.compose', () => ({ sections: [{ id: 'intro', text: 'base', scope: 'shared' }] }))
  on('agent.spawn', (_: unknown, e: AgentSpawnInput) => {
    got.prompt = e.prompt
    return { model: 'claude-opus-5-5', agentId: 'a1' }
  })
  return got
}

test('the system prompt keeps its sections and ends with the rules', async ($, on) => {
  engine(on)
  const { sections } = await $.prompt.compose({ model: 'claude-opus-5-5', promptModel: 'claude-opus-5-5', surfaces: [], tools: [], outputStyle: null, traits: [] })
  expect(sections.map(s => s.text)).toEqual(['base', SESSION_RULES])
})

test('a subagent gets its task, then the worker rules', async ($, on) => {
  const got = engine(on)
  await $.agent.spawn(spawn())
  expect(got.prompt).toBe(`Read a.ts.\n\n${WORKER_RULES}`)
})
