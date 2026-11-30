'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Bot, ImagePlus, Send, Settings, X } from 'lucide-react'
import { useKeyboardViewport } from '@/hooks/useKeyboardViewport'
import { shrinkPhoto } from '@/lib/logOutbox'
import { MAX_BODY, type ChatDetail, type ChatMessage, type ChatPerson } from '@/lib/teamChat/types'
import { ChatSettings } from './ChatSettings'
import { ProposalCards } from './ProposalCards'

const POLL_MS = 3000
const URL_PATTERN = /(https?:\/\/[^\s]+)/g

interface Outgoing {
  id: string
  body: string
  photo: Blob | null
  preview: string | null
  failed: string | null
}

function merge(current: ChatMessage[], incoming: ChatMessage[]) {
  const byId = new Map(current.map(m => [m.id, m]))
  let changed = false
  for (const message of incoming) {
    // Keep the first photo link: a fresh one would make the image reload every poll.
    if (!byId.has(message.id)) { byId.set(message.id, message); changed = true }
  }
  return changed ? [...byId.values()].sort((a, b) => a.seq - b.seq) : current
}

function dayLabel(iso: string) {
  const date = new Date(iso)
  const today = new Date()
  const yesterday = new Date(today.getTime() - 86_400_000)
  if (date.toDateString() === today.toDateString()) return 'Today'
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

function Body({ text, mine }: { text: string; mine: boolean }) {
  return (
    <p className="whitespace-pre-wrap break-words text-[15px] md:text-sm leading-snug">
      {text.split(URL_PATTERN).map((part, i) => i % 2
        ? <a key={i} href={part} target="_blank" rel="noreferrer" className={`underline ${mine ? 'text-gold-300' : 'text-navy-600'}`}>{part}</a>
        : part)}
    </p>
  )
}

interface Props {
  chatId: string
  me: string
  people: ChatPerson[]
  onBack: () => void
  /** Something changed that the chat list shows. */
  onChanged: () => void
}

export function Conversation({ chatId, me, people, onBack, onChanged }: Props) {
  const [detail, setDetail] = useState<Omit<ChatDetail, 'messages' | 'has_more'> | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [outgoing, setOutgoing] = useState<Outgoing[]>([])
  const [draft, setDraft] = useState('')
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string } | null>(null)
  const [error, setError] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const restoreFromBottom = useRef<number | null>(null)
  const lastSeq = useRef(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const { viewportHeight, keyboardHeight } = useKeyboardViewport()
  const draftKey = `buildos_chat_draft:${chatId}`

  const load = useCallback(async () => {
    const after = lastSeq.current
    // Re-read a few behind the newest in case two people sent at the same instant.
    const res = await fetch(`/api/team-chat/${chatId}${after ? `?after=${Math.max(0, after - 5)}` : ''}`, { cache: 'no-store' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error ?? 'Could not load this chat')
    const fresh = data as ChatDetail
    const newest = fresh.messages.at(-1)?.seq ?? 0
    const arrived = newest > lastSeq.current
    lastSeq.current = Math.max(lastSeq.current, newest)
    setDetail({ chat: fresh.chat, members: fresh.members, fixer: fresh.fixer, proposals: fresh.proposals })
    if (!after) setHasMore(fresh.has_more)
    setMessages(current => merge(current, fresh.messages))
    setOutgoing(current => current.filter(o => !fresh.messages.some(m => m.id === o.id)))
    if (arrived) onChanged()
  }, [chatId, onChanged])

  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    async function tick() {
      clearTimeout(timer)
      if (document.visibilityState === 'visible') {
        try {
          await load()
          if (!stopped) setError('')
        } catch (e) {
          if (!stopped) setError((e as Error).message)
        }
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS)
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', tick) }
  }, [load])

  // An unsent message survives leaving the chat or the phone reclaiming the tab.
  useEffect(() => {
    try { setDraft(localStorage.getItem(draftKey) ?? '') } catch { /* private mode */ }
  }, [draftKey])
  function updateDraft(value: string) {
    setDraft(value)
    try {
      if (value) localStorage.setItem(draftKey, value)
      else localStorage.removeItem(draftKey)
    } catch { /* private mode */ }
  }

  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    if (restoreFromBottom.current !== null) {
      el.scrollTop = el.scrollHeight - restoreFromBottom.current
      restoreFromBottom.current = null
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [messages, outgoing, detail?.fixer.thinking, detail?.proposals.length, viewportHeight])

  async function loadEarlier() {
    const first = messages[0]?.seq
    if (!first) return
    const res = await fetch(`/api/team-chat/${chatId}?before=${first}`, { cache: 'no-store' })
    if (!res.ok) { setError('Could not load earlier messages'); return }
    const data = await res.json() as ChatDetail
    const el = scroller.current
    restoreFromBottom.current = el ? el.scrollHeight - el.scrollTop : null
    setHasMore(data.has_more)
    setMessages(current => merge(current, data.messages))
  }

  async function deliver(item: Outgoing) {
    setOutgoing(current => current.map(o => o.id === item.id ? { ...o, failed: null } : o))
    const form = new FormData()
    form.set('id', item.id)
    form.set('body', item.body)
    if (item.photo) form.set('photo', new File([item.photo], 'photo.jpg', { type: item.photo.type || 'image/jpeg' }))
    try {
      const res = await fetch(`/api/team-chat/${chatId}/messages`, { method: 'POST', body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Not sent')
      setOutgoing(current => current.filter(o => o.id !== item.id))
      setMessages(current => merge(current, [data as ChatMessage]))
      if (item.preview) URL.revokeObjectURL(item.preview)
      load().catch(() => {})
      onChanged()
    } catch (e) {
      const reason = e instanceof TypeError ? 'No connection' : (e as Error).message
      setOutgoing(current => current.map(o => o.id === item.id ? { ...o, failed: reason } : o))
    }
  }

  function submit() {
    const body = draft.trim()
    if (!body && !photo) return
    const item: Outgoing = { id: crypto.randomUUID(), body, photo: photo?.blob ?? null, preview: photo?.preview ?? null, failed: null }
    stickToBottom.current = true
    setOutgoing(current => [...current, item])
    updateDraft('')
    setPhoto(null)
    deliver(item)
  }

  async function pickPhoto(file: File | undefined) {
    if (!file) return
    const blob = await shrinkPhoto(file, 1600, 0.78)
    if (blob.size > 4_000_000 || !/^image\/(jpeg|png|webp|gif)$/.test(blob.type)) {
      setError('That photo could not be attached. Try a JPG or PNG under 4 MB.')
      return
    }
    setPhoto({ blob, preview: URL.createObjectURL(blob) })
  }

  const fixerOn = detail && detail.chat.fixer_mode !== 'off'

  return (
    <div
      className="flex flex-col bg-white min-h-0 max-md:fixed max-md:inset-x-0 max-md:z-50 max-md:bottom-[var(--keyboard)] max-md:h-[var(--visible)] md:flex-1"
      style={{ '--keyboard': `${keyboardHeight}px`, '--visible': viewportHeight ? `${viewportHeight}px` : '100dvh' } as React.CSSProperties}
    >
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-border px-2 py-2 max-md:bg-[#1b2b4a] max-md:pt-[max(0.5rem,env(safe-area-inset-top))] shrink-0">
        <button onClick={onBack} aria-label="Back to chats" className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-white">
          <ArrowLeft size={20} />
        </button>
        <div className="min-w-0 flex-1 md:px-2">
          <p className="font-display font-bold truncate text-white md:text-navy-900">{detail?.chat.name ?? '…'}</p>
          <p className="text-[11px] truncate text-[#8fa8d0] md:text-gray-400">
            {detail ? [...detail.members.map(m => m.full_name.split(' ')[0]), ...(fixerOn ? ['Fixer'] : [])].join(', ') : ''}
          </p>
        </div>
        <button onClick={() => setSettingsOpen(true)} disabled={!detail} aria-label="Chat settings" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#d4a83c] md:text-gray-500">
          <Settings size={19} />
        </button>
      </div>

      {/* Messages */}
      <div
        ref={scroller}
        onScroll={e => {
          const el = e.currentTarget
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
        }}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-surface px-3 py-3"
      >
        {hasMore && (
          <button onClick={loadEarlier} className="mx-auto block rounded-full border border-border bg-white px-4 py-1.5 text-xs font-semibold text-navy-900">
            Load earlier messages
          </button>
        )}
        {detail && messages.length === 0 && outgoing.length === 0 && (
          <p className="py-10 text-center text-sm text-gray-400">
            No messages yet. Say something{fixerOn ? ', or ask @Fixer a question' : ''}.
          </p>
        )}
        {messages.map((m, i) => {
          const previous = messages[i - 1]
          const newDay = !previous || new Date(previous.created_at).toDateString() !== new Date(m.created_at).toDateString()
          const mine = m.sender_id === me && !m.is_fixer
          const showName = !mine && (newDay || previous.sender_id !== m.sender_id || previous.is_fixer !== m.is_fixer)
          return (
            <div key={m.id}>
              {newDay && <p className="py-3 text-center text-[11px] font-semibold text-gray-400">{dayLabel(m.created_at)}</p>}
              <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${showName ? 'mt-3' : 'mt-1'}`}>
                {showName && (
                  <p className="mb-0.5 flex items-center gap-1 px-1 text-[11px] font-semibold text-gray-500">
                    {m.is_fixer && <Bot size={12} className="text-gold-600" />}{m.sender_name}
                  </p>
                )}
                <div className={`max-w-[85%] md:max-w-[70%] rounded-2xl px-3 py-2 ${
                  mine ? 'bg-navy-900 text-white' : m.is_fixer ? 'bg-gold-50 border border-gold-500/40 text-navy-900' : 'bg-white border border-border text-navy-900'
                }`}>
                  {m.photo_url && (
                    <a href={m.photo_url} target="_blank" rel="noreferrer">
                      {/* Signed storage links, so next/image has nothing to optimize. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={m.photo_url}
                        alt={`Photo from ${m.sender_name}`}
                        onLoad={() => { const el = scroller.current; if (el && stickToBottom.current) el.scrollTop = el.scrollHeight }}
                        className="mb-1 max-h-72 w-auto rounded-lg"
                      />
                    </a>
                  )}
                  {m.body && <Body text={m.body} mine={mine} />}
                </div>
                {m.is_fixer && detail && (
                  <ProposalCards
                    chatId={chatId}
                    proposals={detail.proposals.filter(p => p.message_id === m.id)}
                    onDecided={() => load().catch(() => {})}
                  />
                )}
                <p className="px-1 pt-0.5 text-[10px] text-gray-400">
                  {new Date(m.created_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                </p>
              </div>
            </div>
          )
        })}
        {outgoing.map(o => (
          <div key={o.id} className="mt-1 flex flex-col items-end">
            <div className="max-w-[85%] md:max-w-[70%] rounded-2xl bg-navy-900 px-3 py-2 text-white opacity-70">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {o.preview && <img src={o.preview} alt="Photo being sent" className="mb-1 max-h-72 w-auto rounded-lg" />}
              {o.body && <Body text={o.body} mine />}
            </div>
            {o.failed ? (
              <p className="px-1 py-1 text-xs text-red-600">
                {o.failed}.{' '}
                <button onClick={() => deliver(o)} className="font-semibold underline">Retry</button>{' · '}
                <button onClick={() => { updateDraft(o.body); setOutgoing(c => c.filter(x => x.id !== o.id)) }} className="underline">Remove</button>
              </p>
            ) : <p className="px-1 pt-0.5 text-[10px] text-gray-400">Sending…</p>}
          </div>
        ))}
        {detail?.fixer.thinking && (
          <p className="mt-3 flex items-center gap-1.5 px-1 text-xs text-gray-500">
            <Bot size={13} className="text-gold-600" />
            {detail.fixer.online ? 'Fixer is looking…' : 'Fixer is offline right now. It will answer if it reconnects in the next few minutes.'}
          </p>
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-border bg-white px-2 py-2 max-md:pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {error && <p className="px-1 pb-1 text-xs text-red-600">{error}</p>}
        {photo && (
          <div className="relative mb-2 ml-1 inline-block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.preview} alt="Attached photo" className="h-20 rounded-lg" />
            <button onClick={() => setPhoto(null)} aria-label="Remove photo" className="absolute -right-2 -top-2 rounded-full bg-navy-900 p-1 text-white"><X size={12} /></button>
          </div>
        )}
        <div className="flex items-end gap-1">
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={e => { pickPhoto(e.target.files?.[0]); e.target.value = '' }}
          />
          <button onClick={() => fileInput.current?.click()} aria-label="Add photo" className="min-h-[44px] min-w-[40px] inline-flex items-center justify-center text-navy-600">
            <ImagePlus size={20} />
          </button>
          {fixerOn && (
            <button
              onClick={() => { if (!/@fixer\b/i.test(draft)) updateDraft(`@Fixer ${draft}`) }}
              aria-label="Ask Fixer"
              title="Ask Fixer"
              className="min-h-[44px] min-w-[40px] inline-flex items-center justify-center text-gold-600"
            >
              <Bot size={20} />
            </button>
          )}
          <textarea
            value={draft}
            onChange={e => updateDraft(e.target.value)}
            onKeyDown={e => {
              // Enter sends with a real keyboard; on phones it makes a new line.
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
                e.preventDefault()
                submit()
              }
            }}
            rows={Math.min(5, draft.split('\n').length)}
            maxLength={MAX_BODY}
            placeholder="Message"
            aria-label="Message"
            className="min-h-[44px] flex-1 resize-none rounded-2xl border border-border px-3 py-2.5 text-base md:text-sm text-navy-900 focus:border-navy-600 focus:outline-none"
          />
          <button
            onClick={submit}
            // Keeps the phone keyboard open after sending.
            onPointerDown={e => e.preventDefault()}
            disabled={!draft.trim() && !photo}
            aria-label="Send"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-gold-500 text-navy-900 disabled:opacity-40"
          >
            <Send size={18} />
          </button>
        </div>
      </div>

      {settingsOpen && detail && (
        <ChatSettings
          me={me}
          people={people}
          detail={detail}
          onClose={() => setSettingsOpen(false)}
          onSaved={id => {
            setSettingsOpen(false)
            onChanged()
            if (id) load().catch(() => {})
            else onBack()
          }}
        />
      )}
    </div>
  )
}
