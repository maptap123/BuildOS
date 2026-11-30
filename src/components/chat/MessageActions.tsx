'use client'

import { useRef, useState, type ReactNode } from 'react'
import { Check, Copy, Plus, Reply, SmilePlus, Undo2 } from 'lucide-react'
import { isEmoji, MORE_EMOJI, QUICK_EMOJI } from '@/lib/teamChat/emoji'
import type { ChatMessage, ChatReaction } from '@/lib/teamChat/types'

const HOLD_MS = 450
const SWIPE_PX = 56

/**
 * Wraps a bubble with the Google Messages gestures: press and hold for emoji,
 * reply and mark done, swipe right to reply. With a mouse, buttons appear beside the bubble
 * and right-click opens the same menu.
 */
export function SwipeToReply({ mine, done, onReply, onToggleDone, onSelect, children }: {
  mine: boolean
  done: boolean
  onReply: () => void
  onToggleDone: () => void
  onSelect: () => void
  children: ReactNode
}) {
  const [offset, setOffset] = useState(0)
  const start = useRef<{ x: number; y: number } | null>(null)
  const swiping = useRef(false)
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined)
  // A hold or swipe ends with a click on whatever was under the finger; ignore it.
  const swallowClick = useRef(false)

  function end() {
    clearTimeout(hold.current)
    if (swiping.current && offset >= SWIPE_PX) onReply()
    start.current = null
    swiping.current = false
    setOffset(0)
  }

  const buttons = (
    <div className="hidden shrink-0 items-center self-center opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 pointer-fine:flex">
      <button onClick={onSelect} aria-label="React" title="React" className="p-1.5 text-gray-400 hover:text-navy-900"><SmilePlus size={16} /></button>
      <button onClick={onReply} aria-label="Reply" title="Reply" className="p-1.5 text-gray-400 hover:text-navy-900"><Reply size={16} /></button>
      <button onClick={onToggleDone} aria-label={done ? 'Mark not done' : 'Mark done'} title={done ? 'Mark not done' : 'Mark done'} aria-pressed={done} className={`p-1.5 hover:text-navy-900 ${done ? 'text-green-600' : 'text-gray-400'}`}><Check size={16} /></button>
    </div>
  )

  return (
    <div className={`group relative flex w-full items-start gap-1 ${mine ? 'justify-end' : 'justify-start'}`}>
      {offset > 0 && <Reply size={18} className="absolute left-1 top-1/2 -translate-y-1/2 text-navy-600" style={{ opacity: Math.min(1, offset / SWIPE_PX) }} />}
      {mine && buttons}
      <div
        className="min-w-0 max-w-[85%] md:max-w-[70%] touch-pan-y pointer-coarse:select-none [-webkit-touch-callout:none]"
        style={offset ? { transform: `translateX(${offset}px)` } : undefined}
        onTouchStart={e => {
          if (e.touches.length !== 1) return
          swallowClick.current = false
          start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
          hold.current = setTimeout(() => {
            swallowClick.current = true
            start.current = null
            navigator.vibrate?.(15)
            onSelect()
          }, HOLD_MS)
        }}
        onTouchMove={e => {
          if (!start.current) return
          const dx = e.touches[0].clientX - start.current.x
          const dy = e.touches[0].clientY - start.current.y
          if (Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(hold.current)
          if (!swiping.current && dx > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) swiping.current = true
          if (swiping.current) {
            swallowClick.current = true
            setOffset(Math.max(0, Math.min(dx, SWIPE_PX + 16)))
          }
        }}
        onTouchEnd={e => {
          if (swallowClick.current) e.preventDefault()
          end()
        }}
        onTouchCancel={() => { swiping.current = false; end() }}
        onContextMenu={e => {
          e.preventDefault()
          clearTimeout(hold.current)
          if (!swallowClick.current) onSelect()
        }}
        onClickCapture={e => {
          if (swallowClick.current) { e.preventDefault(); e.stopPropagation(); swallowClick.current = false }
        }}
      >
        {children}
      </div>
      {!mine && buttons}
    </div>
  )
}

