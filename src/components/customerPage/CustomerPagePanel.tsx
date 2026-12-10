'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Calculator, Camera, Check, CheckCircle2, ClipboardPen, Copy, ExternalLink, Eye, EyeOff, FileSignature, FileText, Link2, Link2Off,
  Loader2, Mail, Megaphone, Pencil, Plus, RefreshCw, Trash2, Upload, X,
} from 'lucide-react'

// The office side of the Customer Page: exactly what the Homeowner sees, with Show / Hide /
// Remove / Add, the chosen option, Updates, the link, and "Email the customer?" after every
// change. Same panel on the Lead and on the Job (see docs/specs/customer-page.md).

interface UpdatePhoto { id?: string; source: 'upload' | 'log_photo'; storage_path: string | null; log_photo_id: string | null; url: string }
interface Item {
  id: string
  kind: 'proposal' | 'contract' | 'update' | 'change_order' | 'estimate'
  shown: boolean
  ref_id: string
  label: string
  detail: string | null
  chosen: boolean
  preview: string | null
  update?: { id: string; body: string; photos: UpdatePhoto[] } | null
}
interface State {
  id: string
  job_id: string | null
  link: string
  path: string
  link_enabled: boolean
  view_count: number
  last_viewed_at: string | null
  customer: { email: string; name: string }
  email_enabled: boolean
  items: Item[]
  addable: {
    proposals: { id: string; name: string; ready: boolean }[]
    contracts: { id: string; label: string; status: string }[]
    change_orders: { id: string; label: string; status: string }[]
    estimates?: { id: string; label: string; status: string }[]
  }
  has_job: boolean
  emails: { id: string; to_address: string; subject: string; status: string; error: string | null; sent_at: string }[]
}
interface EmailDraft { to: string; subject: string; body: string }

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })

const KIND_ICON = { proposal: FileText, contract: FileSignature, update: Megaphone, change_order: ClipboardPen, estimate: Calculator }

