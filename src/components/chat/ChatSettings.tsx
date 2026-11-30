'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import type { ChatDetail, ChatPerson, FixerMode } from '@/lib/teamChat/types'

const FIXER_OPTIONS: { value: FixerMode; label: string; help: string }[] = [
  { value: 'auto',    label: 'Listens and helps',  help: 'Answers easy questions on its own, and whenever someone writes @Fixer.' },
  { value: 'mention', label: 'Only when asked',    help: 'Answers when someone writes @Fixer.' },
  { value: 'off',     label: 'Not in this chat',   help: 'Fixer cannot read this chat.' },
]

interface Props {
  me: string
  people: ChatPerson[]
  /** Omit to start a new chat. */
  detail?: Pick<ChatDetail, 'chat' | 'members'>
  onClose: () => void
  onSaved: (chatId: string | null) => void
}

export function ChatSettings({ me, people, detail, onClose, onSaved }: Props) {
  const initialMembers = detail?.members.map(m => m.id) ?? [me]
  const [name, setName] = useState(detail?.chat.name ?? '')
  const [mode, setMode] = useState<FixerMode>(detail?.chat.fixer_mode ?? 'auto')
  const [muted, setMuted] = useState(detail?.chat.muted ?? false)
  const [follow, setFollow] = useState(detail?.chat.follow_replies ?? false)
  const [selected, setSelected] = useState(() => new Set(initialMembers))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function send(url: string, method: string, body: object) {
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error ?? 'Could not save')
    return data
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const save = () => run(async () => {
    if (!detail) {
      const created = await send('/api/team-chat', 'POST', { name, member_ids: [...selected] })
      if (mode !== 'auto') await send(`/api/team-chat/${created.id}`, 'PATCH', { fixer_mode: mode })
      onSaved(created.id)
      return
    }
    const url = `/api/team-chat/${detail.chat.id}`
    await send(url, 'PATCH', {
      name, fixer_mode: mode, muted, follow_replies: follow,
      add_member_ids: [...selected].filter(id => !initialMembers.includes(id)),
    })
    for (const id of initialMembers.filter(id => !selected.has(id))) {
      await send(url, 'PATCH', { remove_member_id: id })
    }
    onSaved(detail.chat.id)
  })

  const leave = () => run(async () => {
    if (!window.confirm('Leave this chat? You will stop seeing its messages.')) { setBusy(false); return }
    await send(`/api/team-chat/${detail!.chat.id}`, 'PATCH', { remove_member_id: me })
    onSaved(null)
  })

  return (
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label={detail ? 'Chat settings' : 'New chat'}
        className="w-full md:max-w-md max-h-[90dvh] flex flex-col rounded-t-2xl md:rounded-2xl bg-white shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <h2 className="font-display font-bold text-navy-900">{detail ? 'Chat settings' : 'New chat'}</h2>
          <button onClick={onClose} aria-label="Close" className="p-2 text-gray-400 hover:text-navy-900"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          <label className="block">
            <span className="text-xs font-semibold text-gray-500">Name</span>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              maxLength={80}
              placeholder="Office"
              className="mt-1 w-full rounded-lg border border-border px-3 py-2.5 text-base md:text-sm text-navy-900"
            />
          </label>

          <fieldset>
            <legend className="text-xs font-semibold text-gray-500">People</legend>
            <div className="mt-1 rounded-lg border border-border divide-y divide-gray-100">
              {people.map(p => (
                <label key={p.id} className="flex items-center gap-3 px-3 min-h-[44px] text-sm text-navy-900">
                  <input type="checkbox" checked={selected.has(p.id)} disabled={p.id === me} onChange={() => toggle(p.id)} />
                  {p.full_name}{p.id === me && <span className="text-xs text-gray-400">(you)</span>}
                </label>
              ))}
            </div>
            {detail && <p className="mt-1 text-xs text-gray-400">People you add can read the earlier messages.</p>}
          </fieldset>

          <fieldset>
            <legend className="text-xs font-semibold text-gray-500">Fixer</legend>
            <div className="mt-1 space-y-2">
              {FIXER_OPTIONS.map(option => (
                <label key={option.value} className={`flex gap-3 rounded-lg border px-3 py-2.5 ${mode === option.value ? 'border-gold-500 bg-gold-50' : 'border-border'}`}>
                  <input type="radio" name="fixer-mode" className="mt-1" checked={mode === option.value} onChange={() => setMode(option.value)} />
                  <span>
                    <span className="block text-sm font-semibold text-navy-900">{option.label}</span>
                    <span className="block text-xs text-gray-500">{option.help}</span>
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-gray-400">Fixer only shares what everyone in the chat is allowed to see. Ask with @Fixer, or reply to one of its messages, to change the schedule, to-dos, daily logs or lead notes. Nothing changes until someone approves the card.</p>
          </fieldset>

          {detail && mode !== 'off' && (
            <label className="flex gap-3 text-sm text-navy-900">
              <input type="checkbox" className="mt-1" checked={follow} onChange={e => setFollow(e.target.checked)} />
              <span>
                <span className="block font-semibold">Reply updates</span>
                <span className="block text-xs text-gray-500">Fixer notes who this chat is waiting on and posts a short line when they email back. Ask “@Fixer who are you watching?” to see the list.</span>
              </span>
            </label>
          )}

          {detail && (
            <label className="flex items-center gap-3 text-sm text-navy-900 min-h-[32px]">
              <input type="checkbox" checked={muted} onChange={e => setMuted(e.target.checked)} />
              Mute notifications from this chat
            </label>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <div className="flex items-center gap-3 border-t border-gray-100 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {detail && (
            <button onClick={leave} disabled={busy} className="text-sm font-semibold text-red-600 min-h-[44px] disabled:opacity-50">Leave chat</button>
          )}
          <button
            onClick={save}
            disabled={busy || !name.trim() || selected.size < (detail ? 1 : 2)}
            className="ml-auto rounded-lg bg-navy-900 px-5 min-h-[44px] text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Saving…' : detail ? 'Save' : 'Start chat'}
          </button>
        </div>
      </div>
    </div>
  )
}