/** The reactions under a bubble. Tapping one adds or removes yours. */
export function ReactionChips({ reactions, me, onToggle }: { reactions: ChatReaction[]; me: string; onToggle: (emoji: string) => void }) {
  if (reactions.length === 0) return null
  const groups = new Map<string, ChatReaction[]>()
  for (const r of reactions) groups.set(r.emoji, [...(groups.get(r.emoji) ?? []), r])
  return (
    <div className="relative z-10 -mt-1 flex flex-wrap gap-1 px-2">
      {[...groups].map(([emoji, list]) => {
        const mine = list.some(r => r.user_id === me)
        const who = list.map(r => r.name).join(', ')
        return (
          <button
            key={emoji}
            onClick={() => onToggle(emoji)}
            title={who}
            aria-label={`${emoji} ${who}`}
            aria-pressed={mine}
            className={`inline-flex min-h-[28px] items-center gap-1 rounded-full border px-2 text-sm leading-none shadow-sm ${
              mine ? 'border-gold-500 bg-gold-50' : 'border-border bg-white'
            }`}
          >
            <span>{emoji}</span>
            {list.length > 1 && <span className="text-xs font-semibold text-navy-900">{list.length}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function MessageActions({ message, reactions, done, me, onReact, onReply, onToggleDone, onClose }: {
  message: ChatMessage
  reactions: ChatReaction[]
  done: boolean
  me: string
  onReact: (emoji: string) => void
  onReply: () => void
  onToggleDone: () => void
  onClose: () => void
}) {
  const [more, setMore] = useState(false)
  const [custom, setCustom] = useState('')
  // The finger that opened this by holding must not also press something in it.
  const [openedAt] = useState(() => Date.now())
  const mine = reactions.find(r => r.user_id === me)?.emoji
  const guard = (action: () => void) => () => { if (Date.now() - openedAt > 350) action() }

  const emojiButton = (emoji: string) => (
    <button
      key={emoji}
      onClick={guard(() => onReact(emoji))}
      aria-label={`React ${emoji}`}
      aria-pressed={mine === emoji}
      className={`inline-flex h-11 w-11 items-center justify-center rounded-full text-2xl ${mine === emoji ? 'bg-gold-50 ring-2 ring-gold-500' : 'hover:bg-gray-100'}`}
    >
      {emoji}
    </button>
  )

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 md:items-center" onClick={guard(onClose)}>
      <div
        role="dialog"
        aria-label="Message options"
        className="w-full rounded-t-2xl bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl md:max-w-sm md:rounded-2xl"
        onClick={e => e.stopPropagation()}
      >
        <p className="line-clamp-2 break-words px-2 pb-2 text-xs text-gray-500">{message.sender_name}: {message.body || 'Photo'}</p>
        <div className="flex flex-wrap items-center justify-between">
          {QUICK_EMOJI.map(emojiButton)}
          <button
            onClick={guard(() => setMore(v => !v))}
            aria-label="More emoji"
            aria-expanded={more}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-navy-900"
          >
            <Plus size={18} />
          </button>
        </div>
        {more && (
          <div className="mt-2 border-t border-gray-100 pt-2">
            <div className="grid max-h-44 grid-cols-7 justify-items-center overflow-y-auto">{MORE_EMOJI.map(emojiButton)}</div>
            <input
              value={custom}
              onChange={e => {
                const value = e.target.value.trim()
                if (isEmoji(value)) onReact(value)
                else setCustom(e.target.value)
              }}
              placeholder="Or type any emoji"
              aria-label="Type any emoji"
              className="mt-2 w-full rounded-lg border border-border px-3 py-2 text-base text-navy-900 md:text-sm"
            />
          </div>
        )}
        {reactions.length > 0 && (
          <p className="mt-2 border-t border-gray-100 px-2 pt-2 text-xs text-gray-500">
            {reactions.map(r => `${r.emoji} ${r.name}`).join(' · ')}
          </p>
        )}
        <div className="mt-2 border-t border-gray-100 pt-1">
          <button onClick={guard(onReply)} className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-2 text-sm font-semibold text-navy-900 hover:bg-gray-50">
            <Reply size={18} /> Reply
          </button>
          <button onClick={guard(onToggleDone)} className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-2 text-sm font-semibold text-navy-900 hover:bg-gray-50">
            {done ? <><Undo2 size={18} /> Mark not done</> : <><Check size={18} /> Mark done</>}
          </button>
          {message.body && (
            <button
              onClick={guard(() => { navigator.clipboard?.writeText(message.body).catch(() => {}); onClose() })}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-2 text-sm font-semibold text-navy-900 hover:bg-gray-50"
            >
              <Copy size={18} /> Copy text
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
