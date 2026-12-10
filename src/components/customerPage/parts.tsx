'use client'

import { useRef, useState } from 'react'
import { Calculator, Camera, Check, ClipboardPen, Copy, FileSignature, FileText, Link2, Loader2, Mail, Megaphone, Upload, X } from 'lucide-react'
import type { EmailDraft, Item, State, UpdatePhoto } from './types'

// The Customer Page's office dialogs and menus, used by the builder's middle area:
// Add to page, the Update editor, and "Email the customer?" after every change.

export function AddMenu({ state, busy, onClose, onAdd, onNewUpdate }: {
  state: State
  busy: string | null
  onClose: () => void
  onAdd: (body: Record<string, unknown>) => void
  onNewUpdate: () => void
}) {
  const { proposals, contracts, change_orders } = state.addable
  const estimates = state.addable.estimates ?? []
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Add to page (added hidden, except updates)</p>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-700" aria-label="Close"><X size={16} /></button>
      </div>
      <button onClick={onNewUpdate} className="w-full text-left rounded-lg border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50 flex items-center gap-2">
        <Megaphone size={14} className="text-[#c9a84c]" /> New update (note + photos)
      </button>
      {proposals.map(p => (
        <button key={p.id} disabled={busy !== null || !p.ready} onClick={() => onAdd({ action: 'add_proposal', proposal_page_id: p.id })}
          className="w-full text-left rounded-lg border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50 flex items-center gap-2">
          <FileText size={14} className="text-[#0f2a4a]" /> Proposal: {p.name} {!p.ready && <span className="text-xs text-gray-400">(not built yet)</span>}
        </button>
      ))}
      {contracts.map(c => (
        <button key={c.id} disabled={busy !== null} onClick={() => onAdd({ action: 'add_contract', contract_id: c.id })}
          className="w-full text-left rounded-lg border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50 flex items-center gap-2">
          <FileSignature size={14} className="text-[#0f2a4a]" /> Contract: {c.label} {c.status === 'signed' && <span className="text-xs text-green-600">(signed)</span>}
        </button>
      ))}
      {change_orders.map(c => (
        <button key={c.id} disabled={busy !== null} onClick={() => onAdd({ action: 'add_change_order', change_order_id: c.id })}
          className="w-full text-left rounded-lg border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50 flex items-center gap-2">
          <ClipboardPen size={14} className="text-[#0f2a4a]" /> Change order {c.label} {c.status === 'approved' && <span className="text-xs text-green-600">(approved)</span>}
        </button>
      ))}
      {estimates.map(e => (
        <button key={e.id} disabled={busy !== null} onClick={() => onAdd({ action: 'add_estimate', estimate_id: e.id })}
          className="w-full text-left rounded-lg border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50 flex items-center gap-2">
          <Calculator size={14} className="text-[#0f2a4a]" /> Estimate: {e.label} <span className="text-xs text-gray-400">(no line prices, one total)</span>
        </button>
      ))}
      {proposals.length === 0 && contracts.length === 0 && change_orders.length === 0 && estimates.length === 0 && (
        <p className="text-xs text-gray-500">
          Everything on this {state.has_job ? 'job' : 'lead'} is already on the page. Set up a contract in the estimate builder’s Contract panel
          {state.has_job ? '; make change orders on the job’s Change Orders tab.' : '.'}
        </p>
      )}
    </div>
  )
}

interface LogPhoto { id: string; url: string | null; taken_at: string | null; created_at: string; caption: string | null }

