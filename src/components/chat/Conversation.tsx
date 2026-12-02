'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Bot, Check, ImagePlus, Send, Settings, X } from 'lucide-react'
import { useKeyboardViewport } from '@/hooks/useKeyboardViewport'
import { shrinkPhoto } from '@/lib/logOutbox'
import { MAX_BODY, type ChatDetail, type ChatDone, type ChatMessage, type ChatPerson, type ChatReaction, type ReplyRef } from '@/lib/teamChat/types'
import { mentionHandle, splitMentions } from '@/lib/teamChat/mentions'
import { ChatSettings } from './ChatSettings'
import { ProposalCards } from './ProposalCards'
import { MessageActions, ReactionChips, SwipeToReply } from './MessageActions'

const POLL_MS = 3000
const URL_PATTERN = /(https?:\/\/[^\s]+)/g

interface Outgoing {
  id: string
  body: string
  photo: Blob | null
  preview: string | null
  failed: string | null
  reply: ReplyRef | null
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

/** Swaps in the fresh entries for the messages they cover. */
function replaceFor<T extends { message_id: string }>(current: T[], fresh: T[]) {
  const ids = new Set(fresh.map(x => x.message_id))
  return [...current.filter(x => !ids.has(x.message_id)), ...fresh]
}

function dayLabel(iso: string) {
  const date = new Date(iso)
  const today = new Date()
  const yesterday = new Date(today.getTime() - 86_400_000)
  if (date.toDateString() === today.toDateString()) return 'Today'
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

function Body({ text, mine, done, people }: { text: string; mine: boolean; done?: boolean; people: ChatPerson[] }) {
  return (
    <p className={`whitespace-pre-wrap break-words text-[15px] md:text-sm leading-snug ${done ? 'line-through decoration-2 opacity-60' : ''}`}>
      {text.split(URL_PATTERN).map((part, i) => i % 2
        ? <a key={i} href={part} target="_blank" rel="noreferrer" className={`underline ${mine ? 'text-gold-300' : 'text-navy-600'}`}>{part}</a>
        : splitMentions(part, people).map((piece, j) => piece.mention
          ? <span key={`${i}-${j}`} className={`font-semibold ${mine ? 'text-gold-300' : 'text-navy-600'}`}>{piece.text}</span>
          : piece.text))}
    </p>
  )
}

/** The message being answered, shown inside the bubble. Tapping it jumps there. */
function Quote({ reply, mine, onClick }: { reply: ReplyRef; mine: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`mb-1.5 block w-full rounded-lg border-l-4 border-gold-500 px-2 py-1 text-left ${mine ? 'bg-white/10' : 'bg-navy-900/5'}`}
    >
      <span className={`block text-[11px] font-semibold ${mine ? 'text-gold-300' : 'text-navy-600'}`}>{reply.name}</span>
      <span className={`line-clamp-2 break-words text-xs ${mine ? 'text-white/80' : 'text-gray-600'}`}>{reply.text}</span>
    </button>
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
  const [detail, setDetail] = useState<Omit<ChatDetail, 'messages' | 'has_more' | 'reactions' | 'done'> | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [outgoing, setOutgoing] = useState<Outgoing[]>([])
  const [draft, setDraft] = useState('')
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string } | null>(null)
  const [error, setError] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [reactions, setReactions] = useState<ChatReaction[]>([])
  const [done, setDone] = useState<ChatDone[]>([])
  const [replyingTo, setReplyingTo] = useState<ReplyRef | null>(null)
  const [selected, setSelected] = useState<ChatMessage | null>(null)
  const [jumpTo, setJumpTo] = useState<number | null>(null)
  const [highlight, setHighlight] = useState<number | null>(null)
  const firstSeq = useRef(0)
  const composer = useRef<HTMLTextAreaElement>(null)
  // Bumped when I react or mark done, so an earlier poll can't undo it on screen.
  const markEdits = useRef(0)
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
    const editsBefore = markEdits.current
    const query = after ? `?after=${Math.max(0, after - 5)}&from=${firstSeq.current}` : ''
    const res = await fetch(`/api/team-chat/${chatId}${query}`, { cache: 'no-store' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error ?? 'Could not load this chat')
    const fresh = data as ChatDetail
    const newest = fresh.messages.at(-1)?.seq ?? 0
    const arrived = newest > lastSeq.current
    lastSeq.current = Math.max(lastSeq.current, newest)
    setDetail({ chat: fresh.chat, members: fresh.members, fixer: fresh.fixer, proposals: fresh.proposals })
    if (!after) {
      setHasMore(fresh.has_more)
      firstSeq.current = fresh.messages[0]?.seq ?? 0
    }
    // The response lists every reaction and done mark from the oldest loaded
    // message on, unless older messages arrived while it was in flight.
    if (editsBefore === markEdits.current) {
      const partial = !!after && !!firstSeq.current && !query.endsWith(`from=${firstSeq.current}`)
      setReactions(current => partial ? replaceFor(current, fresh.reactions) : fresh.reactions)
      setDone(current => partial ? replaceFor(current, fresh.done) : fresh.done)
    }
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

  // Scroll to a quoted message, loading earlier pages until it is on screen.
  const loadingEarlier = useRef(false)
  useEffect(() => {
    if (jumpTo === null) return
    const target = scroller.current?.querySelector(`[data-seq="${jumpTo}"]`)
    if (target) {
      stickToBottom.current = false
      target.scrollIntoView({ block: 'center' })
      setHighlight(jumpTo)
      setJumpTo(null)
    } else if (hasMore && (messages[0]?.seq ?? 0) > jumpTo) {
      loadEarlier()
    } else {
      setJumpTo(null)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpTo, messages])

  useEffect(() => {
    if (highlight === null) return
    const timer = setTimeout(() => setHighlight(null), 1800)
    return () => clearTimeout(timer)
  }, [highlight])

  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    if (restoreFromBottom.current !== null) {
      el.scrollTop = el.scrollHeight - restoreFromBottom.current
      restoreFromBottom.current = null
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [messages, outgoing, detail?.fixer.thinking, detail?.proposals.length, reactions.length, done.length, viewportHeight])

  async function loadEarlier() {
    const first = messages[0]?.seq
    if (!first || loadingEarlier.current) return
    loadingEarlier.current = true
    try {
      const res = await fetch(`/api/team-chat/${chatId}?before=${first}`, { cache: 'no-store' })
      if (!res.ok) throw new Error()
      const data = await res.json() as ChatDetail
      const el = scroller.current
      restoreFromBottom.current = el ? el.scrollHeight - el.scrollTop : null
      setHasMore(data.has_more)
      firstSeq.current = data.messages[0]?.seq ?? firstSeq.current
      setReactions(current => replaceFor(current, data.reactions))
      setDone(current => replaceFor(current, data.done))
      setMessages(current => merge(current, data.messages))
    } catch {
      setError('Could not load earlier messages')
      setJumpTo(null)
    } finally {
      loadingEarlier.current = false
    }
  }

  async function react(message: ChatMessage, emoji: string) {
    const mine = reactions.find(r => r.message_id === message.id && r.user_id === me)
    // Tapping the same emoji again takes it back.
    const next = mine?.emoji === emoji ? null : emoji
    const name = detail?.members.find(m => m.id === me)?.full_name ?? 'You'
    const apply = (value: string | null) => setReactions(current => [
      ...current.filter(r => !(r.message_id === message.id && r.user_id === me)),
      ...(value ? [{ message_id: message.id, user_id: me, name, emoji: value }] : []),
    ])
    markEdits.current++
    apply(next)
    try {
      const res = await fetch(`/api/team-chat/${chatId}/messages/${message.id}/reaction`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emoji: next }),
      })
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Could not save your reaction')
    } catch (e) {
      apply(mine?.emoji ?? null)
      setError(e instanceof TypeError ? 'No connection' : (e as Error).message)
    } finally {
      markEdits.current++
    }
  }

