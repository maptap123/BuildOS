'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ExternalLink, Eye, Link2, Loader2, MessageSquare, Pencil, Plus, Presentation, Trash2, Upload, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

// Proposal pages on a lead. August writes the brief and attaches media here; Claude builds
// the actual page (HTML) from it on request, and August publishes the link for the customer.

interface Asset {
  id: string
  storage_path: string
  file_name: string
  mime_type: string | null
  url: string
}
interface PageRow {
  id: string
  name: string
  brief: string | null
  price_mode: 'none' | 'ballpark' | 'estimate'
  price_note: string | null
  estimate_id: string | null
  status: 'brief' | 'built' | 'published'
  public_token: string
  view_count: number
  last_viewed_at: string | null
  has_html: boolean
  comment_count: number
  open_comment_count: number
  assets: Asset[]
}
interface EstimateOpt { id: string; title: string | null; version: number; status: string }

const STATUS_LABEL: Record<PageRow['status'], { text: string; cls: string }> = {
  brief: { text: 'Waiting to be built', cls: 'bg-gray-100 text-gray-600' },
  built: { text: 'Built · not sent', cls: 'bg-yellow-100 text-yellow-700' },
  published: { text: 'Published', cls: 'bg-green-100 text-green-700' },
}

async function readError(res: Response, fallback: string) {
  try { return (await res.json()).error || fallback } catch { return fallback }
}

