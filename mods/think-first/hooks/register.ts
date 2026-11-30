import type { Register } from 'claude-code'
import { isBypass } from './decide'
import { BYPASS_NOTE, RULES } from './rules'

const KEY = 'enabled'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'think-first-toggle', description: 'Toggle attaching think-first rules to your prompts' })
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

    // No classification here: the model that answers reads the rules and judges the message itself.
    return next({ ...e, context: [...context, RULES] })
  })
}
