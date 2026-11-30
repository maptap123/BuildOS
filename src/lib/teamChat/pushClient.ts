/** Browser side of chat notifications. */

export type PushState =
  | 'loading'
  | 'unavailable'   // server not set up, or the browser has no push support
  | 'needs-install' // iPhone/iPad only allow push for a home-screen app
  | 'blocked'
  | 'off'
  | 'on'

function supported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

function iosOutsideHomeScreen() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const installed = window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true
  return ios && !installed
}

async function serverKey(): Promise<string | null> {
  const res = await fetch('/api/push')
  return res.ok ? (await res.json()).publicKey ?? null : null
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration('/')
  return (await registration?.pushManager.getSubscription()) ?? null
}

function save(subscription: PushSubscription, confirm: boolean) {
  return fetch('/api/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: subscription.toJSON(), confirm }),
  })
}

export async function getPushState(): Promise<PushState> {
  try {
    if (iosOutsideHomeScreen()) return 'needs-install'
    if (!supported() || !(await serverKey())) return 'unavailable'
    if (Notification.permission === 'denied') return 'blocked'
    const subscription = Notification.permission === 'granted' ? await currentSubscription() : null
    if (!subscription) return 'off'
    // Re-register quietly so a shared phone follows whoever is signed in.
    await save(subscription, false)
    return 'on'
  } catch {
    return 'unavailable'
  }
}

/** Must run from a tap: browsers only show the permission prompt then. */
export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  const key = await serverKey()
  if (!key) return 'unavailable'
  await navigator.serviceWorker.register('/sw.js')
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.getSubscription()
    ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const res = await save(subscription, true)
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Could not turn on notifications')
  return 'on'
}

/** Called on sign-out so this device stops showing that person's messages. Never throws. */
export async function disablePush(): Promise<void> {
  try {
    if (!('serviceWorker' in navigator)) return
    const subscription = await currentSubscription()
    if (!subscription) return
    await fetch('/api/push', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    })
    await subscription.unsubscribe()
  } catch {
    // Signing out must not depend on this.
  }
}
