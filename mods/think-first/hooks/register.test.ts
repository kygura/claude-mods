import { expect, test } from 'claude-code/testing'
import type { PromptSubmitInput } from 'claude-code'
import { BYPASS_NOTE, RULES } from './rules'

// The facts the engine would set on a typed prompt.
const typed = (text: string, context?: string[]) =>
  ({ text, context, wait: false, origin: { kind: 'composer' } }) as unknown as PromptSubmitInput

// Each hook here stands for the engine beneath the mod.
function engine(on: any, haiku: string | null) {
  const calls = { model: 0 }
  on('store.get', () => ({ value: undefined }))
  on('model.complete', () => {
    calls.model++
    return haiku === null
      ? { value: { isAnswered: false, reason: 'aborted', usage: {} } }
      : { value: { isAnswered: true, text: haiku, usage: {} } }
  })
  on('prompt.submit', (_: unknown, e: PromptSubmitInput) => ({ text: e.text, context: e.context }))
  return calls
}

test('a clear decision prompt gets the rules, no model call', async ($, on) => {
  const calls = engine(on, 'NO')
  const r = await $.prompt.submit(typed('Should we refactor the auth module or rewrite it from scratch?'))
  expect(r.context).toContain(RULES)
  expect(calls.model).toBe(0)
})

test('just do it attaches the bypass note instead', async ($, on) => {
  const calls = engine(on, 'YES')
  const r = await $.prompt.submit(typed('Should we refactor the auth module? just do it'))
  expect(r.context).toContain(BYPASS_NOTE)
  expect(r.context ?? []).not.toContain(RULES)
  expect(calls.model).toBe(0)
})

test('an ambiguous prompt follows the classifier', async ($, on) => {
  const calls = engine(on, 'YES')
  const r = await $.prompt.submit(typed('add a retry to the webhook handler'))
  expect(r.context).toContain(RULES)
  expect(calls.model).toBe(1)
})

test('a failed classifier call injects nothing', async ($, on) => {
  engine(on, null)
  const r = await $.prompt.submit(typed('add a retry to the webhook handler'))
  expect(r.context ?? []).not.toContain(RULES)
  expect(r.text).toBe('add a retry to the webhook handler')
})
