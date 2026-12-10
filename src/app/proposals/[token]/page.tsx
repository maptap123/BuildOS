import { Fragment } from 'react'
import { createAdminClient } from '@/lib/supabase/admin'
import { CheckCircle, Clock, FileText, XCircle } from 'lucide-react'
import { ProposalResponseForm } from './ProposalResponseForm'
import {
  resolveProposalDisplay,
  splitTerms,
  type ProposalDisplay,
} from '@/lib/estimates/proposalDisplay'
import { comparePhases } from '@/lib/estimates/divisions'
import { buildSnapshot, draftProblem, getContract, loadEstimate } from '@/lib/contracts/server'
import { ContractSection } from './ContractSection'
import { priceLine } from '@/lib/estimates/totals'

const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(n)

const fmtQty = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(n)

interface ProposalLine {
  id: string
  description: string
  phase: string | null
  cost_code: string | null
  uom: string
  quantity: number
  unit_cost: number
  markup_pct: number
  sort_order: number
  notes: string | null
  allowance: string | null
  client_visible: boolean | null
}

interface ProposalRow {
  id: string
  lead_id: string | null
  job_name: string
  job_type: string
  markup_pct: number
  status: 'draft' | 'sent' | 'approved' | 'rejected' | 'voided'
  scope_text: string | null
  title: string | null
  version: number
  notes: string | null
  public_token: string
  show_line_details: boolean | null
  show_cost_breakdown: boolean | null
  proposal_display: ProposalDisplay | null
  proposal_header_text: string | null
  proposal_footer_text: string | null
  client_approved_at: string | null
  client_rejected_at: string | null
  client_name: string | null
  client_signature: string | null
  client_response_note: string | null
  created_at: string
  updated_at: string
  lead: {
    title: string
    client_name: string | null
    client_email: string | null
    client_phone: string | null
    address: string | null
  } | null
  lines: ProposalLine[]
}

function lineTotal(line: ProposalLine) {
  return priceLine(line).price
}

function groupedLines(lines: ProposalLine[], grouped: boolean) {
  const map = new Map<string, ProposalLine[]>()
  for (const line of [...lines].sort((a, b) => a.sort_order - b.sort_order)) {
    const phase = grouped ? (line.phase ?? 'Project') : ''
    map.set(phase, [...(map.get(phase) ?? []), line])
  }
  // Cost book order — 01 Plans and Permits down to 25 Clean-Up — so what the client sees
  // matches the builder and the printed proposal.
  return Array.from(map.entries()).sort((a, b) => comparePhases(a[0], b[0]))
}

