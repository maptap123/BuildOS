'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BellOff, MessagesSquare, Plus } from 'lucide-react'
import type { ChatPerson, ChatSummary } from '@/lib/teamChat/types'
import { ChatSettings } from './ChatSettings'
import { Conversation } from './Conversation'
import { PushToggle } from './PushToggle'

const POLL_MS = 10_000

function when(iso: string) {
  const date = new Date(iso)
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function ChatClient({ chatId }: { chatId: string | null }) {
  const router = useRouter()
  const [data, setData] = useState<{ me: string; chats: ChatSummary[]; people: ChatPerson[] } | null>(null)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/team-chat', { cache: 'no-store' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? 'Could not load chats')
      setData(body)
      setError('')
    } catch (e) {
      setError(e instanceof TypeError ? 'No connection' : (e as Error).message)
    }
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load() }, POLL_MS)
    return () => clearInterval(timer)
  }, [load, chatId])

  function preview(chat: ChatSummary) {
    if (chat.last_seq === null) return 'No messages yet'
    const who = chat.last_is_fixer ? 'Fixer'
      : chat.last_sender_id === data?.me ? 'You'
      : data?.people.find(p => p.id === chat.last_sender_id)?.full_name.split(' ')[0] ?? 'Someone'
    return `${who}: ${chat.last_body || (chat.last_has_photo ? 'Photo' : '')}`
  }

  return (
    <div className="md:flex md:h-[calc(100dvh-7.5rem)] md:overflow-hidden md:rounded-xl md:border md:border-border md:bg-white -mx-4 -my-6 md:m-0">
      {/* Chat list */}
      <aside className={`md:w-72 md:shrink-0 md:flex md:flex-col md:border-r md:border-border md:overflow-y-auto bg-white ${chatId ? 'hidden' : ''}`}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h1 className="font-display text-lg font-bold text-navy-900">Chat</h1>
          <button
            onClick={() => setCreating(true)}
            disabled={!data}
            className="inline-flex items-center gap-1 rounded-lg bg-navy-900 px-3 min-h-[36px] text-xs font-semibold text-white disabled:opacity-50"
          >
            <Plus size={14} /> New
          </button>
        </div>
        <PushToggle />
        {error && <p className="px-4 py-2 text-sm text-red-600">{error}</p>}
        {data && data.chats.length === 0 && <p className="px-4 py-8 text-center text-sm text-gray-400">No chats yet. Start one with “New”.</p>}
        {data?.chats.map(chat => {
          const unread = chat.id === chatId ? 0 : Number(chat.unread)
          return (
            <Link
              key={chat.id}
              href={`/chat/${chat.id}`}
              className={`block border-b border-gray-100 px-4 py-3 ${chat.id === chatId ? 'bg-gold-50' : 'hover:bg-gray-50'}`}
            >
              <div className="flex items-center gap-2">
                <p className={`min-w-0 flex-1 truncate text-sm text-navy-900 ${unread ? 'font-bold' : 'font-semibold'}`}>{chat.name}</p>
                {chat.muted && <BellOff size={12} className="text-gray-400" aria-label="Muted" />}
                <span className="text-[11px] text-gray-400">{when(chat.last_at)}</span>
              </div>
              <div className="flex items-center gap-2">
                <p className={`min-w-0 flex-1 truncate text-xs ${unread ? 'text-navy-900' : 'text-gray-500'}`}>{preview(chat)}</p>
                {unread > 0 && (
                  <span className="min-w-[18px] rounded-full bg-red-500 px-1.5 text-center text-[10px] font-bold leading-[18px] text-white">
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
              </div>
            </Link>
          )
        })}
      </aside>

      {/* Conversation */}
      {chatId && data ? (
        <Conversation
          key={chatId}
          chatId={chatId}
          me={data.me}
          people={data.people}
          onBack={() => router.push('/chat')}
          onChanged={load}
        />
      ) : (
        <div className="hidden md:flex flex-1 flex-col items-center justify-center gap-2 text-gray-400">
          <MessagesSquare size={32} />
          <p className="text-sm">Pick a chat</p>
        </div>
      )}

      {creating && data && (
        <ChatSettings
          me={data.me}
          people={data.people}
          onClose={() => setCreating(false)}
          onSaved={id => {
            setCreating(false)
            load()
            if (id) router.push(`/chat/${id}`)
          }}
        />
      )}
    </div>
  )
}
