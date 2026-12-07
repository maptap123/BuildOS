'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, FileSignature, Loader2, Trash2 } from 'lucide-react'
import {
  BALANCE_WHEN, money, rebalance, splitPayments, type ContractPayment,
} from '@/lib/contracts/wording'

interface ContractData {
  contract: null | {
    id: string
    status: 'draft' | 'signed'
    owner_names: string
    site_address: string
    site_city_line: string
    payments: ContractPayment[]
    signed_at: string | null
    signers: { name: string }[] | null
    emailed_at: string | null
    email_error: string | null
    contract_amount: number | null
  }
  total: number
  problem: string | null
  estimate_status: string
  public_token: string | null
}

/**
 * The office side of an Estimate's Contract: owner names, address and the Payment Schedule.
 * The Homeowner signs it at the estimate's client link once the estimate is sent.
 */
export function ContractPanel({ estimateId, canEdit, refreshKey }: { estimateId: string; canEdit: boolean; refreshKey: string }) {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<ContractData | null>(null)
  const [form, setForm] = useState({ owner_names: '', site_address: '', site_city_line: '' })
  const [payments, setPayments] = useState<ContractPayment[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const absorb = useCallback((d: ContractData) => {
    setData(d)
    if (d.contract) {
      setForm({ owner_names: d.contract.owner_names, site_address: d.contract.site_address, site_city_line: d.contract.site_city_line })
      setPayments(d.contract.payments)
    }
  }, [])

  useEffect(() => {
    let live = true
    fetch(`/api/estimates/${estimateId}/contract`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (live && d) absorb(d) })
      .catch(() => {})
    return () => { live = false }
  }, [estimateId, refreshKey, absorb])

  async function save(patch: Record<string, unknown>) {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/estimates/${estimateId}/contract`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error ?? 'Could not save the contract')
      absorb(d)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the contract')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!confirm('Remove this contract? The customer will see the estimate without a contract.')) return
    setBusy(true)
    await fetch(`/api/estimates/${estimateId}/contract`, { method: 'DELETE' })
    setData(d => (d ? { ...d, contract: null, problem: 'Not set up yet.' } : d))
    setBusy(false)
  }

  const c = data?.contract
  const total = data?.total ?? 0
  const signed = c?.status === 'signed'
  const editable = canEdit && !signed && !busy
  const paymentCount = payments.length

  function setCount(n: number) {
    const next = splitPayments(total, n)
    setPayments(next)
    void save({ payments: next })
  }
  function editPayment(i: number, patch: Partial<ContractPayment>) {
    setPayments(list => {
      const next = list.map((p, j) => (j === i ? { ...p, ...patch } : p))
      return 'amount' in patch ? rebalance(total, next) : next
    })
  }
  const savePayments = () => void save({ payments: rebalance(total, payments) })

  let badge: { text: string; cls: string }
  if (!c) badge = { text: 'Not set up', cls: 'bg-gray-50 text-gray-500 border-gray-200' }
  else if (signed) badge = { text: 'Signed', cls: 'bg-green-50 text-green-700 border-green-200' }
  else if (data?.problem) badge = { text: 'Needs attention', cls: 'bg-amber-50 text-amber-700 border-amber-200' }
  else badge = { text: data?.estimate_status === 'sent' ? 'Ready to sign' : 'Ready (show it on the Customer Page)', cls: 'bg-blue-50 text-blue-700 border-blue-200' }

  const input = 'w-full text-sm text-gray-800 bg-white border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:border-gold-400 disabled:bg-gray-50 disabled:text-gray-500'

  return (
    <div className="bg-white rounded-xl border border-border px-5 py-4">
      <button onClick={() => setOpen(v => !v)} className="flex items-center gap-2 w-full text-sm font-semibold text-navy-800 hover:text-navy-900">
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <FileSignature size={14} />
        Contract
        <span className={`text-[10px] font-medium border px-2 py-0.5 rounded-full ${badge.cls}`}>{badge.text}</span>
        {busy && <Loader2 size={12} className="animate-spin text-gray-400" />}
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

          {!c ? (
            <div className="space-y-2">
              <p className="text-sm text-gray-600">
                Add JDC&apos;s standard contract to this estimate. The customer signs it on their link, and signing accepts the estimate.
                It goes out already signed by Lisa Cox.
              </p>
              {canEdit && (
                <button onClick={() => save({})} disabled={busy} className="text-sm font-semibold bg-navy-900 hover:bg-navy-800 text-white px-4 py-2 rounded-lg disabled:opacity-50">
                  Set up contract
                </button>
              )}
            </div>
          ) : (
            <>
              {signed && (
                <div className="rounded-lg bg-green-50 border border-green-200 px-3 py-2 text-sm text-green-800 space-y-1">
                  <p>
                    Signed by {(c.signers ?? []).map(s => s.name).join(' and ')} on{' '}
                    {c.signed_at && new Date(c.signed_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })} for{' '}
                    {money(Number(c.contract_amount ?? total))}. Locked: changes go through change orders.
                  </p>
                  {c.emailed_at ? <p>Emailed to the customer.</p> : c.email_error && <p className="text-amber-700">Not emailed: {c.email_error}.</p>}
                  {data?.public_token && (
                    <a href={`/api/proposals/client/${data.public_token}/contract-pdf`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold underline">
                      <ExternalLink size={12} /> Signed PDF
                    </a>
                  )}
                </div>
              )}

              {!signed && data?.problem && (
                <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {data.problem}
                  {/add up to/.test(data.problem) && canEdit && (
                    <button onClick={() => setCount(Math.max(1, paymentCount))} className="ml-2 font-semibold underline">Split again</button>
                  )}
                </p>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="space-y-1 sm:col-span-3">
                  <span className="text-xs font-semibold text-gray-500">Owner names (as they appear on the contract)</span>
                  <input className={input} disabled={!editable} value={form.owner_names}
                    onChange={e => setForm(f => ({ ...f, owner_names: e.target.value }))}
                    onBlur={() => c.owner_names !== form.owner_names && save({ owner_names: form.owner_names })}
                    placeholder="Patrick and Joy Adams" />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-semibold text-gray-500">Job address</span>
                  <input className={input} disabled={!editable} value={form.site_address}
                    onChange={e => setForm(f => ({ ...f, site_address: e.target.value }))}
                    onBlur={() => c.site_address !== form.site_address && save({ site_address: form.site_address })} />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-gray-500">City, State ZIP</span>
                  <input className={input} disabled={!editable} value={form.site_city_line}
                    onChange={e => setForm(f => ({ ...f, site_city_line: e.target.value }))}
                    onBlur={() => c.site_city_line !== form.site_city_line && save({ site_city_line: form.site_city_line })}
                    placeholder="Lawrenceburg, IN 47025" />
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-navy-800">
                    Payment schedule <span className="font-normal text-gray-500">· price {money(total)}</span>
                  </p>
                  {editable && (
                    <label className="flex items-center gap-2 text-sm text-gray-600">
                      Number of payments
                      <select value={paymentCount} onChange={e => setCount(Number(e.target.value))}
                        className="border border-gray-200 rounded-lg px-2 py-1 text-sm">
                        {[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </label>
                  )}
                </div>
                <div className="space-y-2">
                  {payments.map((p, i) => {
                    const last = i === payments.length - 1
                    return (
                      <div key={i} className="grid grid-cols-[2rem_8rem_1fr] items-center gap-2">
                        <span className="text-xs text-gray-400 tabular-nums text-right">{i + 1}.</span>
                        <input type="number" step="0.01" min="0" className={`${input} tabular-nums`}
                          disabled={!editable || last} value={p.amount}
                          title={last ? 'The last payment is whatever is left of the price' : undefined}
                          onChange={e => editPayment(i, { amount: Number(e.target.value) })}
                          onBlur={savePayments} />
                        <input className={input} disabled={!editable} value={p.when}
                          onChange={e => editPayment(i, { when: e.target.value })}
                          onBlur={savePayments}
                          placeholder={last ? BALANCE_WHEN : 'when ...'} />
                      </div>
                    )
                  })}
                </div>
                {!signed && <p className="text-xs text-gray-400">The last payment always equals what is left of the price.</p>}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {data?.public_token && (
                  <a href={`/proposals/${data.public_token}`} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium border border-green-200 text-green-700 hover:bg-green-50 px-3 py-1.5 rounded-lg">
                    <ExternalLink size={14} /> Preview estimate link
                  </a>
                )}
                {!signed && data?.estimate_status !== 'sent' && (
                  <span className="text-xs text-gray-500">To offer it for signing, add it to the lead’s Customer Page and press Show.</span>
                )}
                {editable && (
                  <button onClick={remove} className="ml-auto inline-flex items-center gap-1 text-xs text-gray-400 hover:text-red-600">
                    <Trash2 size={12} /> Remove contract
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
