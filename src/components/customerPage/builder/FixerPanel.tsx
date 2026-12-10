'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, Upload, X } from 'lucide-react'
import type { State } from '../types'
import type { CustomerPageHandle } from '../useCustomerPage'
import { uploadFiles } from './ProposalEditor'

// Draft with Fixer (issue #21): the builder's right side. The office drops in photos, renders
// and plans, picks an Estimate and writes a few sentences. BuildOS makes a hidden Proposal,
// uploads the files to it and queues Fixer (the worker hands it to the full Fixer, which can also use the job folder); Fixer lays out the
// pieces and the office edits the draft in the Proposal editor. Fixer never changes the Estimate.

type Request = { id: string; status: 'queued' | 'running' | 'completed' | 'failed'; progress: string; result: string | null; error: string | null }

const input = 'w-full rounded-lg border border-[#c3cad6] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#f2b900]'

async function readError(res: Response, fallback: string) {
  try { return (await res.json()).error || fallback } catch { return fallback }
}

export function FixerPanel({ page, state, canEdit, onOpen }: {
  page: CustomerPageHandle
  state: State
  canEdit: boolean
  onOpen: (itemId: string) => void
}) {
  const estimates = (state.estimates ?? []).filter(e => e.status !== 'voided')
  const [files, setFiles] = useState<File[]>([])
  const [estimateId, setEstimateId] = useState('')
  const [message, setMessage] = useState('')
  const [asked, setAsked] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const [draft, setDraft] = useState<{ proposalId: string; itemId: string } | null>(null)
  const [request, setRequest] = useState<Request | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const { load } = page
  const working = starting || request?.status === 'queued' || request?.status === 'running'

  // Follow the request until Fixer finishes, then reload so the draft shows in the builder.
  useEffect(() => {
    if (!draft || !request || request.status === 'completed' || request.status === 'failed') return
    const t = setTimeout(async () => {
      const res = await fetch(`/api/customer-pages/${state.id}/fixer-draft?proposal_page_id=${draft.proposalId}`)
      if (!res.ok) return setRequest(r => (r ? { ...r } : r))
      const next = (await res.json()).request as Request | null
      if (!next) return
      setRequest(next)
      if (next.status === 'completed') void load()
    }, 4000)
    return () => clearTimeout(t)
  }, [draft, request, state.id, load])

  if (!canEdit || state.can_build_proposals === false) {
    return (
      <aside className="bg-white border-t border-[#dde2ea] p-5 flex flex-col gap-3" data-testid="builder-fixer">
        <FixerHeader />
        <p className="text-sm text-[#465462] leading-relaxed">
          {state.can_build_proposals === false
            ? 'Proposals belong to a Lead, and this Job was made without one, so there’s nothing for Fixer to draft here.'
            : 'Drafting a Proposal with Fixer needs permission to edit Leads.'}
        </p>
      </aside>
    )
  }

  async function start() {
    setError(null)
    setStarting(true)
    // Only once a draft Proposal exists is there an empty one in the Hidden list to mention.
    let madeDraft = false
    try {
      // 1. A new, hidden Proposal for the draft (the builder's own "New Proposal").
      const before = new Set(state.items.map(i => i.id))
      const next = await page.act('fixer-draft', { action: 'new_proposal', name: 'Draft from Fixer', pieces: [] })
      const made = next ? next.items.find(i => i.kind === 'proposal' && !before.has(i.id) && i.proposal) : null
      if (!made?.proposal) throw new Error(page.lastFailure() ?? 'Couldn’t start a draft Proposal.')
      madeDraft = true
      setDraft({ proposalId: made.proposal.id, itemId: made.id })
      // 2. The office's files become the draft's own files: the only ones Fixer may use.
      if (files.length) await uploadFiles(made.proposal.id, files)
      // 3. Queue Fixer.
      const res = await fetch(`/api/customer-pages/${state.id}/fixer-draft`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: crypto.randomUUID(), proposal_page_id: made.proposal.id, estimate_id: estimateId, message }),
      })
      if (!res.ok) throw new Error(await readError(res, 'Couldn’t start Fixer.'))
      setRequest((await res.json()).request)
      setAsked(message)
      setFiles([])
      setMessage('')
      void load()
    } catch (e) {
      const why = e instanceof Error ? e.message : 'Couldn’t start the draft.'
      setError(madeDraft ? `${why} The empty draft is in the Hidden list; remove it or fill it in yourself.` : why)
    } finally {
      setStarting(false)
    }
  }

  const addFiles = (list: FileList | null) => { if (list?.length) setFiles(f => [...f, ...Array.from(list)].slice(0, 30)) }

  return (
    <aside className="bg-white border-t border-[#dde2ea] p-5 flex flex-col gap-3.5" data-testid="builder-fixer">
      <FixerHeader />

      {asked && (
        <div className="self-end max-w-[300px] bg-[#091b37] text-white rounded-[14px_14px_4px_14px] px-3.5 py-3 text-sm leading-relaxed whitespace-pre-wrap">{asked}</div>
      )}
      {request && (
        <div className="max-w-[320px] bg-[#f2f4f7] rounded-[14px_14px_14px_4px] px-3.5 py-3 text-sm leading-relaxed whitespace-pre-wrap" data-testid="fixer-draft-status">
          {request.status === 'completed' ? request.result
            : request.status === 'failed' ? (request.error ?? 'Fixer couldn’t finish the draft.')
            : <span className="inline-flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> {request.progress || 'Fixer is drafting…'}</span>}
        </div>
      )}
      {draft && request?.status === 'completed' && (
        <button type="button" onClick={() => onOpen(draft.itemId)} className="self-start h-10 px-4 rounded-lg bg-[#f2b900] text-[#091b37] text-sm font-bold">
          Open the draft
        </button>
      )}

      <p className="text-xs text-[#465462] leading-relaxed">
        Fixer lays out a draft Proposal from your files, the job folder, an Estimate and your words. It stays hidden until you show it, and Fixer never changes the Estimate or its lines.
      </p>

      <div
        onDragOver={e => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files) }}
        onClick={() => fileInput.current?.click()}
        className={`border-2 border-dashed rounded-xl p-4 text-center text-[13px] text-[#465462] cursor-pointer ${over ? 'border-[#f2b900] bg-[#fffbeb]' : 'border-[#c3cad6]'}`}
        data-testid="fixer-drop"
      >
        <Upload size={16} className="inline mr-1.5 -mt-0.5" /> Drop photos, renders or plans here
        <input ref={fileInput} type="file" multiple accept="image/*,application/pdf,video/*" className="hidden" onChange={e => { addFiles(e.target.files); e.target.value = '' }} />
      </div>
      {files.length > 0 && (
        <ul className="flex flex-col gap-1 text-xs">
          {files.map((f, n) => (
            <li key={`${f.name}-${n}`} className="flex items-center gap-2 rounded-md bg-[#f2f4f7] px-2 py-1">
              <span className="flex-1 truncate">{f.name}</span>
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(fs => fs.filter((_, i) => i !== n))}><X size={12} /></button>
            </li>
          ))}
        </ul>
      )}

      <label className="text-[13px] font-bold">Estimate
        <select value={estimateId} onChange={e => setEstimateId(e.target.value)} className={`${input} mt-1 font-normal`}>
          <option value="">Pick an Estimate…</option>
          {estimates.map(e => <option key={e.id} value={e.id}>{e.label} ({e.status})</option>)}
        </select>
      </label>
      <label className="text-[13px] font-bold">Tell Fixer what to build
        <textarea
          value={message}
          onChange={e => setMessage(e.target.value)}
          rows={3}
          maxLength={4000}
          placeholder="e.g. Option 1 for the primary bath: curbless shower, two vanities. Use the shower render first, and the plans from Dec 7th in the job folder."
          className={`${input} mt-1 font-normal`}
        />
      </label>
      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      <button
        type="button"
        disabled={working || !estimateId || !message.trim()}
        onClick={start}
        className="h-11 px-4 rounded-lg bg-[#091b37] text-white text-sm font-bold disabled:opacity-50 inline-flex items-center justify-center gap-2"
        data-testid="fixer-draft-start"
      >
        {working && <Loader2 size={14} className="animate-spin" />} Draft with Fixer
      </button>
    </aside>
  )
}

function FixerHeader() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-[34px] h-[34px] rounded-full bg-[#091b37] text-[#f2b900] font-bold flex items-center justify-center">F</span>
      <b className="text-[17px]">Fixer</b>
    </div>
  )
}
