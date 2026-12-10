'use client'

import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, FileText, GripVertical, Loader2, Plus, Save, Trash2, Upload } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { movePiece, newPiece, PIECE_LABEL, PIECE_TYPES, type Piece, type PieceType } from '@/lib/customerPages/proposalPieces'
import { isImage, type ProposalAssetRef } from '@/lib/customerPages/view'
import type { Item, State } from '../types'
import type { CustomerPageHandle } from '../useCustomerPage'
import { SortableList } from './SortableList'

// Builds a Proposal from pieces (issue #19, docs/adr/0003): add, edit, drag into order, remove,
// then Save. Media is the Proposal's own files (the proposal-assets upload the old Proposal
// pages used). The Estimate piece shows the Client layout and decides the Contract when chosen.

const card = 'bg-white rounded-xl px-[18px] py-4'
const pill = 'inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#c3cad6] bg-white text-[13px] font-medium hover:bg-[#f2f4f7] disabled:opacity-50'
const input = 'w-full rounded-lg border border-[#c3cad6] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#f2b900]'

async function readError(res: Response, fallback: string) {
  try { return (await res.json()).error || fallback } catch { return fallback }
}

/** Uploads files to a Proposal: signed upload to the public proposal-assets bucket, then registered. */
export async function uploadFiles(proposalId: string, files: File[]): Promise<ProposalAssetRef[]> {
  const supabase = createClient()
  const saved: ProposalAssetRef[] = []
  for (const file of files) {
    const meta = { file_name: file.name, mime_type: file.type || null, size_bytes: file.size }
    const post = (extra: object) => fetch(`/api/proposal-pages/${proposalId}/assets`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...meta, ...extra }),
    })
    const signRes = await post({ step: 'sign' })
    if (!signRes.ok) throw new Error(await readError(signRes, `Couldn’t upload ${file.name}`))
    const { path, token } = await signRes.json()
    const { error } = await supabase.storage.from('proposal-assets').uploadToSignedUrl(path, token, file, { contentType: file.type || undefined })
    if (error) throw new Error(`Couldn’t upload ${file.name}: ${error.message}`)
    const regRes = await post({ step: 'register', path })
    if (!regRes.ok) throw new Error(await readError(regRes, `Couldn’t save ${file.name}`))
    const a = await regRes.json()
    saved.push({ id: a.id, page_id: proposalId, url: a.url, mime_type: a.mime_type, caption: a.caption, file_name: a.file_name })
  }
  return saved
}

