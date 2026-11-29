import { expect, test } from 'claude-code/testing'
import { isBypass, isYes, judge } from './decide'

test('bypass phrase is found in the text or in context', () => {
  expect(isBypass(['Just do it, add the endpoint'])).toBe(true)
  expect(isBypass(['add the endpoint', "Their original wording:\njust do it and add it"])).toBe(true)
  expect(isBypass(['do it now'])).toBe(false)
  expect(isBypass(['adjust do items'])).toBe(false)
})

test('clear decision prompts inject without a model call', () => {
  expect(judge('Should we refactor the auth module or rewrite it from scratch?')).toBe('inject')
  expect(judge('What is the best way to design the data model for orders vs invoices?')).toBe('inject')
  expect(judge('Why does the cache test fail intermittently on CI?')).toBe('inject')
  expect(judge('Give me a trade plan for BTC going long into the macro print')).toBe('inject')
})

test('mechanical and short prompts skip without a model call', () => {
  expect(judge('yes')).toBe('skip')
  expect(judge('run the tests')).toBe('skip')
  expect(judge('rename getUser to fetchUser everywhere in src')).toBe('skip')
  expect(judge('fix the typo in the README heading please')).toBe('skip')
  expect(judge('sounds good, go ahead with that one')).toBe('skip')
})

test('ambiguous prompts go to the classifier', () => {
  expect(judge('add a retry to the webhook handler')).toBe('ask')
  expect(judge('how should the cache be structured here')).toBe('ask')
  expect(judge('rename the module and restructure its folders too')).toBe('ask')
})

test('only a clear YES counts', () => {
  expect(isYes('YES')).toBe(true)
  expect(isYes(' yes.')).toBe(true)
  expect(isYes('NO')).toBe(false)
  expect(isYes('Yesterday')).toBe(false)
  expect(isYes('')).toBe(false)
})
