import { expect, test } from 'claude-code/testing'
import { keep, skip, unescape } from './sharpen'

test('skips short, escaped and shell prompts', () => {
  expect(skip('yes')).toBe(true)
  expect(skip('run the tests')).toBe(false)
  expect(skip('\\fix the login bug in auth')).toBe(true)
  expect(skip('!ls -la some/dir')).toBe(true)
  expect(skip('fix the login bug in the auth module')).toBe(false)
})

test('backslash bypass is stripped', () => {
  expect(unescape('\\keep this as typed')).toBe('keep this as typed')
  expect(unescape('normal prompt')).toBe('normal prompt')
})

test('clear prompts and typo-only rewrites are kept as typed', () => {
  const msg = "I dislike how the rewrite mod rewrites ALL and ANY message I sent, dilluting and softening it's meaning"
  expect(keep(msg, 'KEEP')).toBe(true)
  expect(keep(msg, '')).toBe(true)
  expect(keep(msg, "I dislike how the rewrite mod rewrites ALL and ANY message I sent, diluting and softening its meaning")).toBe(true)
  expect(keep('fix that thing in auth', 'Fix the token refresh bug in src/auth/session.ts so expired sessions renew.')).toBe(false)
})

test('replies that answer the message are discarded', () => {
  const msg = 'Install and push (publish to repo)'
  expect(keep(msg, 'I can\'t tell from this message what "install and push" refers to. Please specify the repo.')).toBe(true)
  expect(keep(msg, 'Which repository should I push to?')).toBe(true)
  expect(keep('fix that thing in auth', 'Fix the token refresh bug in src/auth/session.ts so expired sessions renew.')).toBe(false)
})