  async function toggleDone(message: ChatMessage) {
    const before = done.find(d => d.message_id === message.id) ?? null
    const name = detail?.members.find(m => m.id === me)?.full_name ?? 'You'
    const apply = (mark: ChatDone | null) => setDone(current => [
      ...current.filter(d => d.message_id !== message.id),
      ...(mark ? [mark] : []),
    ])
    markEdits.current++
    apply(before ? null : { message_id: message.id, name })
    try {
      const res = await fetch(`/api/team-chat/${chatId}/messages/${message.id}/done`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: !before }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Could not update that message')
      apply(data.done)
    } catch (e) {
      apply(before)
      setError(e instanceof TypeError ? 'No connection' : (e as Error).message)
    } finally {
      markEdits.current++
    }
  }

  function startReply(message: ChatMessage) {
    setReplyingTo({ id: message.id, seq: message.seq, name: message.sender_name, text: message.body || 'Photo' })
    composer.current?.focus()
  }

  async function deliver(item: Outgoing) {
    setOutgoing(current => current.map(o => o.id === item.id ? { ...o, failed: null } : o))
    const form = new FormData()
    form.set('id', item.id)
    form.set('body', item.body)
    if (item.reply?.id) form.set('reply_to', item.reply.id)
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
    const item: Outgoing = { id: crypto.randomUUID(), body, photo: photo?.blob ?? null, preview: photo?.preview ?? null, failed: null, reply: replyingTo }
    setReplyingTo(null)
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
  const members = detail?.members ?? []

  // The @word being typed at the cursor, if any.
  const [caret, setCaret] = useState(0)
  const mentionQuery = /(^|\s)@([\w'-]*)$/.exec(draft.slice(0, caret))
  const query = mentionQuery?.[2].toLowerCase() ?? null
  const suggestions: { key: string; label: string; insert: string }[] = query === null ? [] : [
    ...members
      .filter(p => p.id !== me)
      .filter(p => p.full_name.toLowerCase().split(/\s+/).some(w => w.startsWith(query)))
      .map(p => ({ key: p.id, label: p.full_name, insert: mentionHandle(p, members) })),
    ...(fixerOn && 'fixer'.startsWith(query) ? [{ key: 'fixer', label: 'Fixer', insert: 'Fixer' }] : []),
  ].slice(0, 6)

  function pickMention(insert: string) {
    if (!mentionQuery) return
    const start = caret - mentionQuery[2].length - 1
    const next = `${draft.slice(0, start)}@${insert} ${draft.slice(caret)}`
    const pos = start + insert.length + 2
    updateDraft(next)
    setCaret(pos)
    requestAnimationFrame(() => {
      composer.current?.focus()
      composer.current?.setSelectionRange(pos, pos)
    })
  }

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
          const mark = done.find(d => d.message_id === m.id)
          return (
            <div key={m.id} data-seq={m.seq} className={`rounded-lg transition-colors duration-500 ${highlight === m.seq ? 'bg-gold-500/20' : ''}`}>
              {newDay && <p className="py-3 text-center text-[11px] font-semibold text-gray-400">{dayLabel(m.created_at)}</p>}
              <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${showName ? 'mt-3' : 'mt-1'}`}>
                {showName && (
                  <p className="mb-0.5 flex items-center gap-1 px-1 text-[11px] font-semibold text-gray-500">
                    {m.is_fixer && <Bot size={12} className="text-gold-600" />}{m.sender_name}
                  </p>
                )}
                <SwipeToReply mine={mine} done={!!mark} onReply={() => startReply(m)} onToggleDone={() => toggleDone(m)} onSelect={() => setSelected(m)}>
                <div className={`min-w-0 rounded-2xl px-3 py-2 ${
                  mine ? 'bg-navy-900 text-white' : m.is_fixer ? 'bg-gold-50 border border-gold-500/40 text-navy-900' : 'bg-white border border-border text-navy-900'
                }`}>
                  {m.reply && <Quote reply={m.reply} mine={mine} onClick={m.reply.seq === null ? undefined : () => setJumpTo(m.reply!.seq)} />}
                  {m.photo_url && (
                    <a href={m.photo_url} target="_blank" rel="noreferrer">
                      {/* Signed storage links, so next/image has nothing to optimize. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={m.photo_url}
                        alt={`Photo from ${m.sender_name}`}
                        onLoad={() => { const el = scroller.current; if (el && stickToBottom.current) el.scrollTop = el.scrollHeight }}
                        className={`mb-1 max-h-72 w-auto rounded-lg ${mark ? 'opacity-50' : ''}`}
                      />
                    </a>
                  )}
                  {m.body && <Body text={m.body} mine={mine} done={!!mark} people={members} />}
                </div>
                </SwipeToReply>
                <ReactionChips
                  reactions={reactions.filter(r => r.message_id === m.id)}
                  me={me}
                  onToggle={emoji => react(m, emoji)}
                />
                {m.is_fixer && detail && (
                  <ProposalCards
                    chatId={chatId}
                    proposals={detail.proposals.filter(p => p.message_id === m.id)}
                    onDecided={() => load().catch(() => {})}
                  />
                )}
                <p className="flex items-center gap-1 px-1 pt-0.5 text-[10px] text-gray-400">
                  {mark && (
                    <span className="flex items-center gap-0.5 font-semibold text-green-700">
                      <Check size={11} /> Done by {mark.name.split(' ')[0]} ·
                    </span>
                  )}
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
              {o.reply && <Quote reply={o.reply} mine />}
              {o.body && <Body text={o.body} mine people={members} />}
            </div>
            {o.failed ? (
              <p className="px-1 py-1 text-xs text-red-600">
                {o.failed}.{' '}
                <button onClick={() => deliver(o)} className="font-semibold underline">Retry</button>{' · '}
                <button onClick={() => { updateDraft(o.body); setReplyingTo(o.reply); setOutgoing(c => c.filter(x => x.id !== o.id)) }} className="underline">Remove</button>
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
        {suggestions.length > 0 && (
          <div className="mb-2 overflow-hidden rounded-lg border border-border bg-white shadow-sm">
            {suggestions.map(s => (
              <button
                key={s.key}
                type="button"
                // Keeps the keyboard and cursor in the message box.
                onMouseDown={e => e.preventDefault()}
                onClick={() => pickMention(s.insert)}
                className="flex min-h-[44px] w-full items-center gap-2 px-3 text-left text-sm text-navy-900 hover:bg-surface"
              >
                {s.key === 'fixer' ? <Bot size={14} className="text-gold-600" /> : <span className="text-gray-400">@</span>}
                {s.label}
              </button>
            ))}
          </div>
        )}
        {replyingTo && (
          <div className="mb-2 flex items-start gap-2 rounded-lg border-l-4 border-gold-500 bg-surface py-1.5 pl-2 pr-1">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-navy-900">Replying to {replyingTo.name}</p>
              <p className="truncate text-xs text-gray-500">{replyingTo.text}</p>
            </div>
            <button onClick={() => setReplyingTo(null)} aria-label="Cancel reply" className="p-1.5 text-gray-500"><X size={14} /></button>
          </div>
        )}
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
            ref={composer}
            value={draft}
            onChange={e => { updateDraft(e.target.value); setCaret(e.target.selectionStart) }}
            onSelect={e => setCaret(e.currentTarget.selectionStart)}
            onKeyDown={e => {
              if (suggestions.length && (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey))) {
                e.preventDefault()
                pickMention(suggestions[0].insert)
                return
              }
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
            onMouseDown={e => e.preventDefault()}
            disabled={!draft.trim() && !photo}
            aria-label="Send"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-gold-500 text-navy-900 disabled:opacity-40"
          >
            <Send size={18} />
          </button>
        </div>
      </div>

      {selected && (
        <MessageActions
          message={selected}
          reactions={reactions.filter(r => r.message_id === selected.id)}
          done={done.some(d => d.message_id === selected.id)}
          me={me}
          onReact={emoji => { react(selected, emoji); setSelected(null) }}
          onReply={() => { startReply(selected); setSelected(null) }}
          onToggleDone={() => { toggleDone(selected); setSelected(null) }}
          onClose={() => setSelected(null)}
        />
      )}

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
