import { after } from 'next/server'
import { chatMember, senderNames } from '@/lib/teamChat/server'
import { sendPush } from '@/lib/push'
import { UUID } from '@/lib/teamChat/types'

/** Mark a message completed (`done: true`) or undo that. Any member can do either. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string; messageId: string }> }) {
  const { id, messageId } = await params
  const g = await chatMember(id)
  if (g.response) return g.response
  const done = (await request.json().catch(() => null))?.done
  if (typeof done !== 'boolean') return Response.json({ error: 'Invalid request' }, { status: 400 })
  if (!UUID.test(messageId)) return Response.json({ error: 'Message not found' }, { status: 404 })

  // Only a message not already in that state changes, so the first person to
  // finish it keeps the credit.
  const update = g.admin.from('team_chat_messages')
    .update(done ? { completed_at: new Date().toISOString(), completed_by: g.userId } : { completed_at: null, completed_by: null })
    .eq('id', messageId).eq('chat_id', g.chat.id)
  const { data: changed, error } = await (done ? update.is('completed_at', null) : update.not('completed_at', 'is', null))
    .select('sender_id,body')
  if (error) return Response.json({ error: 'Could not update that message' }, { status: 500 })

  const { data: message } = await g.admin.from('team_chat_messages')
    .select('completed_at,completed_by').eq('id', messageId).eq('chat_id', g.chat.id).maybeSingle()
  if (!message) return Response.json({ error: 'Message not found' }, { status: 404 })

  const author = changed?.[0]?.sender_id as string | null | undefined
  if (done && author && author !== g.userId) {
    after(async () => {
      const { data: member } = await g.admin.from('team_chat_members')
        .select('muted,users!inner(is_active)').eq('chat_id', g.chat.id).eq('user_id', author).eq('users.is_active', true).maybeSingle()
      if (!member || member.muted) return
      await sendPush(g.admin, [author], {
        title: `${g.userName} · ${g.chat.name}`,
        body: `✓ Done: “${(changed![0].body || 'your photo').slice(0, 120)}”`,
        url: `/chat/${g.chat.id}`,
        tag: `done-${messageId}`,
      })
    })
  }

  if (!message.completed_at) return Response.json({ done: null })
  const names = await senderNames(g.admin, [{ sender_id: message.completed_by }])
  return Response.json({
    done: { message_id: messageId, name: (message.completed_by && names.get(message.completed_by)) || 'Former user' },
  })
}
