// The only local check left: the bypass phrase. Everything else is judged by the model that answers.
const BYPASS = /\bjust do it\b/i

export const isBypass = (texts: readonly string[]): boolean => texts.some(t => BYPASS.test(t))
