'use client'

import { useEffect, useRef, useState } from 'react'

type Folder = { id: string; name: string; web_url: string; path: string }
export type SPCandidate = { id: string; display_name: string; external_url: string | null; external_path?: string | null }

/** Link a job to a SharePoint / OneDrive folder: review auto-match candidates, search, or paste a link. */
export function SharePointFolderSetup({ jobId, currentUrl, candidates, onDone }: {
  jobId: string
  currentUrl: string | null
  candidates: SPCandidate[]
  onDone: () => void
}) {
  const endpoint = `/api/jobs/${jobId}/connected-systems/sharepoint`
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<Folder[] | null>(null)
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dialog = useRef<HTMLDivElement>(null)

  useEffect(() => { dialog.current?.focus() }, [])

  async function post(body: Record<string, string>) {
    setBusy(true); setError(null)
    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Could not save.')
      onDone()
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save.') }
    finally { setBusy(false) }
  }

  async function runSearch() {
    if (search.trim().length < 2) return
    setBusy(true); setError(null)
    try {
      const res = await fetch(`${endpoint}?search=${encodeURIComponent(search.trim())}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Search failed.')
      setResults(json.folders ?? [])
    } catch (e) { setError(e instanceof Error ? e.message : 'Search failed.') }
    finally { setBusy(false) }
  }

  const field = 'w-full border border-gray-300 rounded px-3 py-2 text-sm'
  const btn = 'border rounded px-3 py-1.5 text-sm disabled:opacity-50'
  const pending = candidates.filter(c => c.external_url !== currentUrl)

  return (
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4">
      <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Link job folder"
        className="bg-white rounded-xl p-6 w-full max-w-lg max-h-[90dvh] overflow-auto space-y-4">
        <h2 className="text-lg font-semibold">Link job folder</h2>
        <p className="text-sm text-gray-600">Attach the SharePoint or OneDrive folder for this job. Files in it show on the job.</p>

        {currentUrl && (
          <div className="rounded-lg bg-green-50 px-3 py-2 text-sm flex items-center justify-between gap-3">
            <span className="truncate">Currently linked: <a href={currentUrl} target="_blank" rel="noopener noreferrer" className="underline">open folder</a></span>
            <button type="button" disabled={busy} onClick={() => post({ action: 'unlink' })} className="text-red-600 underline shrink-0">Unlink</button>
          </div>
        )}

        {pending.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Possible matches</h3>
            {pending.map(c => (
              <div key={c.id} className="border rounded-lg p-3 space-y-2">
                <p className="text-sm font-medium break-words">{c.display_name}</p>
                {c.external_path && <p className="text-xs text-gray-500 break-all">{decodeURIComponent(c.external_path.replace(/^.*root:/, ''))}</p>}
                <div className="flex gap-2 flex-wrap">
                  {c.external_url && <a href={c.external_url} target="_blank" rel="noopener noreferrer" className={btn}>Preview</a>}
                  <button type="button" disabled={busy} onClick={() => post({ action: 'approve', link_id: c.id })} className={`${btn} bg-navy-800 text-white`}>Use this folder</button>
                  <button type="button" disabled={busy} onClick={() => post({ action: 'reject', link_id: c.id })} className={btn}>Not this one</button>
                </div>
              </div>
            ))}
          </section>
        )}

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Search folders</h3>
          <div className="flex gap-2">
            <input className={field} placeholder="Client or job name" value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void runSearch() } }} />
            <button type="button" disabled={busy || search.trim().length < 2} onClick={runSearch} className={btn}>Search</button>
          </div>
          {results && !results.length && <p className="text-sm text-gray-500">No folders found. Try a shorter word, or paste a link below.</p>}
          {results?.map(f => (
            <div key={f.id} className="border rounded-lg p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{f.name}</p>
                <p className="text-xs text-gray-500 truncate">{decodeURIComponent(f.path.replace(/^.*root:/, ''))}</p>
              </div>
              <button type="button" disabled={busy} onClick={() => post({ action: 'select', url: f.web_url })} className={`${btn} shrink-0`}>Use</button>
            </div>
          ))}
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Or paste a folder link</h3>
          <p className="text-xs text-gray-500">In OneDrive or SharePoint, right-click the folder, choose Copy link, and paste it here.</p>
          <input className={field} placeholder="https://…" value={link} onChange={e => setLink(e.target.value)} />
          <button type="button" disabled={busy || !/^https?:\/\//i.test(link.trim())} onClick={() => post({ action: 'url', url: link.trim() })} className={`${btn} bg-navy-800 text-white`}>
            {busy ? 'Working…' : 'Link this folder'}
          </button>
        </section>

        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button type="button" disabled={busy} onClick={onDone} className={btn}>Close</button>
      </div>
    </div>
  )
}