function responseDate(value: string | null) {
  if (!value) return null
  return new Date(value).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

export default async function PublicProposalPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const admin = createAdminClient()

  const { data, error } = await admin
    .from('estimates')
    .select(`
      id,
      lead_id,
      job_name,
      job_type,
      markup_pct,
      status,
      scope_text,
      title,
      version,
      notes,
      public_token,
      show_line_details,
      show_cost_breakdown,
      proposal_display,
      proposal_header_text,
      proposal_footer_text,
      client_approved_at,
      client_rejected_at,
      client_name,
      client_signature,
      client_response_note,
      created_at,
      updated_at,
      lead:lead_id (
        title,
        client_name,
        client_email,
        client_phone,
        address
      ),
      lines:estimate_lines (
        id,
        description,
        phase,
        cost_code,
        uom,
        quantity,
        unit_cost,
        markup_pct,
        sort_order,
        notes,
        allowance,
        client_visible
      )
    `)
    .eq('public_token', token)
    .single()

  if (error || !data) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-lg p-10 max-w-md w-full text-center">
          <XCircle size={56} className="mx-auto mb-4 text-gray-300" />
          <h1 className="text-xl font-semibold text-gray-700 mb-2">Proposal Not Found</h1>
          <p className="text-gray-400 text-sm">
            This link may be invalid or expired. Please contact your project manager.
          </p>
        </div>
      </div>
    )
  }

  const proposal = data as unknown as ProposalRow

  // The Contract, when the office has set one up: signing it is how this estimate is accepted.
  const contract = await getContract(admin, proposal.id)
  let contractView: { clauses: string[]; ready: boolean } | null = null
  if (contract) {
    if (contract.status === 'signed' && contract.wording_snapshot) {
      contractView = { clauses: contract.wording_snapshot.clauses, ready: true }
    } else {
      const est = await loadEstimate(admin, { id: proposal.id })
      const ready = Boolean(est) && !draftProblem(est, contract) && proposal.status === 'sent'
      contractView = ready ? { clauses: buildSnapshot(est, contract).clauses, ready: true } : { clauses: [], ready: false }
    }
  }
  const contractSigned = contract?.status === 'signed'
  const title = proposal.title ?? proposal.job_name ?? proposal.lead?.title ?? `Proposal v${proposal.version}`
  const clientName = proposal.client_name ?? proposal.lead?.client_name ?? 'Client'

  // Client only ever sees lines flagged visible, rendered per the estimate's display config.
  const disp = resolveProposalDisplay(proposal)
  const visibleLines = proposal.lines.filter(l => l.client_visible !== false)
  const termsLines = splitTerms(disp.termsText)
  // A running number across the whole proposal, not restarted per phase.
  let lineNo = 0
  const total = visibleLines.reduce((sum, line) => sum + lineTotal(line), 0)
  const statusLabel = proposal.status === 'approved' ? 'Accepted' : proposal.status === 'rejected' ? 'Declined' : proposal.status

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-[#0f2a4a] text-white py-5 px-4">
        <div className="max-w-4xl mx-auto">
          <p className="text-xs font-medium tracking-widest text-blue-300 uppercase mb-1">JDC Remodeling</p>
          <h1 className="text-lg font-bold">Proposal Review</h1>
        </div>
      </header>

      <main className="flex-1 py-8 px-4">
        <div className="max-w-4xl mx-auto space-y-5">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="bg-[#0f2a4a] px-6 py-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-blue-300 text-xs font-semibold uppercase tracking-widest mb-1">
                    Proposal v{proposal.version}
                  </p>
                  <h2 className="text-white text-2xl font-bold leading-snug">{title}</h2>
                </div>
                {disp.showStatusBadge && (
                  <span className="inline-flex w-fit items-center rounded-full bg-white/10 px-3 py-1 text-xs font-semibold capitalize text-white ring-1 ring-white/20">
                    {statusLabel}
                  </span>
                )}
              </div>
            </div>

            <div className="px-6 py-6 space-y-6">
              {(disp.showClientInfo || disp.showGrandTotal) && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {disp.showClientInfo && (
                    <div className="bg-gray-50 rounded-xl p-4 text-sm">
                      <p className="text-xs text-gray-400 uppercase tracking-wide font-semibold mb-1">Prepared For</p>
                      <p className="font-semibold text-gray-700">{clientName}</p>
                      {proposal.lead?.address && <p className="text-gray-500 mt-1">{proposal.lead.address}</p>}
                    </div>
                  )}
                  {disp.showGrandTotal && (
                    <div className="bg-gray-50 rounded-xl p-4 text-sm">
                      <p className="text-xs text-gray-400 uppercase tracking-wide font-semibold mb-1">Proposal Total</p>
                      <p className="text-2xl font-bold text-[#0f2a4a] tabular-nums">{fmt(total)}</p>
                    </div>
                  )}
                </div>
              )}

              {disp.showHeaderText && proposal.proposal_header_text && (
                <section>
                  <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap bg-blue-50/60 border border-blue-100 rounded-xl px-4 py-3">
                    {proposal.proposal_header_text}
                  </p>
                </section>
              )}

              {disp.showScope && proposal.scope_text && (
                <section>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Scope</p>
                  <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{proposal.scope_text}</p>
                </section>
              )}

              {disp.mode === 'itemized' && (
                <section>
                  <div className="flex items-center gap-2 mb-3">
                    <FileText size={16} className="text-gray-400" />
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Line Items</p>
                  </div>
                  <div className="border border-gray-200 rounded-xl overflow-hidden">
                    {visibleLines.length === 0 ? (
                      <p className="px-4 py-8 text-center text-sm text-gray-400">No line items are available.</p>
                    ) : (
                      // Laid out like the printed proposal: # | Description | Code | Qty | Unit, with
                      // price columns only when the estimate turns them on. On a phone the code,
                      // qty and unit fold under the line name so the description keeps its width.
                      <table className="w-full text-sm">
                        <thead className="bg-[#0f2a4a] text-white">
                          <tr className="text-[11px] font-semibold uppercase tracking-wide">
                            {disp.showLineNumbers && <th className="w-10 px-3 py-2.5 text-right">#</th>}
                            <th className="px-3 py-2.5 text-left">Description</th>
                            {disp.showCostCode && <th className="hidden sm:table-cell px-3 py-2.5 text-left">Code</th>}
                            {disp.showQtyUnit && <th className="hidden sm:table-cell px-3 py-2.5 text-right">Qty</th>}
                            {disp.showQtyUnit && <th className="hidden sm:table-cell px-3 py-2.5 text-left">Unit</th>}
                            {disp.showUnitCost && <th className="hidden sm:table-cell px-3 py-2.5 text-right">Unit Cost</th>}
                            {disp.showUnitPrice && <th className="hidden sm:table-cell px-3 py-2.5 text-right">Unit Price</th>}
                            {disp.showMarkup && <th className="hidden sm:table-cell px-3 py-2.5 text-right">Markup</th>}
                            {disp.showLineTotal && <th className="px-3 py-2.5 text-right">Total</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {groupedLines(visibleLines, disp.showPhases).map(([phase, lines], gi) => {
                            const phaseTotal = lines.reduce((sum, line) => sum + lineTotal(line), 0)
                            const showPhaseTotal = disp.showPhaseSubtotals && disp.showLineTotal
                            return (
                              <Fragment key={phase || `group-${gi}`}>
                                {disp.showPhases && phase && (
                                  <tr className="bg-gray-100 border-t border-gray-200">
                                    <td colSpan={100} className="px-3 py-2">
                                      <div className="flex items-center justify-between gap-3">
                                        <span className="text-xs font-bold uppercase tracking-wide text-[#0f2a4a]">{phase}</span>
                                        {showPhaseTotal && (
                                          <span className="text-sm font-semibold text-[#0f2a4a] tabular-nums">{fmt(phaseTotal)}</span>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                )}
                                {lines.map(line => {
                                  // Phone-only summary of the columns hidden below sm.
                                  const meta: string[] = []
                                  if (disp.showCostCode && line.cost_code) meta.push(line.cost_code)
                                  if (disp.showQtyUnit) meta.push(`${fmtQty(Number(line.quantity))} ${line.uom}`.trim())
                                  if (disp.showUnitCost) meta.push(`cost ${fmt(Number(line.unit_cost))}`)
                                  if (disp.showUnitPrice) meta.push(`${fmt(priceLine(line).unitPrice)}/${line.uom || 'unit'}`)
                                  if (disp.showMarkup) meta.push(`${Number(line.markup_pct)}% markup`)
                                  return (
                                    <tr key={line.id} className="border-t border-gray-100 align-top">
                                      {disp.showLineNumbers && <td className="px-3 py-2.5 text-right text-gray-400 tabular-nums">{++lineNo}</td>}
                                      <td className="px-3 py-2.5">
                                        {disp.showItemTitle && <p className="text-gray-800">{line.description}</p>}
                                        {disp.showDescription && line.notes && (
                                          <p className="text-xs text-gray-500 mt-0.5 whitespace-pre-wrap">{line.notes}</p>
                                        )}
                                        {disp.showDescription && line.allowance && (
                                          <p className="text-xs text-gray-500 mt-0.5">Allowance: {line.allowance}</p>
                                        )}
                                        {meta.length > 0 && (
                                          <p className="sm:hidden text-xs text-gray-400 mt-0.5">{meta.join('  •  ')}</p>
                                        )}
                                      </td>
                                      {disp.showCostCode && <td className="hidden sm:table-cell px-3 py-2.5 text-gray-600 whitespace-nowrap">{line.cost_code || '-'}</td>}
                                      {disp.showQtyUnit && <td className="hidden sm:table-cell px-3 py-2.5 text-right text-gray-700 tabular-nums whitespace-nowrap">{fmtQty(Number(line.quantity))}</td>}
                                      {disp.showQtyUnit && <td className="hidden sm:table-cell px-3 py-2.5 text-gray-700 whitespace-nowrap">{line.uom}</td>}
                                      {disp.showUnitCost && <td className="hidden sm:table-cell px-3 py-2.5 text-right tabular-nums">{fmt(Number(line.unit_cost))}</td>}
                                      {disp.showUnitPrice && <td className="hidden sm:table-cell px-3 py-2.5 text-right tabular-nums">{fmt(priceLine(line).unitPrice)}</td>}
                                      {disp.showMarkup && <td className="hidden sm:table-cell px-3 py-2.5 text-right tabular-nums">{Number(line.markup_pct)}%</td>}
                                      {disp.showLineTotal && <td className="px-3 py-2.5 text-right font-semibold text-gray-700 tabular-nums whitespace-nowrap">{fmt(lineTotal(line))}</td>}
                                    </tr>
                                  )
                                })}
                              </Fragment>
                            )
                          })}
                        </tbody>
                      </table>
                    )}
                    {disp.showGrandTotal && (
                      <div className="flex items-center justify-between bg-[#0f2a4a] px-4 py-3 text-white">
                        <span className="text-sm font-semibold uppercase tracking-wide">Total</span>
                        <span className="text-xl font-bold tabular-nums">{fmt(total)}</span>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {disp.showNotes && proposal.notes && (
                <section>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Notes</p>
                  <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{proposal.notes}</p>
                </section>
              )}

              {disp.showFooterText && proposal.proposal_footer_text && (
                <section>
                  <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap bg-gray-50 border border-gray-200 rounded-xl px-4 py-3">
                    {proposal.proposal_footer_text}
                  </p>
                </section>
              )}
            </div>

            {disp.showTerms && (
              <div className="border-t border-gray-100 px-6 py-5">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Terms</p>
                <ul className="list-disc pl-5 space-y-1.5">
                  {termsLines.map((term, i) => (
                    <li key={i} className="text-sm text-gray-600 leading-relaxed">{term}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border-t border-gray-100 px-6 py-6">
              {contract && !contractSigned ? (
                <p className="py-2 text-center text-sm text-gray-500">
                  {contractView?.ready
                    ? 'Please review your contract below and sign to accept.'
                    : 'Your contract is being prepared. We will let you know when it is ready to sign.'}
                </p>
              ) : proposal.status === 'approved' || proposal.client_approved_at ? (
                <div className="flex flex-col items-center gap-3 py-2 text-center">
                  <CheckCircle className="text-green-500" size={40} />
                  <p className="font-semibold text-green-700 text-lg">Accepted</p>
                  {responseDate(proposal.client_approved_at) && (
                    <p className="text-sm text-gray-400">{responseDate(proposal.client_approved_at)}</p>
                  )}
                </div>
              ) : proposal.status === 'rejected' || proposal.client_rejected_at ? (
                <div className="flex flex-col items-center gap-3 py-2 text-center">
                  <XCircle className="text-red-400" size={40} />
                  <p className="font-semibold text-red-600 text-lg">Declined</p>
                  {responseDate(proposal.client_rejected_at) && (
                    <p className="text-sm text-gray-400">{responseDate(proposal.client_rejected_at)}</p>
                  )}
                </div>
              ) : proposal.status === 'draft' || proposal.status === 'voided' ? (
                <div className="flex flex-col items-center gap-3 py-2 text-gray-400 text-center">
                  <Clock size={36} />
                  <p className="text-sm">This proposal is not currently available for client response.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-center text-sm text-gray-500">
                    Please review the proposal above, then accept or decline.
                  </p>
                  <ProposalResponseForm token={token} />
                </div>
              )}
            </div>
          </div>

          {contract && contractView?.ready && (
            <ContractSection
              token={token}
              title="Construction Contract Proposal"
              clauses={contractView.clauses}
              payments={contract.payments}
              ownerNames={contract.owner_names}
              jdcSignerName={contract.jdc_signer_name}
              signed={contractSigned && contract.signed_at
                ? { names: (contract.signers ?? []).map(s => s.name).join(' and '), at: contract.signed_at }
                : null}
            />
          )}
        </div>
      </main>

      <footer className="py-6 text-center">
        <p className="text-xs text-gray-400">Powered by BuildOS</p>
      </footer>
    </div>
  )
}
