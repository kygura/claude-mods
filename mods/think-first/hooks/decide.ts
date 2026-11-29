// Local half of the hybrid decision: settle clear cases, hand the rest to Haiku.
export type Verdict = 'inject' | 'skip' | 'ask'

const BYPASS = /\bjust do it\b/i

// A real choice, a mechanism to understand, or something hard to undo.
const DECISION = [
  /\b(architect\w*|design(ing)?|approach|strateg\w*|trade-?offs?|pros and cons)\b/i,
  /\b(should (i|we)|which (one|library|framework|approach|option|model|db|database)|what('s| is) the best way)\b/i,
  /\b(\w+ )?vs\.? \w+|\bversus\b|\bcompare\b|\balternatives?\b/i,
  /\b(why (is|does|did|do|are|would)|root cause)\b/i,
  /\b(non-?obvious|intermittent\w*|race condition|flaky|memory leak|deadlock)\b/i,
  /\b(data model|schema|migrat\w*|refactor\w*|rewrite|restructure)\b/i,
  /\b(deploy\w*|production|delete|drop table|irreversible)\b/i,
  /\b(trade|trading|(go|going) (long|short)|(long|short) (position|setup)|btc|eth|stop[- ]loss|leverage|macro|earnings|ipo)\b/i,
  /\b(plan|roadmap|evaluate|assess|analy[sz]e|review my|think through)\b/i,
]

// Mechanical work the skill says to skip.
const MECHANICAL = [
  /^(rename|format|lint|reformat|bump|commit|push|pull|run|re-?run|open|show|list|print|cat|ls|install)\b/i,
  /\b(fix (the |a |this )?typo|typos?|whitespace|indent\w*|boilerplate|sort imports?)\b/i,
  /^(what('s| is) the (command|flag|syntax|shortcut)|how do i (run|install|open))\b/i,
  /^(yes|no|ok(ay)?|sure|thanks|thank you|go|continue|proceed|do it|lgtm|sounds good)\b/i,
]

export const isBypass = (texts: readonly string[]): boolean => texts.some(t => BYPASS.test(t))

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length

export function judge(text: string): Verdict {
  const t = text.trim()
  if (words(t) < 4) return 'skip'
  const decision = DECISION.filter(r => r.test(t)).length
  const mechanical = MECHANICAL.some(r => r.test(t))
  if (decision >= 2) return 'inject'
  if (mechanical && decision === 0) return 'skip'
  return 'ask'
}

// Haiku's reply to the classifier. Anything but a clear YES counts as NO.
export const isYes = (reply: string): boolean => /^\s*yes\b/i.test(reply)