export function ProposalPagesCard({ leadId, canEdit }: { leadId: string; canEdit: boolean }) {
  const [pages, setPages] = useState<PageRow[] | null>(null)
  const [estimates, setEstimates] = useState<EstimateOpt[]>([])
  const [editing, setEditing] = useState<PageRow | 'new' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await fetch(`/api/leads/${leadId}/proposal-pages`)
    if (!res.ok) return setError(await readError(res, 'Failed to load proposal pages'))
    const j = await res.json()
    setPages(j.pages)
    setEstimates(j.estimates)
  }, [leadId])

  useEffect(() => { void load() }, [load])

  const linkFor = (p: PageRow) => `${window.location.origin}/p/${p.public_token}`

  async function copyLink(p: PageRow) {
    await navigator.clipboard.writeText(linkFor(p))
    setCopied(p.id)
    setTimeout(() => setCopied(c => (c === p.id ? null : c)), 1800)
  }

  async function setStatus(p: PageRow, status: 'published' | 'built') {
    setError(null)
    const res = await fetch(`/api/proposal-pages/${p.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
    })
    if (!res.ok) return setError(await readError(res, 'Failed to update page'))
    await load()
  }

  async function remove(p: PageRow) {
    if (!confirm(`Delete “${p.name}”? Its media and comments are deleted too.`)) return
    const res = await fetch(`/api/proposal-pages/${p.id}`, { method: 'DELETE' })
    if (!res.ok) return setError(await readError(res, 'Failed to delete page'))
    await load()
  }

  return (
    <div className="bg-white border border-border rounded-xl p-4 md:p-5">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wide flex items-center gap-1.5">
          <Presentation size={13} />
          Proposal pages{pages?.length ? ` (${pages.length})` : ''}
        </h2>
        {canEdit && (
          <button onClick={() => setEditing('new')} className="flex items-center gap-1 text-xs font-medium text-gold-700 hover:underline">
            <Plus size={13} /> New page
          </button>
        )}
      </div>

      {error && <p className="text-sm text-red-600 mb-2">{error}</p>}

      {pages === null ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : pages.length === 0 ? (
        <p className="text-sm text-gray-400 italic">
          No proposal pages yet. Add your photos, videos and notes, then ask Claude to build the page.
        </p>
      ) : (
        <div className="space-y-3">
          {pages.map(p => {
            const s = STATUS_LABEL[p.status]
            return (
              <div key={p.id} className="border border-border rounded-lg p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-navy-900 truncate">{p.name}</p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-gray-500">
                      <span className={`px-2 py-0.5 rounded-full font-medium ${s.cls}`}>{s.text}</span>
                      <span className="flex items-center gap-1"><Eye size={12} />{p.view_count} view{p.view_count === 1 ? '' : 's'}</span>
                      <span className={`flex items-center gap-1 ${p.open_comment_count ? 'text-gold-700 font-semibold' : ''}`}>
                        <MessageSquare size={12} />
                        {p.open_comment_count ? `${p.open_comment_count} open` : `${p.comment_count} comment${p.comment_count === 1 ? '' : 's'}`}
                      </span>
                      <span>{p.assets.length} file{p.assets.length === 1 ? '' : 's'}</span>
                    </div>
                  </div>
                </div>

                {p.status === 'brief' && (
                  <p className="text-xs text-gray-500 mt-2">
                    Ready for Claude. Say: <span className="font-mono">build proposal page “{p.name}”</span>
                  </p>
                )}

                <div className="flex flex-wrap gap-2 mt-3">
                  {p.has_html && (
                    <a
                      href={`/p/${p.public_token}`} target="_blank" rel="noopener noreferrer"
                      className="flex items-center gap-1 text-xs font-medium border border-gray-200 rounded-lg px-2.5 py-1.5 text-gray-700 hover:bg-gray-50"
                    >
                      <ExternalLink size={12} /> {p.status === 'published' ? 'Open' : 'Preview'}
                    </a>
                  )}
                  {p.status === 'published' && (
                    <button onClick={() => copyLink(p)} className="flex items-center gap-1 text-xs font-medium border border-gray-200 rounded-lg px-2.5 py-1.5 text-gray-700 hover:bg-gray-50">
                      <Link2 size={12} /> {copied === p.id ? 'Copied!' : 'Copy link'}
                    </button>
                  )}
                  {canEdit && p.status === 'built' && (
                    <button onClick={() => setStatus(p, 'published')} className="text-xs font-medium bg-navy-900 text-white rounded-lg px-2.5 py-1.5 hover:opacity-90">
                      Publish
                    </button>
                  )}
                  {canEdit && p.status === 'published' && (
                    <button onClick={() => setStatus(p, 'built')} className="text-xs font-medium border border-gray-200 rounded-lg px-2.5 py-1.5 text-gray-700 hover:bg-gray-50">
                      Unpublish
                    </button>
                  )}
                  {canEdit && (
                    <>
                      <button onClick={() => setEditing(p)} className="flex items-center gap-1 text-xs font-medium border border-gray-200 rounded-lg px-2.5 py-1.5 text-gray-700 hover:bg-gray-50">
                        <Pencil size={12} /> Edit
                      </button>
                      <button onClick={() => remove(p)} aria-label={`Delete ${p.name}`} className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 text-gray-400 hover:text-red-600">
                        <Trash2 size={12} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {editing && (
        <PageEditor
          leadId={leadId}
          page={editing === 'new' ? null : editing}
          estimates={estimates}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await load() }}
          onChanged={load}
        />
      )}
    </div>
  )
}

function PageEditor({
  leadId, page, estimates, onClose, onSaved, onChanged,
}: {
  leadId: string
  page: PageRow | null
  estimates: EstimateOpt[]
  onClose: () => void
  onSaved: () => void | Promise<void>
  onChanged: () => void | Promise<void>
}) {
  const [name, setName] = useState(page?.name ?? '')
  const [brief, setBrief] = useState(page?.brief ?? '')
  const [priceMode, setPriceMode] = useState<PageRow['price_mode']>(page?.price_mode ?? 'none')
  const [priceNote, setPriceNote] = useState(page?.price_note ?? '')
  const [estimateId, setEstimateId] = useState(page?.estimate_id ?? '')
  const [assets, setAssets] = useState<Asset[]>(page?.assets ?? [])
  const [queued, setQueued] = useState<File[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  async function uploadTo(pageId: string, files: File[]): Promise<Asset[]> {
    const supabase = createClient()
    const saved: Asset[] = []
    for (const file of files) {
      setBusy(`Uploading ${file.name}…`)
      const meta = { file_name: file.name, mime_type: file.type || null, size_bytes: file.size }
      const post = (extra: object) => fetch(`/api/proposal-pages/${pageId}/assets`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...meta, ...extra }),
      })
      const signRes = await post({ step: 'sign' })
      if (!signRes.ok) throw new Error(await readError(signRes, `Couldn't upload ${file.name}`))
      const { path, token } = await signRes.json()
      const { error: upErr } = await supabase.storage
        .from('proposal-assets')
        .uploadToSignedUrl(path, token, file, { contentType: file.type || undefined })
      if (upErr) throw new Error(`Couldn't upload ${file.name}: ${upErr.message}`)
      const regRes = await post({ step: 'register', path })
      if (!regRes.ok) throw new Error(await readError(regRes, `Couldn't save ${file.name}`))
      saved.push(await regRes.json())
    }
    return saved
  }

  async function addFiles(list: FileList | null) {
    if (!list?.length) return
    const files = Array.from(list)
    if (fileInput.current) fileInput.current.value = ''
    if (!page) return setQueued(q => [...q, ...files])
    setError(null)
    try {
      const saved = await uploadTo(page.id, files)
      setAssets(a => [...a, ...saved])
      await onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed')
    }
    setBusy(null)
  }

  async function removeAsset(a: Asset) {
    if (!page) return
    const res = await fetch(`/api/proposal-pages/${page.id}/assets?assetId=${a.id}`, { method: 'DELETE' })
    if (!res.ok) return setError(await readError(res, 'Failed to delete file'))
    setAssets(list => list.filter(x => x.id !== a.id))
    await onChanged()
  }

  async function save() {
    if (!name.trim()) return setError('Give the page a name.')
    setError(null)
    setBusy('Saving…')
    try {
      const payload = {
        name, brief, price_mode: priceMode, price_note: priceNote,
        estimate_id: priceMode === 'estimate' ? estimateId || null : null,
      }
      let pageId = page?.id
      if (page) {
        const res = await fetch(`/api/proposal-pages/${page.id}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
        })
        if (!res.ok) throw new Error(await readError(res, 'Failed to save'))
      } else {
        const res = await fetch(`/api/leads/${leadId}/proposal-pages`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
        })
        if (!res.ok) throw new Error(await readError(res, 'Failed to create'))
        pageId = (await res.json()).id
      }
      if (pageId && queued.length) await uploadTo(pageId, queued)
      await onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save')
      setBusy(null)
    }
  }

  const input = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm text-navy-900 focus:outline-none focus:border-gold-400'
  const label = 'block text-xs font-semibold text-gray-500 mb-1'

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end md:items-center justify-center p-0 md:p-4" onClick={onClose}>
      <div className="bg-white w-full md:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-2xl md:rounded-2xl p-4 md:p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-navy-900">{page ? 'Edit proposal page' : 'New proposal page'}</h3>
          <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        <div className="space-y-4">
          <div>
            <label className={label}>Page name</label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="Option 1: Full kitchen remodel" className={input} />
          </div>

          <div>
            <label className={label}>Tell Claude about this page</label>
            <textarea
              value={brief} onChange={e => setBrief(e.target.value)} rows={6}
              placeholder="The pitch, the vibe, what to emphasize, what the customer cares about, anything to leave out…"
              className={input}
            />
          </div>

          <div>
            <label className={label}>Photos & videos</label>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-2">
              {assets.map(a => (
                <div key={a.id} className="relative aspect-square rounded-lg overflow-hidden bg-gray-100 border border-border">
                  {a.mime_type?.startsWith('video/')
                    ? <video src={a.url} className="w-full h-full object-cover" muted />
                    // eslint-disable-next-line @next/next/no-img-element
                    : <img src={a.url} alt={a.file_name} className="w-full h-full object-cover" />}
                  <button onClick={() => removeAsset(a)} aria-label={`Delete ${a.file_name}`} className="absolute top-1 right-1 bg-black/55 hover:bg-black/75 text-white rounded-full p-1">
                    <X size={12} />
                  </button>
                </div>
              ))}
              {queued.map((f, i) => (
                <div key={i} className="relative aspect-square rounded-lg bg-gray-50 border border-dashed border-gray-300 flex items-center justify-center p-1 text-[10px] text-gray-500 text-center break-all">
                  {f.name}
                  <button onClick={() => setQueued(q => q.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`} className="absolute top-1 right-1 bg-black/55 text-white rounded-full p-1">
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button" onClick={() => fileInput.current?.click()} disabled={!!busy}
              className="flex items-center gap-1.5 text-xs font-medium border border-gray-200 rounded-lg px-3 py-2 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              <Upload size={13} /> Add photos / videos
            </button>
            <input ref={fileInput} type="file" accept="image/*,video/*" multiple hidden onChange={e => addFiles(e.target.files)} />
          </div>

          <div>
            <label className={label}>Pricing on this page</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {([['none', 'No price'], ['ballpark', 'Ballpark range'], ['estimate', 'Estimate']] as const).map(([v, t]) => (
                <button
                  key={v} type="button" onClick={() => setPriceMode(v)}
                  className={`text-xs font-medium rounded-lg border px-3 py-1.5 ${priceMode === v ? 'bg-navy-900 text-white border-navy-900' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}
                >
                  {t}
                </button>
              ))}
            </div>
            {priceMode === 'ballpark' && (
              <input value={priceNote} onChange={e => setPriceNote(e.target.value)} placeholder="e.g. $85,000 – $105,000" className={input} />
            )}
            {priceMode === 'estimate' && (
              <div className="space-y-2">
                <select value={estimateId} onChange={e => setEstimateId(e.target.value)} className={input}>
                  <option value="">Choose an estimate…</option>
                  {estimates.map(e => (
                    <option key={e.id} value={e.id}>{e.title || 'Estimate'} · v{e.version} · {e.status}</option>
                  ))}
                </select>
                <input value={priceNote} onChange={e => setPriceNote(e.target.value)} placeholder="How to show it (total only, by phase, etc.)" className={input} />
              </div>
            )}
          </div>
        </div>

        {error && <p className="text-sm text-red-600 mt-3">{error}</p>}

        <div className="flex items-center justify-end gap-2 mt-5">
          {busy && <span className="flex items-center gap-1.5 text-xs text-gray-500 mr-auto"><Loader2 size={13} className="animate-spin" />{busy}</span>}
          <button onClick={onClose} className="text-sm font-medium px-4 py-2 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50">Cancel</button>
          <button onClick={save} disabled={!!busy} className="text-sm font-medium px-4 py-2 rounded-lg bg-navy-900 text-white hover:opacity-90 disabled:opacity-50">
            {page ? 'Save' : 'Create'}
          </button>
        </div>
      </div>
    </div>
  )
}
