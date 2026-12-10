import type { Metadata } from 'next'
import { Fragment } from 'react'
import { AlertCircle, Calculator, CheckCircle2, ExternalLink, FileText, Megaphone, XCircle } from 'lucide-react'
import type { EstimateView } from '@/lib/customerPages/view'
import { publicCustomerPage } from '@/lib/customerPages/public'
import { recordView } from '@/lib/customerPages/server'
import { getStaffViewer } from '@/lib/proposalPages/staff'
import { buildSnapshot } from '@/lib/contracts/server'
import { ContractSection } from '@/app/proposals/[token]/ContractSection'
import { ChangeOrderSection } from '@/components/changeOrders/ChangeOrderSection'
import { changeOrderDisplay } from '@/lib/changeOrders/server'

// The Customer Page: the one private link a Homeowner keeps for their project (GLOSSARY.md).
// No login (docs/adr/0001-customers-never-log-in.md). Shows only what the office has shown.

export const metadata: Metadata = {
  title: 'Your project · JDC Remodeling',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

const money = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(n)
const qty = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(n)

/**
 * An Estimate in the Client layout: cost code, description, quantity and unit under each Phase,
 * then one total. The view (customerView) has already taken every line and Phase price out.
 */
function EstimateCard({ estimate }: { estimate: EstimateView }) {
  // A running number across the whole Estimate, not restarted per Phase.
  const starts = estimate.phases.map((_, pi) => estimate.phases.slice(0, pi).reduce((sum, ph) => sum + ph.lines.length, 0))
  return (
    <article className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="flex items-center gap-2 px-5 py-3 border-b border-gray-100">
        <Calculator size={18} className="text-[#0f2a4a] shrink-0" />
        <h3 className="font-semibold text-gray-800 truncate">{estimate.title}</h3>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
            <th className="px-3 py-2.5 text-left w-10">#</th>
            <th className="px-3 py-2.5 text-left">Item</th>
            <th className="hidden sm:table-cell px-3 py-2.5 text-left">Cost code</th>
            <th className="hidden sm:table-cell px-3 py-2.5 text-right">Qty</th>
            <th className="hidden sm:table-cell px-3 py-2.5 text-left">Unit</th>
          </tr>
        </thead>
        <tbody>
          {estimate.phases.map((phase, pi) => (
            <Fragment key={phase.name}>
              <tr className="bg-[#0f2a4a]/5 border-t border-gray-200">
                <td colSpan={5} className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-[#0f2a4a]">{phase.name}</td>
              </tr>
              {phase.lines.map((line, i) => {
                const n = starts[pi] + i + 1
                const meta = [line.cost_code, `${qty(line.quantity)} ${line.unit}`.trim()].filter(Boolean).join(' · ')
                return (
                  <tr key={`${phase.name}-${i}`} className="border-t border-gray-100 align-top">
                    <td className="px-3 py-2.5 text-gray-400 tabular-nums">{n}.</td>
                    <td className="px-3 py-2.5">
                      <p className="text-gray-800">{line.description}</p>
                      {line.notes && <p className="text-xs text-gray-500 mt-0.5 whitespace-pre-wrap">{line.notes}</p>}
                      {meta && <p className="sm:hidden text-xs text-gray-500 mt-0.5">{meta}</p>}
                    </td>
                    <td className="hidden sm:table-cell px-3 py-2.5 text-gray-600 whitespace-nowrap">{line.cost_code || '-'}</td>
                    <td className="hidden sm:table-cell px-3 py-2.5 text-right text-gray-700 tabular-nums whitespace-nowrap">{qty(line.quantity)}</td>
                    <td className="hidden sm:table-cell px-3 py-2.5 text-gray-700 whitespace-nowrap">{line.unit}</td>
                  </tr>
                )
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
      <div className="flex items-center justify-between border-t-2 border-[#0f2a4a] px-5 py-3">
        <span className="font-semibold text-gray-800">Total</span>
        <span className="text-lg font-bold text-[#0f2a4a] tabular-nums">{money(estimate.total)}</span>
      </div>
    </article>
  )
}

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })

function Unavailable() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg p-10 max-w-md w-full text-center">
        <XCircle size={56} className="mx-auto mb-4 text-gray-300" />
        <h1 className="text-xl font-semibold text-gray-700 mb-2">This page isn’t available</h1>
        <p className="text-gray-500 text-sm">The link may have changed. Please call JDC Remodeling at (812) 637-2684 for a new one.</p>
      </div>
    </div>
  )
}

export default async function CustomerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const p = await publicCustomerPage(token)
  if (!p) return <Unavailable />
  const { admin, page, loaded, view } = p

  const staff = await getStaffViewer()
  if (!staff) await recordView(admin, page)

  // The header: the Lead's, or for a Job created without a Lead, the Job's.
  const { data: lead } = page.lead_id
    ? await admin.from('leads').select('title, client_name, address').eq('id', page.lead_id).maybeSingle()
    : page.job_id
      ? await admin.from('jobs').select('title:name, client_name, address:site_address').eq('id', page.job_id).maybeSingle()
      : { data: null }

  const contractRow = view.contract ? loaded.contracts.find(c => c.id === view.contract!.id) ?? null : null
  const contractClauses = contractRow
    ? contractRow.status === 'signed' && contractRow.wording_snapshot
      ? contractRow.wording_snapshot.clauses
      : buildSnapshot(contractRow.estimate, contractRow).clauses
    : []

  const changeOrders = await Promise.all(view.changeOrders.map(async ref => {
    const row = loaded.changeOrders.find(c => c.id === ref.id)!
    return { coId: ref.id, ...(await changeOrderDisplay(admin, row)) }
  }))

  const photosFor = (updateId: string) => loaded.photos.filter(ph => ph.update_id === updateId)
  const nothingYet = !view.proposals.length && !view.contract && !view.updates.length && !changeOrders.length && !view.estimates.length

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-[#0f2a4a] text-white py-6 px-4">
        <div className="max-w-4xl mx-auto">
          <p className="text-xs font-medium tracking-widest text-[#c9a84c] uppercase mb-1">JDC Remodeling</p>
          <h1 className="text-2xl font-bold leading-snug" style={{ fontFamily: 'var(--font-playfair, Georgia, serif)' }}>
            {lead?.title ?? 'Your project'}
          </h1>
          {(lead?.client_name || lead?.address) && (
            <p className="text-sm text-blue-100 mt-1">{[lead?.client_name, lead?.address].filter(Boolean).join(' · ')}</p>
          )}
        </div>
      </header>

      {staff && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs text-amber-800">
          You’re viewing this as JDC staff ({staff.name}). This visit isn’t counted as the customer opening it.
        </div>
      )}

      <main className="flex-1 py-6 px-4">
        <div className="max-w-4xl mx-auto space-y-6">
          {view.attention.length > 0 && (
            <section aria-label="Needs your attention" className="rounded-2xl border-2 border-amber-300 bg-amber-50 px-5 py-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="text-amber-600 shrink-0 mt-0.5" size={22} />
                <div>
                  <p className="font-semibold text-amber-900">Needs your attention</p>
                  <ul className="mt-1 space-y-1">
                    {view.attention.map(a => (
                      <li key={a.ref_id ?? a.kind}>
                        <a href={a.kind === 'sign_change_order' ? `#co-${a.ref_id}` : '#contract'} className="text-amber-900 underline font-medium">{a.text}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          )}

          {nothingYet && (
            <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-gray-500 text-sm">
              Nothing here yet. We’ll let you know when there is.
            </div>
          )}

          {view.proposals.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">
                {view.proposals.length > 1 ? 'Your proposal options' : 'Your proposal'}
              </h2>
              {view.proposals.map(pr => (
                <article key={pr.id} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                  <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-gray-100">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText size={18} className="text-[#0f2a4a] shrink-0" />
                      <h3 className="font-semibold text-gray-800 truncate">{pr.name}</h3>
                      {pr.chosen && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-700">
                          <CheckCircle2 size={12} /> Your choice
                        </span>
                      )}
                    </div>
                    <a
                      href={`/p/${pr.public_token}?embed=1`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-medium text-[#0f2a4a] hover:underline shrink-0"
                    >
                      Full screen <ExternalLink size={14} />
                    </a>
                  </div>
                  <iframe
                    src={`/p/${pr.public_token}?embed=1`}
                    title={pr.name}
                    className="block w-full h-[75vh] border-0"
                    loading="lazy"
                  />
                </article>
              ))}
              <p className="text-xs text-gray-500 text-center">Questions? Tap any part of a proposal to leave a comment for us.</p>
            </section>
          )}

          {view.estimates.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">
                {view.estimates.length > 1 ? 'Your estimates' : 'Your estimate'}
              </h2>
              {view.estimates.map(e => <EstimateCard key={e.id} estimate={e} />)}
            </section>
          )}

          {contractRow && view.contract && (
            <section id="contract" className="space-y-2 scroll-mt-4">
              {contractRow.estimate?.public_token && (
                <p className="text-sm text-gray-500 text-right">
                  <a href={`/proposals/${contractRow.estimate.public_token}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#0f2a4a] hover:underline">
                    See the full estimate <ExternalLink size={13} />
                  </a>
                </p>
              )}
              <ContractSection
                token={contractRow.estimate?.public_token ?? ''}
                title="Construction Contract Proposal"
                clauses={contractClauses}
                payments={contractRow.payments}
                ownerNames={contractRow.owner_names}
                jdcSignerName={contractRow.jdc_signer_name}
                signed={contractRow.status === 'signed' && contractRow.signed_at
                  ? { names: (contractRow.signers ?? []).map(s => s.name).join(' and '), at: contractRow.signed_at }
                  : null}
                signUrl={`/api/public/customer-pages/${token}/contract`}
                pdfUrl={`/api/public/customer-pages/${token}/contract-pdf`}
              />
            </section>
          )}

          {changeOrders.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">
                {changeOrders.length > 1 ? 'Change orders' : 'Change order'}
              </h2>
              {changeOrders.map(({ coId, ...co }) => (
                <ChangeOrderSection
                  key={coId}
                  id={`co-${coId}`}
                  {...co}
                  signUrl={`/api/public/customer-pages/${token}/change-orders/${coId}`}
                  pdfUrl={`/api/public/customer-pages/${token}/change-orders/${coId}/pdf`}
                />
              ))}
            </section>
          )}

          {view.updates.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Project updates</h2>
              {view.updates.map(u => {
                const photos = photosFor(u.id)
                return (
                  <article key={u.id} className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 space-y-3">
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <Megaphone size={14} className="text-[#c9a84c]" />
                      {longDate(u.posted_at)}
                    </div>
                    {u.body && <p className="text-[15px] text-gray-800 leading-relaxed whitespace-pre-wrap">{u.body}</p>}
                    {photos.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {photos.map(ph => {
                          const src = `/api/public/customer-pages/${token}/photos/${ph.id}`
                          return (
                            <a key={ph.id} href={src} target="_blank" rel="noopener noreferrer" className="block aspect-square overflow-hidden rounded-lg bg-gray-100">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={src} alt="Project photo" loading="lazy" className="h-full w-full object-cover" />
                            </a>
                          )
                        })}
                      </div>
                    )}
                  </article>
                )
              })}
            </section>
          )}
        </div>
      </main>

      <footer className="py-6 text-center text-xs text-gray-500 space-y-1">
        <p>Questions? Call JDC Remodeling at <a href="tel:+18126372684" className="underline">(812) 637-2684</a>.</p>
        <p className="text-gray-400">Keep this link: it’s your project page. No password needed.</p>
      </footer>
    </div>
  )
}
