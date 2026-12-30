import { expect, test } from 'claude-code/testing'
import type { AgentSpawnInput } from 'claude-code'

// The test kit passes the call's arguments as given, so the facts the engine
// would fill (the planner's model, fork) are stated here.
const spawn = (args: Record<string, unknown>) => args as unknown as AgentSpawnInput

test('an Agent call with no model runs on the worker model', async ($, on) => {
  let ran: string | undefined
  on('agent.spawn', (_, e) => {
    ran = e.model
    return { model: e.model ?? 'inherit', agentId: 'a1' }
  })
  const r = await $.agent.spawn(spawn({ prompt: 'Read the repo.', description: 'scan', parentModel: 'claude-fable-5-2', fork: false }))
  expect(r.deny).toBeUndefined()
  expect(ran).toBe('sonnet')
})

test('a cheaper model passes untouched', async ($, on) => {
  let ran: string | undefined
  on('agent.spawn', (_, e) => {
    ran = e.model
    return { model: e.model ?? 'inherit', agentId: 'a1' }
  })
  await $.agent.spawn(spawn({ prompt: 'x', description: 'grep', model: 'haiku', parentModel: 'claude-opus-5-5', fork: false }))
  expect(ran).toBe('haiku')
})

test('deny mode refuses a clone', { options: { mode: 'deny' } }, async ($, on) => {
  on('agent.spawn', (_, e) => ({ model: e.model ?? 'inherit', agentId: 'a1' }))
  const r = await $.agent.spawn(spawn({ prompt: 'x', description: 'clone', model: 'fable', parentModel: 'claude-fable-5-2', fork: false }))
  expect(r.deny).toContain('no-self-clone')
})

test('a fork is refused', async ($, on) => {
  on('agent.spawn', (_, e) => ({ model: e.model ?? 'inherit', agentId: 'a1' }))
  const r = await $.agent.spawn(spawn({ prompt: 'x', description: 'f', subagentType: 'fork', parentModel: 'claude-fable-5-2', fork: true }))
  expect(r.deny).toContain('fork')
})

const opus = (prompt: string) => spawn({ prompt, description: 'prove it', model: 'opus', parentModel: 'claude-opus-5-5', fork: false })
const REASON = 'Prove the lemma.\nOpus reason: Sonnet failed this proof twice.'

// Answers the dialog with `answer` (undefined: dismissed) and records what was asked and run.
function engine(on: any, answer?: string) {
  const got: { asked: string[]; ran?: string } = { asked: [] }
  // `$.ui.ask` reaches the engine as this tool call.
  on('tool.call', { tool: 'AskUserQuestion' }, (_: unknown, e: any) => {
    const { question } = e.questions[0]
    got.asked.push(question)
    if (answer === undefined) throw new Error('dismissed')
    return { result: { questions: e.questions, answers: { [question]: answer } } }
  })
  on('agent.spawn', (_: unknown, e: AgentSpawnInput) => {
    got.ran = e.model
    return { model: e.model ?? 'inherit', agentId: 'a1' }
  })
  return got
}

test('an accepted reason runs the worker on Opus', async ($, on) => {
  const got = engine(on, 'Accept')
  await $.agent.spawn(opus(REASON))
  expect(got.asked.length).toBe(1)
  expect(got.asked[0]).toContain('Sonnet failed this proof twice.')
  expect(got.ran).toBe('opus')
})

test('a rejected reason runs the worker on Sonnet', async ($, on) => {
  const got = engine(on, 'Reject, use a cheaper model')
  await $.agent.spawn(opus(REASON))
  expect(got.ran).toBe('sonnet')
})

test('a dismissed question counts as a no', async ($, on) => {
  const got = engine(on)
  await $.agent.spawn(opus(REASON))
  expect(got.asked.length).toBe(1)
  expect(got.ran).toBe('sonnet')
})

test('a typed answer goes back to the planner and starts nothing', async ($, on) => {
  const got = engine(on, 'split it first')
  const r = await $.agent.spawn(opus(REASON))
  expect(r.deny).toContain('split it first')
  expect(got.ran).toBeUndefined()
})

test('no reason means no question and no Opus', async ($, on) => {
  const got = engine(on, 'Accept')
  await $.agent.spawn(opus('Prove the lemma.'))
  expect(got.asked.length).toBe(0)
  expect(got.ran).toBe('sonnet')
})
