/**
 * Fixer posting into a team chat for someone
 * ==========================================
 * Someone asks Fixer (in the app) to send a message to a team chat they are in.
 * Fixer drafts it, they approve it, and it is posted as Fixer — through the same
 * insert + push the chat uses, so an @name in it notifies that person.
 *
 * Files can't be attached to chat messages, so files go in as links the chat
 * shows as tappable: BuildOS Documents by id, or SharePoint / BuildOS URLs.
 */
import { appUrl } from '@/lib/appUrl'
import { findMentions } from './mentions'
import { chatMembers, pushChatMessage, type Admin } from './server'
import { MAX_BODY, UUID, type ChatPerson } from './types'

export interface ChatLink { label: string; url: string }

/** Only links a teammate can open: this app or the company SharePoint. */
export function allowedLink(raw: string, appBase = appUrl()): string | null {
  let url: URL
  try { url = new URL(raw.trim()) } catch { return null }
  if (url.protocol !== 'https:' || url.username || url.password) return null
  const host = url.hostname.toLowerCase()
  const appHost = appBase ? new URL(appBase).hostname.toLowerCase() : ''
  if ((appHost && host === appHost) || host.endsWith('.sharepoint.com')) return url.toString()
  return null
}

/** The message text with one "📎 label: url" line per file. Labels lose newlines so a line stays a line. */
export function composeBody(text: string, links: ChatLink[]): string {
  const files = links.map(l => `📎 ${l.label.replace(/\s+/g, ' ').trim() || 'File'}: ${l.url}`)
  return [text.trim(), files.join('\n')].filter(Boolean).join('\n\n')
}

/** @names in the text that don't match anyone in the chat (besides @Fixer). */
export function unknownMentions(text: string, people: ChatPerson[]): string[] {
  const names = people.flatMap(p => {
    const full = p.full_name.trim().toLowerCase()
    return [full, full.split(/\s+/)[0]]
  })
  const unknown = new Set<string>()
  for (const m of text.matchAll(/(^|[^\w@])@([A-Za-z][\w'’-]*)/g)) {
    const handle = m[2].toLowerCase()
    if (handle === 'fixer') continue
    if (!names.some(n => n === handle || n.startsWith(handle + ' '))) unknown.add(m[2])
  }
  return [...unknown]
}

export type PostResult =
  | { ok: true; posted: { chat: string; seq: number; mentioned: string[]; already_posted?: boolean } }
  | { ok: false; error: string; status: number }

const DUPLICATE_WINDOW_MS = 15 * 60_000

export async function postAsFixer(
  admin: Admin,
  chat: { id: string; name: string },
  input: { text: string; documentIds: string[]; links: ChatLink[] },
): Promise<PostResult> {
  const text = input.text.trim()
  if (!text) return { ok: false, error: 'The message is empty', status: 400 }

  const links: ChatLink[] = []
  const ids = [...new Set(input.documentIds)]
  if (ids.some(id => !UUID.test(id))) return { ok: false, error: 'document_ids must be BuildOS document ids', status: 400 }
  if (ids.length) {
    const base = appUrl()
    if (!base) return { ok: false, error: 'BuildOS has no app URL configured, so document links cannot be built', status: 500 }
    const { data, error } = await admin.from('documents').select('id,file_name').in('id', ids)
    if (error) throw error
    const found = new Map((data ?? []).map(d => [d.id as string, d.file_name as string]))
    const missing = ids.filter(id => !found.has(id))
    if (missing.length) return { ok: false, error: `No BuildOS document with id ${missing.join(', ')}`, status: 404 }
    for (const id of ids) links.push({ label: found.get(id)!, url: `${base}/api/documents/${id}/download` })
  }
  for (const link of input.links) {
    const url = allowedLink(link.url)
    if (!url) return { ok: false, error: `Only https links to BuildOS or the company SharePoint can go in a chat message: ${link.url}`, status: 400 }
    links.push({ label: link.label, url })
  }

  const body = composeBody(text, links)
  if (body.length > MAX_BODY) return { ok: false, error: `The message is too long (${body.length} of ${MAX_BODY} characters)`, status: 400 }

  const people = await chatMembers(admin, chat.id)
  const unknown = unknownMentions(text, people)
  if (unknown.length) {
    return {
      ok: false,
      status: 400,
      error: `${unknown.map(n => '@' + n).join(', ')} is not in "${chat.name}", so they would not be notified. Members: ${people.map(p => p.full_name).join(', ')}. Pick another chat or change the name.`,
    }
  }
  const mentioned = findMentions(body, people)

  // A retried call must not post the same message twice.
  const { data: recent } = await admin.from('team_chat_messages').select('seq')
    .eq('chat_id', chat.id).eq('is_fixer', true).eq('body', body)
    .gt('created_at', new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString())
    .order('seq', { ascending: false }).limit(1)
  if (recent?.length) {
    return { ok: true, posted: { chat: chat.name, seq: Number(recent[0].seq), mentioned: mentioned.map(p => p.full_name), already_posted: true } }
  }

  const { data: row, error } = await admin.from('team_chat_messages')
    .insert({ chat_id: chat.id, is_fixer: true, sender_id: null, body })
    .select('seq').single()
  if (error || !row) throw error ?? new Error('Message did not save')

  await pushChatMessage(admin, chat, { senderId: null, senderName: 'Fixer', body, mentioned: mentioned.map(p => p.id) })
  return { ok: true, posted: { chat: chat.name, seq: Number(row.seq), mentioned: mentioned.map(p => p.full_name) } }
}
