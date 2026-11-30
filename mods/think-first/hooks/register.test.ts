import { expect, test } from 'claude-code/testing'
import type { PromptSubmitInput } from 'claude-code'
import { BYPASS_NOTE, RULES } from './rules'

// The facts the engine would set on a typed prompt.
const typed = (text: string, context?: string[], kind = 'composer') =>
  ({ text, context, wait: false, origin: { kind } }) as unknown as PromptSubmitInput

// Each hook here stands for the engine beneath the mod.
function engine(on: any, enabled?: boolean) {
  const calls = { model: 0 }
  on('store.get', () => ({ value: enabled }))
  on('model.complete', () => {
    calls.model++
    return { value: { isAnswered: true, text: 'YES', usage: {} } }
  })
  on('prompt.submit', (_: unknown, e: PromptSubmitInput) => ({ text: e.text, context: e.context }))
  return calls
}

test('every typed prompt gets the rules, with no model call', async ($, on) => {
  const calls = engine(on)
  for (const text of ['yes', 'rename getUser to fetchUser', 'Is free will compatible with determinism?']) {
    const r = await $.prompt.submit(typed(text))
    expect(r.context).toContain(RULES)
    expect(r.text).toBe(text)
  }
  expect(calls.model).toBe(0)
})

test('just do it attaches the bypass note instead', async ($, on) => {
  engine(on)
  const r = await $.prompt.submit(typed('Should we refactor the auth module? just do it'))
  expect(r.context).toContain(BYPASS_NOTE)
  expect(r.context ?? []).not.toContain(RULES)
})

test('existing context is kept', async ($, on) => {
  engine(on)
  const r = await $.prompt.submit(typed('add a retry to the webhook handler', ['from another mod']))
  expect(r.context).toEqual(['from another mod', RULES])
})

test('toggled off attaches nothing', async ($, on) => {
  engine(on, false)
  const r = await $.prompt.submit(typed('Should we refactor the auth module?'))
  expect(r.context ?? []).not.toContain(RULES)
})

test('prompts that did not come from the user are left alone', async ($, on) => {
  engine(on)
  const r = await $.prompt.submit(typed('task finished', undefined, 'notification'))
  expect(r.context ?? []).not.toContain(RULES)
})
