'use client'

import { useEffect, useRef, useState } from 'react'
import { Camera, Check, ChevronLeft, FileText, Folder, Loader2, Upload, X } from 'lucide-react'
import type { CustomerPageHandle } from '../useCustomerPage'

// The builder's "Add photos" and "Add files" (issue #18). Photos come from the Job's Daily Logs
// or are uploaded; files come from the Job's folder (floor plans, PDFs, spec sheets). Only what
// the office ticks goes on the page, and it stays hidden unless "Show to the Client now" is ticked.

interface LogPhoto { id: string; url: string | null; caption: string | null }
interface FolderEntry { id: string; name: string; isFolder: boolean; size: number | null }
type Pick = { key: string; label: string; thumb?: string; body: Record<string, unknown> }

const kb = (n: number | null) => n == null ? '' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1024 * 1024)).toFixed(1)} MB`

export function MediaPicker({ kind, page, pageId, jobId, firstName, onClose, onAdded }: {
  kind: 'photo' | 'file'
  page: CustomerPageHandle
  pageId: string
  jobId: string | null
  firstName: string
  onClose: () => void
  onAdded: () => void
}) {
  const [picked, setPicked] = useState<Pick[]>([])
  const [showNow, setShowNow] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggle = (p: Pick) => setPicked(list => list.some(x => x.key === p.key) ? list.filter(x => x.key !== p.key) : [...list, p])
  const isPicked = (key: string) => picked.some(x => x.key === key)

  async function add() {
    setSaving(true)
    setError(null)
    let failed = 0
    for (const p of picked) {
      if (!(await page.act(`media-${p.key}`, { ...p.body, shown: showNow }))) failed++
    }
    setSaving(false)
    if (failed) return setError(`${failed} of ${picked.length} could not be added.`)
    onAdded()
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-label={kind === 'photo' ? 'Add photos' : 'Add files'}>
      <div className="bg-white w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl p-5 space-y-3 text-[#091b37]">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-lg">{kind === 'photo' ? `Add photos for ${firstName}` : `Add files from the job folder`}</h4>
          <button type="button" onClick={onClose} className="text-[#465462] hover:text-[#091b37]" aria-label="Close"><X size={18} /></button>
        </div>
        <p className="text-sm text-[#465462]">
          {kind === 'photo'
            ? `Only the photos you tick go on the page. Nothing else in the Daily Logs reaches ${firstName}.`
            : `Floor plans, PDFs, spec sheets. Only the files you tick go on the page; ${firstName} can open or download them on the Documents tab.`}
        </p>

        {kind === 'photo'
          ? <PhotoChoices pageId={pageId} jobId={jobId} isPicked={isPicked} toggle={toggle} />
          : <FileChoices pageId={pageId} isPicked={isPicked} toggle={toggle} />}

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showNow} onChange={e => setShowNow(e.target.checked)} className="w-4 h-4 accent-[#091b37]" />
          Show to {firstName} now (otherwise they start hidden)
        </label>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-[#465462] hover:bg-[#f2f4f7]">Cancel</button>
          <button
            type="button"
            disabled={saving || picked.length === 0}
            onClick={add}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#f2b900] px-4 py-2 text-sm font-bold text-[#091b37] disabled:opacity-50"
            data-testid="media-picker-add"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            Add {picked.length || ''} {kind === 'photo' ? (picked.length === 1 ? 'photo' : 'photos') : (picked.length === 1 ? 'file' : 'files')}
          </button>
        </div>
      </div>
    </div>
  )
}

function PhotoChoices({ pageId, jobId, isPicked, toggle }: { pageId: string; jobId: string | null; isPicked: (k: string) => boolean; toggle: (p: Pick) => void }) {
  const [logPhotos, setLogPhotos] = useState<LogPhoto[] | null>(null)
  const [uploads, setUploads] = useState<Pick[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!jobId) return
    let live = true
    fetch(`/api/photos?job_id=${jobId}`).then(r => r.ok ? r.json() : []).then(j => { if (live) setLogPhotos(j) }).catch(() => live && setLogPhotos([]))
    return () => { live = false }
  }, [jobId])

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
      const p: Pick = { key: `up-${j.storage_path}`, label: file.name, thumb: URL.createObjectURL(file), body: { action: 'add_photo', source: 'upload', storage_path: j.storage_path } }
      setUploads(list => [...list, p])
      toggle(p)
    }
    setUploading(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const tile = (p: Pick) => (
    <button key={p.key} type="button" onClick={() => toggle(p)} className={`relative aspect-square rounded-lg overflow-hidden ring-2 ${isPicked(p.key) ? 'ring-[#f2b900]' : 'ring-transparent'}`} data-testid="media-photo-option">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p.thumb} alt={p.label} loading="lazy" className="h-full w-full object-cover" />
      {isPicked(p.key) && <span className="absolute top-1 right-1 rounded-full bg-[#f2b900] p-0.5 text-[#091b37]"><Check size={12} /></span>}
    </button>
  )

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={e => upload(e.target.files)} />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="inline-flex items-center gap-1.5 rounded-lg border border-[#c3cad6] px-3 py-2 text-sm hover:bg-[#f2f4f7] disabled:opacity-50">
          {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Upload photos
        </button>
        {uploadError && <span className="text-xs text-red-700">{uploadError}</span>}
      </div>
      {uploads.length > 0 && <div className="grid grid-cols-5 gap-1.5">{uploads.map(tile)}</div>}
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#465462]"><Camera size={13} /> From the Daily Logs</p>
      {!jobId ? (
        <p className="text-sm text-[#465462]">Daily Log photos can be picked once this lead has a job.</p>
      ) : !logPhotos ? (
        <p className="text-sm text-[#465462] flex items-center gap-1"><Loader2 size={13} className="animate-spin" /> Loading photos…</p>
      ) : logPhotos.filter(p => p.url).length === 0 ? (
        <p className="text-sm text-[#465462]">No Daily Log photos on this job yet.</p>
      ) : (
        <div className="grid grid-cols-5 gap-1.5 max-h-72 overflow-y-auto">
          {logPhotos.filter(p => p.url).map(p => tile({
            key: `lp-${p.id}`, label: p.caption ?? 'Daily Log photo', thumb: p.url!,
            body: { action: 'add_photo', source: 'log_photo', log_photo_id: p.id, ...(p.caption ? { caption: p.caption } : {}) },
          }))}
        </div>
      )}
    </div>
  )
}

function FileChoices({ pageId, isPicked, toggle }: { pageId: string; isPicked: (k: string) => boolean; toggle: (p: Pick) => void }) {
  const [trail, setTrail] = useState<{ id: string | null; name: string }[]>([{ id: null, name: 'Job folder' }])
  const [listing, setListing] = useState<{ linked: boolean; files: FolderEntry[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const here = trail[trail.length - 1]

  useEffect(() => {
    let live = true
    setListing(null)
    setError(null)
    fetch(`/api/customer-pages/${pageId}/folder${here.id ? `?folder=${encodeURIComponent(here.id)}` : ''}`)
      .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? 'Could not open the folder'); return j })
      .then(j => { if (live) setListing(j) })
      .catch(e => { if (live) setError(e instanceof Error ? e.message : 'Could not open the folder') })
    return () => { live = false }
  }, [pageId, here.id])

  return (
    <div className="rounded-lg border border-[#dde2ea]">
      <div className="flex items-center gap-1 border-b border-[#dde2ea] px-3 py-2 text-sm">
        {trail.length > 1 && (
          <button type="button" onClick={() => setTrail(t => t.slice(0, -1))} className="inline-flex items-center text-[#465462] hover:text-[#091b37]" aria-label="Back">
            <ChevronLeft size={16} />
          </button>
        )}
        <span className="truncate font-medium">{trail.map(t => t.name).join(' / ')}</span>
      </div>
      <div className="max-h-80 overflow-y-auto">
        {error ? <p className="p-3 text-sm text-red-700">{error}</p>
          : !listing ? <p className="p-3 text-sm text-[#465462] flex items-center gap-1"><Loader2 size={13} className="animate-spin" /> Opening the folder…</p>
          : !listing.linked ? <p className="p-3 text-sm text-[#465462]">This job has no folder linked yet.</p>
          : listing.files.length === 0 ? <p className="p-3 text-sm text-[#465462]">This folder is empty.</p>
          : listing.files.map(f => f.isFolder ? (
            <button key={f.id} type="button" onClick={() => setTrail(t => [...t, { id: f.id, name: f.name }])} className="flex w-full items-center gap-2 border-b border-[#eef0f3] px-3 py-2 text-left text-sm hover:bg-[#f2f4f7]">
              <Folder size={15} className="text-[#b08600] shrink-0" /> <span className="truncate">{f.name}</span>
            </button>
          ) : (
            <label key={f.id} className="flex w-full cursor-pointer items-center gap-2 border-b border-[#eef0f3] px-3 py-2 text-sm hover:bg-[#f2f4f7]" data-testid="media-file-option">
              <input
                type="checkbox"
                checked={isPicked(`sp-${f.id}`)}
                onChange={() => toggle({ key: `sp-${f.id}`, label: f.name, body: { action: 'add_file', drive_item_id: f.id } })}
                className="w-4 h-4 accent-[#091b37]"
              />
              <FileText size={15} className="text-[#465462] shrink-0" />
              <span className="flex-1 truncate">{f.name}</span>
              <span className="text-xs text-[#465462]">{kb(f.size)}</span>
            </label>
          ))}
      </div>
    </div>
  )
}
