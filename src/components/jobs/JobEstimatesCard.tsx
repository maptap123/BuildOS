import Link from 'next/link'
import { FileText, Printer, ChevronRight } from 'lucide-react'
import { clientLineTotal } from '@/lib/estimates/proposalDisplay'

export interface JobEstimateSummary {
  id: string
  title: string | null
  version: number
  status: string
  /** Client price: marked-up, client-visible lines — what the proposal shows. */
  price: number
  lineCount: number
}

type LineRow = { quantity: number | string; unit_cost: number | string; markup_pct: number | string; client_visible: boolean | null }

/** Summarise estimate rows (with embedded lines) for the card. */
export function summarizeEstimates(
  rows: { id: string; title: string | null; version: number; status: string; estimate_lines: LineRow[] }[],
): JobEstimateSummary[] {
  return rows.map(e => ({
    id: e.id,
    title: e.title,
    version: e.version,
    status: e.status,
    lineCount: e.estimate_lines.length,
    price: e.estimate_lines
      .filter(l => l.client_visible !== false)
      .reduce((s, l) => s + clientLineTotal(l), 0),
  }))
}

const STATUS_COLOR: Record<string, string> = {
  draft:    'bg-gray-100 text-gray-600',
  sent:     'bg-blue-100 text-blue-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  voided:   'bg-gray-100 text-gray-400',
}

const fmtCurrency = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)

/**
 * The job's estimates and proposals. They are the same rows as on the lead the
 * job came from — editing or deleting one here changes it there too.
 * Office only: the caller gates this on estimates/budget view (crew never see money).
 */
export function JobEstimatesCard({
  jobId,
  leadId,
  estimates,
}: {
  jobId: string
  leadId: string | null
  estimates: JobEstimateSummary[]
}) {
  return (
    <div className="bg-white rounded-xl border border-border p-5 md:col-span-2">
      <div className="flex items-center justify-between mb-1">
        <h3 className="font-display font-semibold text-navy-900 text-base">Estimates &amp; Proposals</h3>
        <Link href={`/jobs/${jobId}/estimates`} className="text-xs text-gold-600 hover:text-gold-700 font-medium">
          All estimates →
        </Link>
      </div>
      <p className="text-xs text-gray-400 mb-4">
        {leadId ? (
          <>Shared with the <Link href={`/leads/${leadId}`} className="underline hover:text-gray-600">lead</Link> — a change here shows there too.</>
        ) : 'Start one from the Estimates page.'}
      </p>

      {estimates.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-6 text-gray-400 text-sm gap-2">
          <FileText size={28} className="text-gray-200" />
          No estimates yet
        </div>
      ) : (
        <ul className="divide-y divide-gray-100">
          {estimates.map(e => {
            const name = e.title ?? `Estimate v${e.version}`
            const statusCls = STATUS_COLOR[e.status] ?? 'bg-gray-100 text-gray-600'
            const builder = leadId ? `/leads/${leadId}/estimate` : `/jobs/${jobId}/estimates`
            const print = leadId ? `/leads/${leadId}/proposals/${e.id}/print` : null
            return (
              <li key={e.id}>
                {/* Mobile: one big tap target into the builder */}
                <Link href={builder} className="md:hidden flex items-center gap-3 py-3 active:bg-gray-50">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-navy-900 truncate">{name}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-full ${statusCls}`}>{e.status}</span>
                      <span className="text-xs text-gray-500">{fmtCurrency(e.price)}</span>
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-gray-300 shrink-0" />
                </Link>

                {/* Desktop: row with builder + proposal links */}
                <div className="hidden md:flex items-center gap-4 py-2.5">
                  <div className="flex-1 min-w-0 flex items-center gap-2">
                    <span className="text-sm font-medium text-navy-900 truncate">{name}</span>
                    <span className={`text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full ${statusCls}`}>{e.status}</span>
                    <span className="text-[11px] text-gray-400">v{e.version}</span>
                  </div>
                  <span className="text-xs text-gray-500 w-20 text-right">{e.lineCount} line{e.lineCount !== 1 ? 's' : ''}</span>
                  <span className="text-sm font-semibold text-navy-900 w-24 text-right">{fmtCurrency(e.price)}</span>
                  <div className="flex items-center gap-3 w-44 justify-end">
                    {print && (
                      <Link href={print} target="_blank" className="flex items-center gap-1 text-xs text-gray-500 hover:text-navy-900">
                        <Printer size={12} /> Proposal
                      </Link>
                    )}
                    <Link href={builder} className="text-xs text-gold-600 hover:text-gold-700 font-medium">
                      Open builder →
                    </Link>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