export function UpdateEditor({ pageId, jobId, item, onClose, onSave, saving, error }: {
  pageId: string
  jobId: string | null
  item: Item | null
  onClose: () => void
  onSave: (body: string, photos: { source: string; storage_path?: string | null; log_photo_id?: string | null }[]) => Promise<boolean>
  saving: boolean
  error: string | null
}) {
  const [body, setBody] = useState(item?.update?.body ?? '')
  const [photos, setPhotos] = useState<UpdatePhoto[]>(item?.update?.photos ?? [])
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [logPhotos, setLogPhotos] = useState<LogPhoto[] | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  async function upload(files: FileList | null) {
    if (!files?.length) return
    setUploading(true)
    setUploadError(null)
    for (const file of Array.from(files)) {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch(`/api/customer-pages/${pageId}/photos`, { method: 'POST', body: fd })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setUploadError(j.error ?? 'Upload failed'); continue }
      setPhotos(list => [...list, { source: 'upload', storage_path: j.storage_path, log_photo_id: null, url: URL.createObjectURL(file) }])
    }
    setUploading(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  async function openPicker() {
    setPicking(true)
    if (logPhotos || !jobId) return
    const res = await fetch(`/api/photos?job_id=${jobId}`)
    setLogPhotos(res.ok ? await res.json() : [])
  }

  const picked = new Set(photos.filter(p => p.source === 'log_photo').map(p => p.log_photo_id))
  function toggleLog(p: LogPhoto) {
    if (picked.has(p.id)) setPhotos(list => list.filter(x => x.log_photo_id !== p.id))
    else if (p.url) setPhotos(list => [...list, { source: 'log_photo', storage_path: null, log_photo_id: p.id, url: p.url! }])
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center" role="dialog" aria-label={item ? 'Edit update' : 'New update'}>
      <div className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-gray-900">{item ? 'Edit update' : 'New update for the customer'}</h4>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700" aria-label="Close"><X size={18} /></button>
        </div>
        <textarea
          value={body}
          onChange={e => setBody(e.target.value)}
          rows={5}
          placeholder="What happened on the project this week?"
          className="w-full rounded-lg border border-gray-200 px-3 py-2 text-base outline-none focus:border-[#0f2a4a]"
        />
        {photos.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {photos.map((p, i) => (
              <div key={`${p.storage_path ?? p.log_photo_id}-${i}`} className="relative aspect-square rounded-lg overflow-hidden bg-gray-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" className="h-full w-full object-cover" />
                <button onClick={() => setPhotos(list => list.filter((_, j) => j !== i))} className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white" aria-label="Remove photo"><X size={12} /></button>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={e => upload(e.target.files)} />
          <button onClick={() => fileRef.current?.click()} disabled={uploading} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Upload photos
          </button>
          <button onClick={openPicker} disabled={!jobId} title={jobId ? undefined : 'Daily Log photos can be picked once this lead has a job'} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            <Camera size={14} /> Pick from Daily Logs
          </button>
        </div>
        {uploadError && <p className="text-xs text-red-600">{uploadError}</p>}
        {picking && (
          <div className="rounded-lg border border-gray-200 p-2">
            <p className="text-xs text-gray-500 mb-2">Only the photos you tick reach the customer.</p>
            {!logPhotos ? (
              <p className="text-xs text-gray-400 flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> Loading photos…</p>
            ) : logPhotos.length === 0 ? (
              <p className="text-xs text-gray-400">No Daily Log photos on this job yet.</p>
            ) : (
              <div className="grid grid-cols-4 gap-1.5 max-h-64 overflow-y-auto">
                {logPhotos.filter(p => p.url).map(p => (
                  <button key={p.id} onClick={() => toggleLog(p)} className={`relative aspect-square rounded overflow-hidden ring-2 ${picked.has(p.id) ? 'ring-[#c9a84c]' : 'ring-transparent'}`} data-testid="log-photo-option">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url!} alt={p.caption ?? ''} loading="lazy" className="h-full w-full object-cover" />
                    {picked.has(p.id) && <span className="absolute top-1 right-1 rounded-full bg-[#c9a84c] p-0.5 text-white"><Check size={11} /></span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
          <button
            disabled={saving || uploading || (!body.trim() && photos.length === 0)}
            onClick={() => onSave(body.trim(), photos.map(p => ({ source: p.source, storage_path: p.storage_path, log_photo_id: p.log_photo_id })))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f2a4a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#17375f] disabled:opacity-50"
          >
            {saving && <Loader2 size={14} className="animate-spin" />} {item ? 'Save update' : 'Post update'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function EmailPrompt({ pageId, draft, enabled, link, onDone }: { pageId: string; draft: EmailDraft; enabled: boolean; link: string; onDone: () => void }) {
  const [to, setTo] = useState(draft.to)
  const [subject, setSubject] = useState(draft.subject)
  const [body, setBody] = useState(draft.body)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  async function copy(what: 'link' | 'message') {
    await navigator.clipboard.writeText(what === 'link' ? link : body)
    setCopied(what)
    setTimeout(() => setCopied(null), 1800)
  }

  async function send() {
    setSending(true)
    setError(null)
    const res = await fetch(`/api/customer-pages/${pageId}/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, subject, body }),
    })
    const j = await res.json().catch(() => ({}))
    setSending(false)
    if (!res.ok) return setError(j.error ?? 'The email was not sent')
    onDone()
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center" role="dialog" aria-label="Email the customer?">
      <div className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-gray-900 flex items-center gap-2"><Mail size={16} /> Email the customer?</h4>
          <button onClick={onDone} className="text-gray-400 hover:text-gray-700" aria-label="Close"><X size={18} /></button>
        </div>
        {!enabled && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            BuildOS can’t send email yet (it needs Microsoft’s Mail.Send permission). Copy the message or the link and send it yourself.
          </p>
        )}
        <label className="block text-xs font-medium text-gray-500">To
          <input value={to} onChange={e => setTo(e.target.value)} placeholder="customer@email.com" className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-base text-gray-800" />
        </label>
        <label className="block text-xs font-medium text-gray-500">Subject
          <input value={subject} onChange={e => setSubject(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-base text-gray-800" />
        </label>
        <label className="block text-xs font-medium text-gray-500">Message
          <textarea value={body} onChange={e => setBody(e.target.value)} rows={8} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-base text-gray-800" />
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button onClick={onDone} className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-50">Not now</button>
          <button onClick={() => copy('message')} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
            {copied === 'message' ? <Check size={14} /> : <Copy size={14} />} Copy message
          </button>
          <button onClick={() => copy('link')} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
            {copied === 'link' ? <Check size={14} /> : <Link2 size={14} />} Copy link
          </button>
          {enabled && (
            <button onClick={send} disabled={sending} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f2a4a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#17375f] disabled:opacity-50">
              {sending ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />} Send email
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
