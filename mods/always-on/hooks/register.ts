import type { Register } from 'claude-code'
import { SESSION_RULES, WORKER_RULES } from './rules'

const SECTION = 'always-on:rules'

export const register: Register = on => {
  // The system prompt is sent with every request, so the rules survive compaction and /clear.
  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    return { sections: [...r.sections.filter(s => s.id !== SECTION), { id: SECTION, text: SESSION_RULES, scope: 'session' as const }] }
  })

  // A subagent has its own system prompt, so its rules go in its brief. A resumed
  // agent has them already, and a fork carries the whole session's.
  on('agent.spawn', async ($, e, next) => {
    if (e.resume || e.fork) return next(e)
    return next({ ...e, prompt: `${e.prompt}\n\n${WORKER_RULES}` })
  })
}
