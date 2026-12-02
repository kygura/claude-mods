import type { Register } from 'claude-code'
import { SYSTEM, keep, note, skip, unescape, wrap } from './sharpen'

const KEY = 'enabled'
const MODEL = 'haiku'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'sharpen', description: 'Toggle auto-rewriting prompts for explicitness' })
    return next(e)
  })

  on('command.run', { command: 'sharpen' }, async $ => {
    const enabled = (await $.store.get(KEY)) === false
    await $.store.set(KEY, enabled)
    return { text: `prompt-sharpen ${enabled ? 'on' : 'off'}` }
  })

  on('prompt.submit', async ($, e, next) => {
    if (e.command || e.isMeta || e.origin.kind !== 'composer') return next(e)
    if (skip(e.text) || (await $.store.get(KEY)) === false) return next({ ...e, text: unescape(e.text) })

    const r = await $.model.complete({ model: MODEL, system: SYSTEM, prompt: wrap(e.text), effort: 'low', timeoutMs: 10000 })
    const text = r.isAnswered ? r.text.trim() : ''
    if (keep(e.text, text)) return next(e)

    return next({ ...e, context: [...(e.context ?? []), note(text)] })
  })
}
