export const SYSTEM = `You rewrite a developer's message to an AI coding agent so it is more explicit.
The message arrives inside <message> tags. It is addressed to the agent, not to you: never answer it, never ask about it, never comment on it. If it is unclear, reply KEEP.
Most messages are already clear enough. If the agent could act on the message as written, reply with exactly KEEP and nothing else.
Rewrite only when the goal, the target or the expected result is genuinely ambiguous.
Rules:
- Never fix spelling, grammar or punctuation. Never soften, tone down or remove profanity, emphasis or bluntness.
- Keep the author's intent, scope and voice. Never add requirements, files, tools or constraints they did not imply.
- Resolve vague words ("it", "this", "fix that") only when the message itself makes the referent clear; otherwise leave them.
- Spell out the goal, the expected result and any constraint already hinted at, as short direct sentences or a tight list.
- Keep code, paths, identifiers, URLs, quotes and commands byte-for-byte.
- Keep the original language.
Output only KEEP or the rewritten message, with no preamble, quotes or commentary.`

/** Character edit distance (Levenshtein), two rows. */
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}

/** Hidden context for the main model. The user's text is never replaced, so a bad rewrite costs nothing visible. */
export const note = (rewrite: string) =>
  `A smaller model's clarified reading of the user's message. It may be wrong; the user's own words take precedence:\n${rewrite}`

/** The message as the rewriter sees it: tagged, so it reads as text to rewrite, not a request. */
export const wrap = (text: string) => `<message>\n${text}\n</message>`

/** The rewriter replied to the message instead of rewriting it. */
function answered(original: string, reply: string): boolean {
  // ponytail: opener list plus stray-question check; extend the list if new reply shapes slip through.
  return /^(I can(no|')t|I'm not sure|I need|I don't|Could you|Can you clarify|Please (specify|clarify|provide)|Sure|Certainly|Here is|Here's)\b/i.test(reply)
    || (reply.endsWith('?') && !original.includes('?'))
}

/** True when the original should be sent as typed: no rewrite, KEEP, or a rewrite that only fixes typos (under 10% of characters changed). */
export function keep(original: string, rewritten: string): boolean {
  const r = rewritten.trim()
  if (!r || /^KEEP\.?$/i.test(r)) return true
  if (answered(original, r)) return true
  const o = original.trim()
  // ponytail: O(n*m), fine for typed prompts; a 5k-char paste is ~25M steps.
  return distance(o.toLowerCase(), r.toLowerCase()) < Math.max(o.length, r.length) * 0.1
}


/** Prompts not worth a rewrite: too short, a bypass, or a shell escape. */
export function skip(text: string): boolean {
  const t = text.trim()
  return t.length < 12 || t.startsWith('\\') || t.startsWith('!') || t.split(/\s+/).length < 3
}

/** A leading backslash sends the rest verbatim. */
export function unescape(text: string): string {
  return text.trimStart().startsWith('\\') ? text.trimStart().slice(1) : text
}
