import { notFound, redirect } from 'next/navigation'
import { Fragment } from 'react'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import type { Estimate, EstimateLine, Lead } from '@/types'
import {
  resolveProposalDisplay,
  clientUnitPrice,
  splitTerms,
  INTERNAL_PROPOSAL_DISPLAY,
  type ProposalDisplay,
} from '@/lib/estimates/proposalDisplay'
import { comparePhases } from '@/lib/estimates/divisions'
import ProposalPrintControls from '@/components/estimates/ProposalPrintControls'

type ProposalLineGroup = {
  phase: string
  lines: EstimateLine[]
  subtotal: number
  markup: number
  total: number
  /** Extended labor/material/sub for the group. Internal view only — never shown to a client. */
  breakdown: CostRollup
}

/** Extended (qty x per-unit) builder cost, split the way JDC prices a line. */
type CostRollup = { labor: number; material: number; sub: number }

const ZERO_ROLLUP: CostRollup = { labor: 0, material: 0, sub: 0 }

/**
 * Sum labor, material and sub across lines, extended by quantity.
 *
 * `unit_cost = labor + material + sub` is a check constraint on estimate_lines, so these
 * three always add back up to the builder cost — which is what makes them worth showing
 * beside it rather than instead of it.
 */
function rollUpCosts(lines: EstimateLine[]): CostRollup {
  return lines.reduce<CostRollup>((acc, line) => {
    const qty = Number(line.quantity)
    return {
      labor: acc.labor + qty * Number(line.labor_cost ?? 0),
      material: acc.material + qty * Number(line.material_cost ?? 0),
      sub: acc.sub + qty * Number(line.sub_cost ?? 0),
    }
  }, ZERO_ROLLUP)
}

const fmtMoney = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(n)

const fmtQty = (n: number) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(n)

