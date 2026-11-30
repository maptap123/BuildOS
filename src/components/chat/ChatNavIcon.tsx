'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

const POLL_MS = 20_000

/** Unread chat messages across the chats that aren't muted. */
export function useUnreadChats() {
  const pathname = usePathname()
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    async function load() {
      if (document.visibilityState !== 'visible') return
      try {
        const res = await fetch('/api/team-chat?count=1', { cache: 'no-store' })
        if (res.ok) setUnread((await res.json()).unread ?? 0)
      } catch {
        // The badge just stays stale until the next poll.
      }
    }
    // A moment's delay lets an opened chat mark itself read first.
    const soon = setTimeout(load, 1500)
    const timer = setInterval(load, POLL_MS)
    document.addEventListener('visibilitychange', load)
    return () => { clearTimeout(soon); clearInterval(timer); document.removeEventListener('visibilitychange', load) }
  }, [pathname])

  return unread
}

export function UnreadBadge({ count }: { count: number }) {
  if (count < 1) return null
  return (
    <span className="absolute -top-1 -right-1.5 flex items-center justify-center min-w-[15px] h-[15px] px-[3px] rounded-full bg-red-500 text-white text-[9px] font-bold leading-none">
      {count > 9 ? '9+' : count}
    </span>
  )
}
