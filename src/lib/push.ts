import webpush from 'web-push'
import type { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>

export function vapidPublicKey(): string | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim()
  return publicKey && process.env.VAPID_PRIVATE_KEY?.trim() ? publicKey : null
}

// The server POSTs to whatever endpoint a subscription names, so only the real
// browser push services are accepted.
const PUSH_HOSTS = ['.googleapis.com', '.push.apple.com', '.push.services.mozilla.com', '.notify.windows.com']

export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2000) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.some(h => url.hostname.endsWith(h))
  } catch {
    return false
  }
}

export interface PushPayload {
  title: string
  body: string
  url: string
  tag?: string
}

/** Sends to every device each user has enabled. Drops subscriptions the browser has retired. */
export async function sendPush(admin: Admin, userIds: string[], payload: PushPayload): Promise<void> {
  const publicKey = vapidPublicKey()
  if (!publicKey || userIds.length === 0) return

  const { data: subs, error } = await admin
    .from('push_subscriptions')
    .select('id,endpoint,p256dh,auth')
    .in('user_id', userIds)
  if (error || !subs?.length) {
    if (error) console.error('[push] could not load subscriptions', error)
    return
  }

  const options = {
    vapidDetails: {
      subject: 'https://build-os-eight.vercel.app',
      publicKey,
      privateKey: process.env.VAPID_PRIVATE_KEY!.trim(),
    },
    TTL: 60 * 60 * 24,
    urgency: 'high' as const,
    timeout: 8000,
  }
  const dead: string[] = []
  await Promise.all(subs.map(async s => {
    if (!isPushEndpoint(s.endpoint)) return
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        options,
      )
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) dead.push(s.id)
      else console.error('[push] send failed', status ?? (err as Error).message)
    }
  }))
  if (dead.length) await admin.from('push_subscriptions').delete().in('id', dead)
}
