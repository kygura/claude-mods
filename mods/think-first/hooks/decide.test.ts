import { expect, test } from 'claude-code/testing'
import { isBypass } from './decide'

test('bypass phrase is found in the text or in context', () => {
  expect(isBypass(['Just do it, add the endpoint'])).toBe(true)
  expect(isBypass(['add the endpoint', "Their original wording:\njust do it and add it"])).toBe(true)
  expect(isBypass(['do it now'])).toBe(false)
  expect(isBypass(['adjust do items'])).toBe(false)
})
