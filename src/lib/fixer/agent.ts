import { createAdminClient } from '@/lib/supabase/admin'
import type { Json } from '@/types/database'
import { askFixer } from './fixerApi'
import { createChatAccess, readableChats } from '@/lib/teamChat/fixerAccess'

export type FixerChannel = 'app' | 'discord'

export type FixerStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'navigate'; url: string; label?: string }
  | { type: 'ping'; elapsedMs: number }
  | { type: 'done'; conversationId: string }
  | { type: 'error'; message: string }

interface StoredMessage {
  role: 'user' | 'assistant'
  content: string
  timestamp: string
}

export interface FixerContext {
  jobId?: string
  /** Set by the Estimate Builder's own Fixer panel so tools know which estimate is open. */
  estimateId?: string
}

/**
 * Lets Fixer read (and, once they approve a message, post in) the team chats this person belongs to, and no others. The tag
 * says how to use it, so Fixer doesn't mistake a team chat for text messages.
 */
async function chatAccessTag(admin: ReturnType<typeof createAdminClient>, userId: string) {
  const chats = await readableChats(admin, userId).catch(() => [])
  if (chats.length === 0) return ''
  return `[BuildOS team chats: if this question involves what was said in one, use the BuildOS agent API tools list_team_chats then read_team_chat; to send a message to one for them, draft it, get their OK on the exact text, then use post_team_chat. Pass chat_access:${createChatAccess(userId)}]`
}

export async function* fixerStream(
  userId: string,
  userMessage: string,
  conversationId: string | undefined,
  context: FixerContext = {}
): AsyncGenerator<FixerStreamEvent> {
  const admin = createAdminClient()

  // Load or create conversation for UI history
  let convId = conversationId
  let history: StoredMessage[] = []

  if (convId) {
    const { data: conv } = await admin
      .from('hermes_conversations')
      .select('messages')
      .eq('id', convId)
      .eq('user_id', userId)
      .single()
    if (conv) history = (conv.messages as unknown as StoredMessage[]) ?? []
  } else {
    const { data: conv } = await admin
      .from('hermes_conversations')
      .insert({ user_id: userId, channel: 'app', messages: [] })
      .select('id')
      .single()
    convId = conv?.id
  }

  // Store the user's turn before asking, not after. A long estimating turn can time
  // out, and losing the question along with the answer meant retyping it against a
  // history that no longer knew it had been asked.
  const askedAt = new Date().toISOString()
  const withUserTurn: StoredMessage[] = [
    ...history,
    { role: 'user', content: userMessage, timestamp: askedAt },
  ]
  if (convId) {
    await admin.from('hermes_conversations').update({ messages: withUserTurn as unknown as Json[] }).eq('id', convId)
  }

  const tags = [
    context.jobId ? `[job:${context.jobId}]` : '',
    context.estimateId ? `[estimate:${context.estimateId}]` : '',
    await chatAccessTag(admin, userId),
  ].filter(Boolean).join(' ')
  const content = tags ? `${userMessage} ${tags}` : userMessage

  let reply: string
  try {
    reply = await askFixer(
      content,
      history.map(m => ({ role: m.role, content: m.content })),
    )
  } catch (e) {
    const message = (e as Error).message
    if (convId) {
      await admin.from('hermes_conversations').update({
        messages: [...withUserTurn, { role: 'assistant', content: message, timestamp: new Date().toISOString() }],
      }).eq('id', convId)
    }
    yield { type: 'error', message }
    return
  }

  yield* finishTurn(admin, userId, convId!, reply, withUserTurn)
}

/**
 * Everything after the answer arrives: surface any queued navigation, emit the
 * reply, and store the turn.
 */
async function* finishTurn(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  convId: string,
  reply: string,
  history: StoredMessage[]
): AsyncGenerator<FixerStreamEvent> {
  // Check for navigation queued by the navigate_to tool during this request
  const { data: userCtx } = await admin
    .from('hermes_user_context')
    .select('preferences')
    .eq('user_id', userId)
    .single()

  const ctxPrefs = (userCtx?.preferences as Record<string, unknown>) ?? {}
  let pendingNav = ctxPrefs.pending_nav as { url: string; label?: string } | undefined

  if (pendingNav?.url) {
    const clearedPrefs = { ...ctxPrefs }
    delete clearedPrefs.pending_nav
    await admin.from('hermes_user_context').upsert({
      user_id: userId,
      preferences: clearedPrefs as { [key: string]: Json | undefined },
      updated_at: new Date().toISOString(),
    })
  }

  // Fallback: if navigate_to wasn't called but reply contains a JDC platform URL,
  // extract the path and navigate there anyway
  if (!pendingNav?.url) {
    const urlMatch = reply.match(/https?:\/\/[^\s)]+\/(jobs\/[a-z0-9-/]+|finance|leads|time-clock[^\s)]*)/i)
    if (urlMatch) {
      const path = ('/' + urlMatch[1]).replace(/[)\].,;'"]+$/, '')
      pendingNav = { url: path }
    }
  }

  yield { type: 'delta', text: reply }
  if (pendingNav?.url) {
    yield { type: 'navigate', url: pendingNav.url, label: pendingNav.label }
  }

  const updatedHistory: StoredMessage[] = [
    ...history,
    { role: 'assistant', content: reply, timestamp: new Date().toISOString() },
  ]
  if (convId) {
    await admin.from('hermes_conversations').update({ messages: updatedHistory as unknown as Json[] }).eq('id', convId)
  }

  yield { type: 'done', conversationId: convId }
}