const fmtDate = (d: string | null) => {
  if (!d) return '-'
  return new Date(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}

const lineSubtotal = (line: EstimateLine) => Number(line.quantity) * Number(line.unit_cost)
const lineMarkup = (line: EstimateLine) => lineSubtotal(line) * (Number(line.markup_pct) / 100)
const lineTotal = (line: EstimateLine) => lineSubtotal(line) + lineMarkup(line)

function groupLines(lines: EstimateLine[], grouped: boolean): ProposalLineGroup[] {
  const groups = new Map<string, EstimateLine[]>()
  for (const line of lines) {
    // When phases are turned off, collapse everything into one unnamed group.
    const phase = grouped ? (line.phase?.trim() || 'General Conditions') : ''
    groups.set(phase, [...(groups.get(phase) ?? []), line])
  }
  // Divisions run in cost book order — 01 Plans and Permits through 25 Clean-Up — so the
  // proposal reads the same way every time regardless of the order lines were priced in.
  return Array.from(groups.entries())
    .sort((a, b) => comparePhases(a[0], b[0]))
    .map(([phase, groupLines]) => {
      const subtotal = groupLines.reduce((sum, line) => sum + lineSubtotal(line), 0)
      const markup = groupLines.reduce((sum, line) => sum + lineMarkup(line), 0)
      return {
        phase,
        lines: groupLines,
        subtotal,
        markup,
        total: subtotal + markup,
        breakdown: rollUpCosts(groupLines),
      }
    })
}

/**
 * The internal worksheet carries three more money columns than the client proposal
 * (labor, material, sub), so its screen preview uses a wider, denser table.
 * ProposalPrintControls owns the paper orientation and portrait print adjustments.
 */
const INTERNAL_CSS = `
  .print-root { max-width: 1180px; }
  table { font-size: 12px; }
  th, td { padding: 7px 6px; }
`

const CSS = `
  @media print {
    .no-print { display: none !important; }
    body { margin: 0; padding: 0; max-width: none; }
    .page-break { break-before: page; }
    table { break-inside: auto; }
    tr { break-inside: avoid; break-after: auto; }
    .internal-note-row { break-before: avoid; }
  }
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #ffffff; }
  .print-root {
    max-width: 900px;
    margin: 0 auto;
    padding: 32px;
    color: #111827;
    background: #ffffff;
    font-family: Arial, Helvetica, sans-serif;
    font-size: 13px;
    line-height: 1.45;
  }
  .toolbar {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px;
    margin-bottom: 28px; padding: 12px 14px;
    border: 1px solid #d1d5db; border-radius: 8px; background: #f9fafb;
  }
  .toolbar-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .print-btn, .accept-link {
    display: inline-flex; align-items: center; justify-content: center;
    min-height: 38px; border-radius: 7px; border: 0; padding: 0 14px;
    font-size: 13px; font-weight: 700; text-decoration: none; cursor: pointer;
  }
  .print-btn { background: #0f2a4a; color: white; }
  .accept-link { background: #b68a35; color: white; }
  .muted { color: #6b7280; }
  .letterhead {
    display: grid; grid-template-columns: 1.2fr 0.8fr; gap: 28px;
    border-bottom: 3px solid #0f2a4a; padding-bottom: 22px; margin-bottom: 26px;
  }
  .company-name { color: #0f2a4a; font-family: Georgia, serif; font-size: 28px; font-weight: 700; }
  .company-sub { margin-top: 4px; color: #6b7280; font-size: 12px; }
  .doc-meta { text-align: right; }
  .doc-title { color: #0f2a4a; font-size: 30px; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; }
  .status-badge {
    display: inline-block; margin-top: 8px; padding: 4px 9px;
    border: 1px solid #d1d5db; border-radius: 999px;
    color: #374151; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px;
  }
  .info-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-bottom: 24px; }
  .info-card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px 15px; min-height: 118px; }
  .label { color: #6b7280; font-size: 10px; font-weight: 800; letter-spacing: 1px; margin-bottom: 7px; text-transform: uppercase; }
  .value { color: #111827; }
  .value strong { color: #0f2a4a; font-size: 15px; }
  .summary-bar {
    display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 1px; overflow: hidden;
    border: 1px solid #d1d5db; border-radius: 8px; margin: 24px 0; background: #d1d5db;
  }
  .summary-cell { background: #f9fafb; padding: 14px 16px; }
  .summary-bar.breakdown { grid-template-columns: repeat(4, 1fr); margin-top: -12px; }
  .summary-bar.breakdown .summary-amount { font-size: 17px; }
  .summary-cell.cost { background: #0f2a4a; color: #ffffff; }
  .summary-cell.cost .label { color: #cbd5e1; }
  .summary-cell.cost .summary-amount { color: #ffffff; }
  .summary-cell.total { background: #0f2a4a; color: #ffffff; }
  .summary-cell.total .label { color: #cbd5e1; }
  .summary-amount { font-size: 20px; font-weight: 800; color: #0f2a4a; }
  .summary-cell.total .summary-amount { color: #ffffff; }
  .section { margin-top: 24px; }
  .section-title { color: #0f2a4a; font-size: 15px; font-weight: 800; margin-bottom: 10px; text-transform: uppercase; letter-spacing: 0.8px; }
  .scope-box { border-left: 4px solid #b68a35; background: #f9fafb; border-radius: 0 8px 8px 0; padding: 14px 16px; white-space: pre-wrap; }
  table { width: 100%; border-collapse: collapse; border: 1px solid #d1d5db; }
  th { background: #0f2a4a; color: #ffffff; padding: 9px 8px; text-align: left; font-size: 10px; letter-spacing: 0.8px; text-transform: uppercase; }
  td { padding: 9px 8px; border-top: 1px solid #e5e7eb; vertical-align: top; }
  .phase-row td { background: #eef2f7; color: #0f2a4a; font-size: 11px; font-weight: 800; letter-spacing: 0.7px; text-transform: uppercase; }
  .notes { display: block; margin-top: 3px; color: #6b7280; font-size: 11px; }
  /* Sits right under its line item, full table width, so a long note stays a line or two. */
  .internal-note-row td {
    border-top: 0; padding-top: 0; padding-bottom: 8px;
    color: #b45309; font-size: 11px; font-style: italic; white-space: pre-wrap;
  }
  .internal-note-row strong { font-style: normal; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  /* The labor/material/sub trio reads as one block that adds up to the unit cost beside it. */
  .split { background: #f8fafc; color: #334155; }
  th.split { background: #1e3a5f; color: #ffffff; }
  .split-last { border-right: 2px solid #cbd5e1; }
  th.split-last { border-right: 2px solid #1e3a5f; }
  .totals { width: 330px; margin: 18px 0 0 auto; border: 1px solid #d1d5db; border-radius: 8px; overflow: hidden; }
  .totals-row { display: flex; justify-content: space-between; gap: 18px; padding: 10px 13px; border-top: 1px solid #e5e7eb; }
  .totals-row:first-child { border-top: 0; }
  .totals-row.grand { background: #0f2a4a; color: #ffffff; font-size: 17px; font-weight: 800; }
  .terms-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 18px; }
  .terms-box { border: 1px solid #d1d5db; border-radius: 8px; padding: 14px 15px; }
  .terms-box ul { margin-left: 18px; }
  .terms-box li { margin-top: 6px; }
  .signature-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 38px; margin-top: 42px; }
  .sig-line { border-top: 1px solid #111827; padding-top: 7px; color: #6b7280; font-size: 11px; }
  footer { margin-top: 42px; padding-top: 14px; border-top: 1px solid #e5e7eb; color: #6b7280; font-size: 10px; text-align: center; }
  @media screen and (max-width: 760px) {
    .print-root { padding: 18px; }
    .letterhead, .info-grid, .terms-grid, .signature-grid { grid-template-columns: 1fr; }
    .doc-meta { text-align: left; }
    .summary-bar { grid-template-columns: 1fr; }
    .totals { width: 100%; }
  }
`

export default async function PrintProposalPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; estimateId: string }>
  searchParams: Promise<{ view?: string }>
}) {
  const { id, estimateId } = await params
  const { view } = await searchParams
  const isInternalView = view === 'internal'
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()

  const [{ data: perm }, { data: lead }, { data: estimate }, { data: lines }] = await Promise.all([
    admin.from('user_permissions').select('can_view').eq('user_id', user.id).eq('module', 'budget').single(),
    admin.from('leads').select('*').eq('id', id).single(),
    admin.from('estimates').select('*').eq('id', estimateId).eq('lead_id', id).single(),
    admin.from('estimate_lines').select('*').eq('estimate_id', estimateId).eq('lead_id', id)
      .order('sort_order').order('created_at'),
  ])

  if (!perm?.can_view) {
    return (
      <>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <div style={{ padding: '40px', color: '#991b1b', fontFamily: 'Arial, sans-serif' }}>
          You do not have permission to view proposals.
        </div>
      </>
    )
  }

  if (!lead || !estimate) notFound()

  const typedLead = lead as Lead
  const typedEstimate = estimate as Estimate
  const allLines = (lines ?? []) as EstimateLine[]

  const visibleLines = isInternalView ? allLines : allLines.filter(l => l.client_visible !== false)

  // Client display config. The internal view forces everything on so the estimator
  // always sees the full picture regardless of what the client is set to see.
  const clientDisplay = resolveProposalDisplay(typedEstimate)
  // Terms and the signature block are client-facing boilerplate, so even the internal
  // view follows whatever the estimator chose for this proposal.
  const disp: ProposalDisplay = isInternalView
    ? {
        ...INTERNAL_PROPOSAL_DISPLAY,
        showLineNumbers: clientDisplay.showLineNumbers,
        showTerms: clientDisplay.showTerms,
        showSignature: clientDisplay.showSignature,
        termsText: clientDisplay.termsText,
      }
    : clientDisplay

  const showLineDetails = disp.mode === 'itemized'
  // Whether any cost/markup column is exposed — drives the summary bar layout.
  const showCostColumns = disp.showUnitCost || disp.showMarkup
  // How a line is priced — labor + material + sub. Internal only: it is the builder's own
  // cost structure, and it is exactly what a client must never be handed.
  const showSplit = isInternalView
  // Columns before the labor/material/sub trio, and the price columns after it. The phase
  // header row spans them so its subtotals line up under the columns they total.
  const leadColCount =
    (disp.showLineNumbers ? 1 : 0) + 1 /* item */ + (disp.showCostCode ? 1 : 0) + (disp.showQtyUnit ? 2 : 0)
  const midColCount =
    (disp.showUnitCost ? 1 : 0) + (disp.showUnitPrice ? 1 : 0) + (disp.showMarkup ? 1 : 0)
  const detailColCount =
    leadColCount +
    (showSplit ? 3 : 0) +
    midColCount +
    (disp.showLineTotal ? 1 : 0)
  // Which of the three header cards are on — an empty row would leave a gap, and one or
  // two cards should stretch rather than sit in a three-up grid.
  const infoCards = [disp.showClientInfo, disp.showProjectInfo, disp.showProposalMeta].filter(Boolean).length
  const termsLines = splitTerms(disp.termsText)
  // A running number across the whole proposal, not restarted per phase.
  let lineNo = 0

  const groups = groupLines(visibleLines, disp.showPhases)
  const subtotal = visibleLines.reduce((sum, line) => sum + lineSubtotal(line), 0)
  const markup = visibleLines.reduce((sum, line) => sum + lineMarkup(line), 0)
  const total = subtotal + markup
  const costs = rollUpCosts(visibleLines)
  const proposalTitle = typedEstimate.title || typedEstimate.job_name || typedLead.title || `Estimate v${typedEstimate.version}`
  const statusLabel = typedEstimate.status === 'approved' ? 'Accepted' : typedEstimate.status
  const publicProposalHref = typedEstimate.public_token ? `/proposals/${typedEstimate.public_token}` : null
  const clientResponseDate = typedEstimate.client_approved_at || typedEstimate.client_rejected_at

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: isInternalView ? CSS + INTERNAL_CSS : CSS }} />
      <div className="print-root">
        <div className="toolbar no-print">
          <div>
            <strong>{isInternalView ? 'Internal view' : 'Client view'}</strong>
            <div className="muted">
              {isInternalView ? 'Showing all lines including internal-only items.' : 'Use print to save this proposal as a PDF.'}
            </div>
          </div>
          <div className="toolbar-actions">
            <a
              href={`?view=${isInternalView ? 'client' : 'internal'}`}
              style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                minHeight: '38px', borderRadius: '7px', padding: '0 14px',
                fontSize: '13px', fontWeight: 700, textDecoration: 'none', cursor: 'pointer',
                background: isInternalView ? '#d1fae5' : '#fef3c7',
                color: isInternalView ? '#065f46' : '#92400e',
                border: isInternalView ? '1px solid #6ee7b7' : '1px solid #fcd34d',
              }}
            >
              {isInternalView ? 'Switch to Client View' : 'Switch to Internal View'}
            </a>
            {publicProposalHref && (
              <a className="accept-link" href={publicProposalHref}>
                {typedEstimate.status === 'approved' ? 'View accepted proposal' : 'Accept online'}
              </a>
            )}
            <ProposalPrintControls internal={isInternalView} />
          </div>
        </div>

        {isInternalView && (
          <div style={{ background: '#fef9c3', border: '1px solid #fde047', borderRadius: '8px', padding: '10px 14px', marginBottom: '20px', fontSize: '12px', fontWeight: 700, color: '#854d0e', textTransform: 'uppercase', letterSpacing: '0.8px' }} className="no-print">
            INTERNAL VIEW — All lines shown including hidden items. Not for client distribution.
          </div>
        )}

        {disp.showHeaderText && typedEstimate.proposal_header_text && (
          <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '8px', padding: '14px 16px', marginBottom: '20px', fontSize: '13px', whiteSpace: 'pre-wrap', color: '#0c4a6e' }}>
            {typedEstimate.proposal_header_text}
          </div>
        )}

        {disp.showLetterhead && (
          <header className="letterhead">
            <div>
              <div className="company-name">JDC Construction</div>
              <div className="company-sub">General Contractor</div>
            </div>
            <div className="doc-meta">
              <div className="doc-title">Proposal</div>
              <div className="muted">Estimate v{typedEstimate.version}</div>
              {disp.showStatusBadge && <span className="status-badge">{statusLabel}</span>}
            </div>
          </header>
        )}

        {infoCards > 0 && (
          <section className="info-grid" style={{ gridTemplateColumns: `repeat(${infoCards}, 1fr)` }}>
            {disp.showClientInfo && (
              <div className="info-card">
                <div className="label">Prepared For</div>
                <div className="value">
                  <strong>{typedLead.client_name || 'Client'}</strong>
                  {typedLead.client_email && <><br />{typedLead.client_email}</>}
                  {typedLead.client_phone && <><br />{typedLead.client_phone}</>}
                </div>
              </div>
            )}
            {disp.showProjectInfo && (
              <div className="info-card">
                <div className="label">Project</div>
                <div className="value">
                  <strong>{proposalTitle}</strong>
                  {typedLead.address && <><br />{typedLead.address}</>}
                  {typedEstimate.job_type && <><br /><span className="muted">{typedEstimate.job_type}</span></>}
                </div>
              </div>
            )}
            {disp.showProposalMeta && (
              <div className="info-card">
                <div className="label">Proposal Details</div>
                <div className="value">
                  <strong>{fmtDate(typedEstimate.updated_at || typedEstimate.created_at)}</strong>
                  <br />Created {fmtDate(typedEstimate.created_at)}
                  <br />{visibleLines.length} line item{visibleLines.length === 1 ? '' : 's'}
                  {isInternalView && allLines.length !== visibleLines.length && (
                    <> ({allLines.length} total incl. internal)</>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {disp.showSummaryBar && (showCostColumns ? (
          <section className="summary-bar" style={disp.showGrandTotal ? undefined : { gridTemplateColumns: '1fr 1fr' }}>
            <div className="summary-cell">
              <div className="label">Subtotal</div>
              <div className="summary-amount">{fmtMoney(subtotal)}</div>
            </div>
            <div className="summary-cell">
              <div className="label">Markup</div>
              <div className="summary-amount">{fmtMoney(markup)}</div>
            </div>
            {disp.showGrandTotal && (
              <div className="summary-cell total">
                <div className="label">Proposal Total</div>
                <div className="summary-amount">{fmtMoney(total)}</div>
              </div>
            )}
          </section>
        ) : disp.showGrandTotal ? (
          <section className="summary-bar" style={{ gridTemplateColumns: '1fr' }}>
            <div className="summary-cell total">
              <div className="label">Proposal Total</div>
              <div className="summary-amount">{fmtMoney(total)}</div>
            </div>
          </section>
        ) : null)}

        {showSplit && (
          <section className="summary-bar breakdown">
            <div className="summary-cell">
              <div className="label">Labor</div>
              <div className="summary-amount">{fmtMoney(costs.labor)}</div>
            </div>
            <div className="summary-cell">
              <div className="label">Material</div>
              <div className="summary-amount">{fmtMoney(costs.material)}</div>
            </div>
            <div className="summary-cell">
              <div className="label">Sub</div>
              <div className="summary-amount">{fmtMoney(costs.sub)}</div>
            </div>
            <div className="summary-cell cost">
              <div className="label">Builder Cost</div>
              <div className="summary-amount">{fmtMoney(costs.labor + costs.material + costs.sub)}</div>
            </div>
          </section>
        )}

        {disp.showScope && typedEstimate.scope_text && (
          <section className="section">
            <h2 className="section-title">Scope Summary</h2>
            <div className="scope-box">{typedEstimate.scope_text}</div>
          </section>
        )}

        {showLineDetails && (
          <section className="section">
            <h2 className="section-title">Proposal Detail</h2>
            <table>
              <thead>
                <tr>
                  {disp.showLineNumbers && <th className="num" style={{ width: '34px' }}>#</th>}
                  <th>{disp.showItemTitle ? 'Description' : 'Item'}</th>
                  {disp.showCostCode && <th style={{ width: '76px' }}>Code</th>}
                  {disp.showQtyUnit && <th className="num" style={{ width: '64px' }}>Qty</th>}
                  {disp.showQtyUnit && <th style={{ width: '58px' }}>Unit</th>}
                  {showSplit && <th className="num split" style={{ width: '86px' }}>Labor</th>}
                  {showSplit && <th className="num split" style={{ width: '86px' }}>Material</th>}
                  {showSplit && <th className="num split split-last" style={{ width: '86px' }}>Sub</th>}
                  {disp.showUnitCost && <th className="num" style={{ width: '96px' }}>Unit Cost</th>}
                  {disp.showUnitPrice && <th className="num" style={{ width: '96px' }}>Unit Price</th>}
                  {disp.showMarkup && <th className="num" style={{ width: '74px' }}>Markup</th>}
                  {disp.showLineTotal && <th className="num" style={{ width: '106px' }}>Total</th>}
                </tr>
              </thead>
              <tbody>
                {groups.length === 0 ? (
                  <tr><td colSpan={detailColCount} className="muted">No proposal line items have been added.</td></tr>
                ) : (
                  groups.map((group, gi) => (
                    <Fragment key={group.phase || `group-${gi}`}>
                      {disp.showPhases && group.phase && (
                        <tr className="phase-row">
                          {showSplit && disp.showPhaseSubtotals ? (
                            <>
                              <td colSpan={leadColCount}>{group.phase}</td>
                              <td className="num split">{fmtMoney(group.breakdown.labor)}</td>
                              <td className="num split">{fmtMoney(group.breakdown.material)}</td>
                              <td className="num split split-last">{fmtMoney(group.breakdown.sub)}</td>
                              {midColCount > 0 && <td colSpan={midColCount} />}
                              {disp.showLineTotal && <td className="num">{fmtMoney(group.total)}</td>}
                            </>
                          ) : (
                            <>
                              <td colSpan={disp.showPhaseSubtotals && disp.showLineTotal ? Math.max(detailColCount - 1, 1) : detailColCount}>{group.phase}</td>
                              {disp.showPhaseSubtotals && disp.showLineTotal && (
                                <td className="num">{fmtMoney(group.total)}</td>
                              )}
                            </>
                          )}
                        </tr>
                      )}
                      {group.lines.map(line => {
                        const isLineHidden = line.client_visible === false
                        return (
                          <Fragment key={line.id}>
                          <tr style={isLineHidden ? { background: '#fef9c3' } : {}}>
                            {disp.showLineNumbers && <td className="num muted">{++lineNo}</td>}
                            <td>
                              {disp.showItemTitle && <span>{line.description}</span>}
                              {isLineHidden && (
                                <span style={{ marginLeft: '8px', fontSize: '10px', fontWeight: 700, background: '#fde047', color: '#713f12', padding: '1px 6px', borderRadius: '4px' }}>
                                  INTERNAL
                                </span>
                              )}
                              {disp.showDescription && line.notes && <span className="notes">{line.notes}</span>}
                              {disp.showDescription && line.allowance && <span className="notes">Allowance: {line.allowance}</span>}
                            </td>
                            {disp.showCostCode && <td>{line.cost_code || '-'}</td>}
                            {disp.showQtyUnit && <td className="num">{fmtQty(Number(line.quantity))}</td>}
                            {disp.showQtyUnit && <td>{line.uom}</td>}
                            {showSplit && <td className="num split">{fmtMoney(Number(line.labor_cost ?? 0))}</td>}
                            {showSplit && <td className="num split">{fmtMoney(Number(line.material_cost ?? 0))}</td>}
                            {showSplit && <td className="num split split-last">{fmtMoney(Number(line.sub_cost ?? 0))}</td>}
                            {disp.showUnitCost && <td className="num">{fmtMoney(Number(line.unit_cost))}</td>}
                            {disp.showUnitPrice && <td className="num">{fmtMoney(clientUnitPrice(line))}</td>}
                            {disp.showMarkup && <td className="num">{Number(line.markup_pct)}%</td>}
                            {disp.showLineTotal && <td className="num">{fmtMoney(lineTotal(line))}</td>}
                          </tr>
                          {/* Internal note gets its own full-width row. Inside the narrow
                              Description cell it wrapped into a tall strip that stretched the
                              whole line item down the page. */}
                          {isInternalView && line.internal_note && (
                            <tr className="internal-note-row" style={isLineHidden ? { background: '#fef9c3' } : {}}>
                              <td colSpan={detailColCount}>
                                <strong>Internal note:</strong> {line.internal_note}
                              </td>
                            </tr>
                          )}
                          </Fragment>
                        )
                      })}
                    </Fragment>
                  ))
                )}
              </tbody>
            </table>
            {disp.showTotalsBlock && (
              <div className="totals">
                {showSplit && <div className="totals-row"><span>Labor</span><strong>{fmtMoney(costs.labor)}</strong></div>}
                {showSplit && <div className="totals-row"><span>Material</span><strong>{fmtMoney(costs.material)}</strong></div>}
                {showSplit && <div className="totals-row"><span>Sub</span><strong>{fmtMoney(costs.sub)}</strong></div>}
                {showCostColumns && <div className="totals-row"><span>Subtotal</span><strong>{fmtMoney(subtotal)}</strong></div>}
                {showCostColumns && <div className="totals-row"><span>Markup</span><strong>{fmtMoney(markup)}</strong></div>}
                {disp.showGrandTotal && <div className="totals-row grand"><span>Total</span><span>{fmtMoney(total)}</span></div>}
              </div>
            )}
          </section>
        )}

        {disp.showNotes && typedEstimate.notes && (
          <section className="section">
            <h2 className="section-title">Notes</h2>
            <div className="scope-box">{typedEstimate.notes}</div>
          </section>
        )}

        {disp.showFooterText && typedEstimate.proposal_footer_text && (
          <section className="section">
            <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '14px 16px', fontSize: '13px', whiteSpace: 'pre-wrap', color: '#374151' }}>
              {typedEstimate.proposal_footer_text}
            </div>
          </section>
        )}

        {(disp.showTerms || disp.showSignature) && (
          <section className="section page-break">
            <h2 className="section-title">
              {disp.showTerms && disp.showSignature ? 'Terms and Acceptance' : disp.showTerms ? 'Terms' : 'Acceptance'}
            </h2>
            {disp.showTerms && (
              <div className="terms-grid">
                <div className="terms-box">
                  <div className="label">Proposal Terms</div>
                  <ul>
                    {termsLines.map((term, i) => <li key={i}>{term}</li>)}
                  </ul>
                </div>
                <div className="terms-box">
                  <div className="label">Acceptance</div>
                  {clientResponseDate ? (
                    <p>
                      Client response recorded on {fmtDate(clientResponseDate)}
                      {typedEstimate.client_name ? ` by ${typedEstimate.client_name}` : ''}.
                      {typedEstimate.client_signature ? ` Signature: ${typedEstimate.client_signature}.` : ''}
                      {typedEstimate.client_response_note ? ` Note: ${typedEstimate.client_response_note}` : ''}
                    </p>
                  ) : (
                    <p>
                      By signing below, the client authorizes JDC Construction to proceed with preparing the work
                      described in this proposal. Online acceptance can be completed through the public proposal
                      review link when available.
                    </p>
                  )}
                </div>
              </div>
            )}
            {disp.showSignature && (
              <div className="signature-grid">
                <div>
                  <div className="sig-line">Client Signature</div>
                  <div style={{ height: '34px' }} />
                  <div className="sig-line">Printed Name</div>
                </div>
                <div>
                  <div className="sig-line">Date</div>
                  <div style={{ height: '34px' }} />
                  <div className="sig-line">JDC Construction Representative</div>
                </div>
              </div>
            )}
          </section>
        )}

        {disp.showPageFooter && (
          <footer>
            JDC Construction - Proposal for {typedLead.title}. This printable page is intended for client review,
            signature, and browser Save as PDF workflows.
          </footer>
        )}
      </div>
    </>
  )
}
