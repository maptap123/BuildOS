import type { FixerMode } from './types'

const MENTION = /(^|[^\w])@fixer\b|^\s*(hey\s+|ok\s+|okay\s+)?fixer\b\s*[,:?-]/i
const QUESTION_START = /^\s*(who|whos|who's|what|whats|what's|when|whens|when's|where|wheres|where's|how|which|is|are|was|were|do|does|did|has|have|can|could|will|would|any(one|body)?\s+know)\b/i

/**
 * Whether a new message should wake Fixer. `auto` only forwards things that look
 * like questions, so ordinary chatter never costs a model call; Fixer itself then
 * decides whether it actually has an answer.
 */
export function fixerTrigger(mode: FixerMode, body: string): 'mention' | 'auto' | null {
  if (mode === 'off') return null
  if (MENTION.test(body)) return 'mention'
  if (mode !== 'auto') return null
  const text = body.trim()
  if (text.length < 8 || text.length > 600) return null
  return text.includes('?') || QUESTION_START.test(text) ? 'auto' : null
}
