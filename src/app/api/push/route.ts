import { chatUser } from '@/lib/teamChat/server'
import { isPushEndpoint, sendPush, vapidPublicKey } from '@/lib/push'

/** The key a browser needs to subscribe. */
export async function GET() {
  const g = await chatUser()
  if (g.response) return g.response
  return Response.json({ publicKey: vapidPublicKey() })
}

/** Register this device for notifications. A shared device moves to whoever signed in last. */
export async function POST(request: Request) {
  const g = await chatUser()
  if (g.response) return g.response
  const body = await request.json().catch(() => null)
  const sub = body?.subscription
  if (!isPushEndpoint(sub?.endpoint) || typeof sub?.keys?.p256dh !== 'string' || typeof sub?.keys?.auth !== 'string') {
    return Response.json({ error: 'This browser sent an unsupported subscription' }, { status: 400 })
  }
  const { error } = await g.admin.from('push_subscriptions').upsert(
    { user_id: g.userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    { onConflict: 'endpoint' },
  )
  if (error) return Response.json({ error: 'Could not save notification settings' }, { status: 500 })
  // A confirmation the first time proves the whole path works on this phone.
  if (body.confirm === true) {
    await sendPush(g.admin, [g.userId], { title: 'BuildOS', body: 'Chat notifications are on.', url: '/chat', tag: 'push-test' })
  }
  return Response.json({ saved: true })
}

export async function DELETE(request: Request) {
  const g = await chatUser()
  if (g.response) return g.response
  const body = await request.json().catch(() => null)
  if (typeof body?.endpoint !== 'string') return Response.json({ error: 'endpoint required' }, { status: 400 })
  await g.admin.from('push_subscriptions').delete().eq('endpoint', body.endpoint).eq('user_id', g.userId)
  return Response.json({ removed: true })
}