export function ProposalEditor({ page, state, item, firstName, canEdit }: {
  page: CustomerPageHandle
  state: State
  item: Item
  firstName: string
  canEdit: boolean
}) {
  const proposal = item.proposal!
  const [name, setName] = useState(proposal.name)
  const [pieces, setPieces] = useState<Piece[]>(proposal.pieces)
  const [dirty, setDirty] = useState(false)
  const [uploading, setUploading] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Files uploaded since the last load, so they show before the page reloads.
  const [extraFiles, setExtraFiles] = useState<ProposalAssetRef[]>([])
  const files = [...proposal.files, ...extraFiles.filter(f => !proposal.files.some(x => x.id === f.id))]
  const busy = page.busy !== null || uploading !== null

  // Always from the latest pieces: an upload finishes after an await, and text typed meanwhile must survive.
  const change = (next: (current: Piece[]) => Piece[]) => { setPieces(next); setDirty(true) }
  const patchPiece = (id: string, fields: (p: Piece) => Partial<Piece> | null) =>
    change(current => current.map(p => { const f = p.id === id ? fields(p) : null; return f ? { ...p, ...f } as Piece : p }))
  const patch = (id: string, fields: Partial<Piece>) => patchPiece(id, () => fields)
  const hasEstimate = pieces.some(p => p.type === 'estimate')

  async function save() {
    setError(null)
    const ok = await page.act(`save-proposal-${proposal.id}`, { action: 'save_proposal', proposal_page_id: proposal.id, name, pieces })
    if (ok) setDirty(false)
  }

  async function upload(pieceId: string, list: FileList | null, single: boolean) {
    if (!list?.length) return
    setError(null)
    try {
      setUploading(pieceId)
      const added = await uploadFiles(proposal.id, Array.from(list))
      setExtraFiles(f => [...f, ...added])
      patchPiece(pieceId, piece => {
        if (piece.type === 'gallery' || piece.type === 'floor_plans') return { asset_ids: [...piece.asset_ids, ...added.map(a => a.id)] }
        if (piece.type === 'video' && single) return { asset_id: added[0].id }
        return null
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(null)
    }
  }

  return (
    <div className={`${card} flex flex-col gap-3`} data-testid="proposal-editor">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex-1 min-w-[200px]">
          <span className="block text-xs text-[#465462] mb-1">Name {firstName} sees (Option 1, Option 2…)</span>
          <input value={name} disabled={!canEdit} onChange={e => { setName(e.target.value); setDirty(true) }} className={input} maxLength={120} />
        </label>
        {canEdit && (
          <button
            type="button"
            disabled={!dirty || busy || !name.trim()}
            onClick={save}
            className="self-end inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#f2b900] text-[#091b37] text-sm font-bold disabled:opacity-50"
          >
            {page.busy === `save-proposal-${proposal.id}` ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {dirty ? 'Save Proposal' : 'Saved'}
          </button>
        )}
      </div>
      {dirty && <p className="text-xs text-[#5c4600]">Unsaved changes. {firstName} sees the Proposal as it was last saved.</p>}
      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      {!hasEstimate && <p className="text-xs text-[#465462]">Add an Estimate piece: when {firstName} chooses this Proposal, its Estimate is the one the Contract comes from.</p>}

      <SortableList
        items={pieces}
        enabled={canEdit && !busy}
        onMove={(id, to) => change(current => movePiece(current, id, to))}
        className="flex flex-col gap-2.5"
      >
        {(p, n, d) => (
          <div className={`rounded-xl border border-[#dde2ea] bg-[#f9fafb] p-3 flex flex-col gap-2 ${d.over ? 'ring-2 ring-[#f2b900]' : ''} ${d.dragging ? 'opacity-50' : ''}`} data-testid="proposal-piece">
            <div className="flex items-center gap-2">
              {canEdit && <GripVertical size={16} className="text-[#8a94a3] shrink-0" aria-hidden />}
              <b className="text-sm flex-1">{PIECE_LABEL[p.type]}</b>
              {canEdit && (
                <span className="flex gap-1">
                  <button type="button" aria-label="Move piece up" disabled={busy || n === 0} onClick={() => change(current => movePiece(current, p.id, n - 1))} className="w-7 h-7 rounded-full border border-[#c3cad6] flex items-center justify-center bg-white disabled:opacity-30"><ArrowUp size={12} /></button>
                  <button type="button" aria-label="Move piece down" disabled={busy || n === pieces.length - 1} onClick={() => change(current => movePiece(current, p.id, n + 1))} className="w-7 h-7 rounded-full border border-[#c3cad6] flex items-center justify-center bg-white disabled:opacity-30"><ArrowDown size={12} /></button>
                  <button type="button" aria-label="Remove piece" disabled={busy} onClick={() => change(current => current.filter(x => x.id !== p.id))} className="w-7 h-7 rounded-full border border-[#c3cad6] flex items-center justify-center bg-white text-red-700 disabled:opacity-30"><Trash2 size={12} /></button>
                </span>
              )}
            </div>
            <PieceFields
              piece={p}
              files={files}
              estimates={state.estimates ?? []}
              disabled={!canEdit}
              uploading={uploading === p.id}
              onPatch={fields => patch(p.id, fields)}
              onUpload={(list, single) => upload(p.id, list, single)}
            />
          </div>
        )}
      </SortableList>
      {pieces.length === 0 && <p className="text-sm text-[#465462]">No pieces yet. Add one below.</p>}

      {canEdit && (
        <div className="flex flex-col gap-2 pt-1">
          <span className="text-xs text-[#465462]">Add a piece</span>
          <div className="flex flex-wrap gap-2">
            {PIECE_TYPES.map((t: PieceType) => (
              <button
                key={t}
                type="button"
                disabled={busy || (t === 'estimate' && hasEstimate)}
                title={t === 'estimate' && hasEstimate ? 'A Proposal has one Estimate' : undefined}
                onClick={() => change(current => [...current, newPiece(t)])}
                className={pill}
              >
                <Plus size={13} /> {PIECE_LABEL[t].replace(' · no line prices', '')}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function PieceFields({ piece: p, files, estimates, disabled, uploading, onPatch, onUpload }: {
  piece: Piece
  files: ProposalAssetRef[]
  estimates: { id: string; label: string; status: string }[]
  disabled: boolean
  uploading: boolean
  onPatch: (fields: Partial<Piece>) => void
  onUpload: (list: FileList | null, single: boolean) => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const uploadButton = (accept: string, multiple: boolean) => !disabled && (
    <>
      <input ref={fileInput} type="file" accept={accept} multiple={multiple} className="hidden" onChange={e => { onUpload(e.target.files, !multiple); e.target.value = '' }} />
      <button type="button" disabled={uploading} onClick={() => fileInput.current?.click()} className={pill}>
        {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />} Upload
      </button>
    </>
  )
  const titleField = 'title' in p && (
    <input value={p.title} disabled={disabled} placeholder={p.type === 'intro' ? 'Title, e.g. A curbless shower and two vanities' : 'Heading (optional)'} onChange={e => onPatch({ title: e.target.value })} className={input} maxLength={200} />
  )

  switch (p.type) {
    case 'intro':
    case 'notes':
      return (
        <>
          {titleField}
          <textarea value={p.text} disabled={disabled} rows={p.type === 'intro' ? 4 : 3} placeholder={p.type === 'intro' ? 'A few sentences about the project' : 'Notes for the Client'} onChange={e => onPatch({ text: e.target.value })} className={input} />
        </>
      )
    case 'gallery':
    case 'floor_plans': {
      const pool = p.type === 'gallery' ? files.filter(f => isImage(f.mime_type, f.file_name)) : files.filter(f => !(f.mime_type ?? '').startsWith('video/'))
      const toggle = (id: string) => onPatch({ asset_ids: p.asset_ids.includes(id) ? p.asset_ids.filter(x => x !== id) : [...p.asset_ids, id] })
      return (
        <>
          {titleField}
          <div className="grid grid-cols-4 gap-2">
            {pool.map(f => {
              const on = p.asset_ids.includes(f.id)
              return (
                <button key={f.id} type="button" disabled={disabled} onClick={() => toggle(f.id)} title={f.file_name} aria-pressed={on} className={`relative aspect-square overflow-hidden rounded-lg border-2 ${on ? 'border-[#f2b900]' : 'border-transparent opacity-60'}`}>
                  {isImage(f.mime_type, f.file_name) && f.url
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={f.url} alt={f.file_name} className="h-full w-full object-cover" />
                    : <span className="flex h-full w-full flex-col items-center justify-center gap-1 bg-white p-1 text-[10px] text-[#465462]"><FileText size={18} /><span className="truncate w-full">{f.file_name}</span></span>}
                  {on && <span className="absolute right-1 top-1 rounded-full bg-[#f2b900] p-0.5"><Check size={10} /></span>}
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {uploadButton(p.type === 'gallery' ? 'image/*' : 'image/*,application/pdf', true)}
            <span className="text-xs text-[#465462]">{p.asset_ids.length} picked{pool.length ? ' · tap to pick or unpick' : ''}</span>
          </div>
        </>
      )
    }
    case 'video': {
      const videos = files.filter(f => (f.mime_type ?? '').startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(f.file_name))
      return (
        <>
          {titleField}
          <div className="flex flex-wrap items-center gap-2">
            <select value={p.asset_id ?? ''} disabled={disabled} onChange={e => onPatch({ asset_id: e.target.value || null })} className={`${input} flex-1 min-w-[180px]`}>
              <option value="">Pick a video…</option>
              {videos.map(v => <option key={v.id} value={v.id}>{v.file_name}</option>)}
            </select>
            {uploadButton('video/*', false)}
          </div>
        </>
      )
    }
    case 'estimate':
      return (
        <>
          <select value={p.estimate_id ?? ''} disabled={disabled} onChange={e => onPatch({ estimate_id: e.target.value || null })} className={input}>
            <option value="">Pick an Estimate…</option>
            {estimates.map(e => <option key={e.id} value={e.id}>{e.label} ({e.status})</option>)}
          </select>
          <p className="text-xs text-[#465462]">Shown with each line’s cost code, description, quantity and unit, and one total. Never line prices. Edit the lines in the Estimate Builder.</p>
        </>
      )
    case 'included': {
      const lines = (s: string) => s.split('\n').map(x => x.trimStart())
      return (
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-[#465462]">Included, one per line
            <textarea value={p.included.join('\n')} disabled={disabled} rows={4} onChange={e => onPatch({ included: lines(e.target.value) })} className={`${input} mt-1`} />
          </label>
          <label className="text-xs text-[#465462]">Not included, one per line
            <textarea value={p.not_included.join('\n')} disabled={disabled} rows={4} onChange={e => onPatch({ not_included: lines(e.target.value) })} className={`${input} mt-1`} />
          </label>
        </div>
      )
    }
  }
}
