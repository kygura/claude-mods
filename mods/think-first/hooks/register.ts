import type { Register } from 'claude-code'
import { isBypass, isYes, judge } from './decide'
import { BYPASS_NOTE, CLASSIFIER, RULES } from './rules'

const KEY = 'enabled'
const MODEL = 'haiku'
const TIMEOUT_MS = 4000

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'think-first-toggle', description: 'Toggle injecting think-first rules into decision prompts' })
    return next(e)
  })

  on('command.run', { command: 'think-first-toggle' }, async $ => {
    const enabled = (await $.store.get(KEY)) === false
    await $.store.set(KEY, enabled)
    return { text: `think-first ${enabled ? 'on' : 'off'}` }
  })

  on('prompt.submit', async ($, e, next) => {
    if (e.command || e.isMeta) return next(e)
    if (e.origin.kind !== 'composer' && e.origin.kind !== 'bridge') return next(e)
    if ((await $.store.get(KEY)) === false) return next(e)

    const context = e.context ?? []
    // Another mod may have rewritten the text; its context can still hold the original wording.
    if (isBypass([e.text, ...context])) return next({ ...e, context: [...context, BYPASS_NOTE] })

    let verdict = judge(e.text)
    if (verdict === 'ask') {
      const r = await $.model.complete({ model: MODEL, system: CLASSIFIER, prompt: e.text, effort: 'low', maxTokens: 5, timeoutMs: TIMEOUT_MS })
      verdict = r.isAnswered && isYes(r.text) ? 'inject' : 'skip'
    }
    if (verdict !== 'inject') return next(e)
    return next({ ...e, context: [...context, RULES] })
  })
}