/** On a Lead pass leadId; on a Job pass jobId (the Job's Lead's page when it has one, else its own). */
export function CustomerPagePanel({ leadId, jobId, canEdit }: { leadId?: string; jobId?: string; canEdit: boolean }) {
  const source = jobId ? `/api/jobs/${jobId}/customer-page` : `/api/leads/${leadId}/customer-page`
  const [state, setState] = useState<State | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [email, setEmail] = useState<EmailDraft | null>(null)
  const [editing, setEditing] = useState<Item | 'new' | null>(null)
  const [adding, setAdding] = useState(false)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch(source)
    const j = await res.json().catch(() => ({}))
    if (!res.ok) return setError(j.error ?? 'Could not load the Customer Page')
    setState(j)
  }, [source])
  useEffect(() => { void load() }, [load])

  async function act(key: string, body: Record<string, unknown>, confirmText?: string) {
    if (!state) return false
    if (confirmText && !window.confirm(confirmText)) return false
    setBusy(key)
    setError(null)
    try {
      const res = await fetch(`/api/customer-pages/${state.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error ?? 'That change could not be made')
      setState(j.state)
      if (j.email) setEmail(j.email)
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That change could not be made')
      return false
    } finally {
      setBusy(null)
    }
  }

  async function copyLink() {
    if (!state) return
    await navigator.clipboard.writeText(state.link)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  if (!state) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-4 text-sm text-gray-500">
        {error ?? <span className="inline-flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading Customer Page…</span>}
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden" data-testid="customer-page-panel">
      <div className="px-4 py-3 border-b border-gray-100 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2"><Link2 size={16} className="text-[#0f2a4a]" /> Customer Page</h3>
          <span className="text-xs text-gray-500">
            {state.view_count > 0 && state.last_viewed_at
              ? `Opened ${state.view_count}× · last ${when(state.last_viewed_at)}`
              : 'Not opened by the customer yet'}
          </span>
        </div>
        {state.link_enabled ? (
          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 min-w-0 truncate rounded bg-gray-50 border border-gray-200 px-2 py-1.5 text-xs text-gray-600">{state.link}</code>
            <button onClick={copyLink} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy link'}
            </button>
            <a href={state.path} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
              <ExternalLink size={13} /> Preview
            </a>
          </div>
        ) : (
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">The link is turned off. The customer can’t open the page.</p>
        )}
        {canEdit && (
          <div className="flex flex-wrap gap-3 text-xs">
            {state.link_enabled ? (
              <button onClick={() => act('link', { action: 'link_disable' }, 'Turn the link off? The customer won’t be able to open the page until you turn it back on.')} className="inline-flex items-center gap-1 text-gray-500 hover:text-red-700">
                <Link2Off size={12} /> Turn link off
              </button>
            ) : (
              <button onClick={() => act('link', { action: 'link_enable' })} className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-900">
                <Link2 size={12} /> Turn link back on
              </button>
            )}
            <button onClick={() => act('link', { action: 'link_replace' }, 'Make a new link? The old link (and any old proposal links) will stop working for the customer.')} className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-900">
              <RefreshCw size={12} /> Make a new link
            </button>
          </div>
        )}
      </div>

      {error && <p className="mx-4 mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      <div className="divide-y divide-gray-100">
        {state.items.length === 0 && (
          <p className="px-4 py-6 text-sm text-gray-500 text-center">Nothing is on the page yet. Add a proposal, the contract or an update.</p>
        )}
        {state.items.map(item => {
          const Icon = KIND_ICON[item.kind]
          return (
            <div key={item.id} className="px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center" data-testid={`cp-item-${item.label}`}>
              <div className="flex items-start gap-2 flex-1 min-w-0">
                <Icon size={16} className={item.shown ? 'text-[#0f2a4a] mt-0.5 shrink-0' : 'text-gray-300 mt-0.5 shrink-0'} />
                <div className="min-w-0">
                  <p className={`text-sm font-medium ${item.shown ? 'text-gray-900' : 'text-gray-400'}`}>
                    {item.label}
                    {item.chosen && <span className="ml-2 inline-flex items-center gap-0.5 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-700"><CheckCircle2 size={11} /> Chosen</span>}
                  </p>
                  {item.detail && <p className="text-xs text-gray-500 truncate">{item.detail}</p>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${item.shown ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-500'}`}>
                  {item.shown ? 'Shown' : 'Hidden'}
                </span>
                {item.preview && (
                  <a href={item.preview} target="_blank" rel="noopener noreferrer" className="p-1.5 text-gray-400 hover:text-gray-700" title="Preview"><ExternalLink size={14} /></a>
                )}
                {canEdit && (
                  <>
                    {item.kind === 'proposal' && (
                      <button
                        disabled={busy !== null}
                        onClick={() => act(`choose-${item.id}`, { action: 'choose', proposal_page_id: item.chosen ? null : item.ref_id })}
                        className="rounded-lg border border-gray-200 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      >
                        {item.chosen ? 'Unmark chosen' : 'Mark chosen'}
                      </button>
                    )}
                    {item.kind === 'update' && item.update && (
                      <button onClick={() => setEditing(item)} className="p-1.5 text-gray-400 hover:text-gray-700" title="Edit update"><Pencil size={14} /></button>
                    )}
                    <button
                      disabled={busy !== null}
                      onClick={() => act(`vis-${item.id}`, { action: item.shown ? 'hide' : 'show', item_id: item.id })}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold disabled:opacity-50 ${item.shown ? 'border border-gray-200 text-gray-700 hover:bg-gray-50' : 'bg-[#0f2a4a] text-white hover:bg-[#17375f]'}`}
                    >
                      {busy === `vis-${item.id}` ? <Loader2 size={12} className="animate-spin" /> : item.shown ? <EyeOff size={12} /> : <Eye size={12} />}
                      {item.shown ? 'Hide' : 'Show'}
                    </button>
                    <button
                      disabled={busy !== null}
                      onClick={() => act(`rm-${item.id}`, { action: 'remove', item_id: item.id },
                        item.kind === 'update' ? 'Delete this update? It will be gone for good.' : `Take "${item.label}" off the page? Nothing else is deleted.`)}
                      className="p-1.5 text-gray-400 hover:text-red-600 disabled:opacity-50" title="Remove from page"
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {canEdit && (
        <div className="px-4 py-3 border-t border-gray-100">
          {adding ? (
            <AddMenu state={state} busy={busy} onClose={() => setAdding(false)} onAdd={async body => { if (await act('add', body)) setAdding(false) }} onNewUpdate={() => { setAdding(false); setEditing('new') }} />
          ) : (
            <button onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0f2a4a] hover:underline">
              <Plus size={15} /> Add to page
            </button>
          )}
        </div>
      )}

      {state.emails.length > 0 && (
        <details className="px-4 py-2 border-t border-gray-100 text-xs text-gray-500">
          <summary className="cursor-pointer py-1">Emails to the customer ({state.emails.length})</summary>
          <ul className="space-y-1 pb-2">
            {state.emails.map(e => (
              <li key={e.id}>{when(e.sent_at)} · {e.subject} → {e.to_address} {e.status === 'failed' && <span className="text-red-600">(failed: {e.error})</span>}</li>
            ))}
          </ul>
        </details>
      )}

      {editing && (
        <UpdateEditor
          pageId={state.id}
          jobId={state.job_id}
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (body, photos) => {
            const ok = await act('update', editing === 'new'
              ? { action: 'add_update', body, photos }
              : { action: 'edit_update', update_id: editing.update!.id, body, photos })
            if (ok) setEditing(null)
            return ok
          }}
          saving={busy === 'update'}
          error={error}
        />
      )}

      {email && <EmailPrompt pageId={state.id} draft={email} enabled={state.email_enabled} link={state.link} onDone={() => { setEmail(null); void load() }} />}
    </div>
  )
}

function AddMenu({ state, busy, onClose, onAdd, onNewUpdate }: {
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

function UpdateEditor({ pageId, jobId, item, onClose, onSave, saving, error }: {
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

function EmailPrompt({ pageId, draft, enabled, link, onDone }: { pageId: string; draft: EmailDraft; enabled: boolean; link: string; onDone: () => void }) {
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
