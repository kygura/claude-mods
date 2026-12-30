// Model tiers and the spawn decision. Pure: no `$`, so tests import it directly.

export const TIERS = ['haiku', 'sonnet', 'opus', 'fable'] as const
export type Family = (typeof TIERS)[number]

// 'claude-opus-5-5' -> 3, 'sonnet' -> 2, 'gpt-x' -> undefined.
export const tierOf = (model: string | undefined): number | undefined => {
  if (!model) return undefined
  const m = model.toLowerCase()
  const i = TIERS.findIndex(f => m.includes(f))
  return i < 0 ? undefined : i + 1
}

export const familyOf = (tier: number): Family => TIERS[Math.max(0, Math.min(TIERS.length, tier) - 1)] ?? 'haiku'

// The model a worker runs on: the configured one when it sits below the
// planner, else one tier below the planner.
export const workerFor = (parentTier: number, preferred: string) => {
  const t = tierOf(preferred)
  return t !== undefined && t < parentTier ? preferred : familyOf(parentTier - 1)
}

export type Verdict =
  | { kind: 'allow' }
  | { kind: 'deny'; reason: string }
  | { kind: 'rewrite'; model: string; why: string }
  | { kind: 'ask'; reason: string; worker: string }

export type SpawnFacts = {
  parentModel: string
  model?: string
  fork: boolean
  resume: boolean
  subagentType: string
  prompt?: string
}

export const RULE = `# Planner rule (no-self-clone)

You are the planner. You do not delegate to copies of yourself. Every subagent, teammate and workflow agent you start runs on a model below yours (fable > opus > sonnet > haiku), with one exception for Opus:

- Pass an explicit \`model\` on every Agent call and every workflow \`agent()\` call: \`sonnet\` for implementation and review, \`haiku\` for search, reads and mechanical edits.
- Never use the \`fork\` subagent type: a fork always runs on your model.
- An Opus planner may ask for an Opus worker when Sonnet would not do the job. Pass \`model: "opus"\` and put one line in the worker's prompt: \`Opus reason: <why this task needs Opus>\`. The user reads the reason and accepts or rejects it. Rejected, or with no reason, the worker does not run on Opus. Do not ask again for a worker the user rejected.
- Never omit \`model\`: an omitted model inherits yours.
- Planning, synthesis and final judgment stay with you, in this loop. Workers execute.

A hook enforces this. A spawn that breaks it is rewritten to a cheaper model or refused.`

const OPUS = tierOf('opus')

// The planner's case for an Opus worker: one line of the worker's prompt.
export const opusReason = (prompt = '') => prompt.match(/^[ \t]*Opus reason:[ \t]*(\S.*)$/im)?.[1]?.trim()

const deny = (reason: string): Verdict => ({ kind: 'deny', reason: `no-self-clone: ${reason}` })

export const decide = (f: SpawnFacts, mode: string, preferred: string): Verdict => {
  if (f.resume) return { kind: 'allow' }
  const parent = tierOf(f.parentModel)
  // An unknown planner model, or one already at the bottom tier: nothing cheaper exists.
  if (parent === undefined || parent <= 1) return { kind: 'allow' }
  const worker = workerFor(parent, preferred)

  if (f.fork || f.subagentType === 'fork')
    return deny(`a fork runs on the planner's own model (${f.parentModel}). Spawn a general-purpose agent with model: "${worker}" and put the context it needs in its prompt.`)

  const asked = f.model && f.model !== 'inherit' ? f.model : undefined
  const child = tierOf(asked)
  // A model id this mod does not know is left alone.
  if (asked && child === undefined) return { kind: 'allow' }
  if (child !== undefined && child < parent) return { kind: 'allow' }

  // An Opus planner asked for an Opus worker and said why: the user decides.
  const reason = opusReason(f.prompt)
  if (parent === OPUS && child === OPUS && reason) return { kind: 'ask', reason, worker }

  const why = asked
    ? `asked for ${asked}, which is not below the planner's ${f.parentModel}`
    : `no model given, so it would inherit the planner's ${f.parentModel}`
  if (mode === 'deny')
    return deny(`${why}. Retry with model: "${worker}" (or "haiku" for search and reads).`)
  return { kind: 'rewrite', model: worker, why }
}
