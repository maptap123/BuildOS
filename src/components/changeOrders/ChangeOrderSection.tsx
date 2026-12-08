import { Great_Vibes } from 'next/font/google'
import { CheckCircle, ClipboardPen, Download } from 'lucide-react'
import { COMPANY_NAME, money } from '@/lib/contracts/wording'
import { CHANGE_ORDER_CONSENT_TEXT, type ChangeOrderSummary } from '@/lib/changeOrders/wording'
import type { ChangeOrderRef } from '@/lib/customerPages/view'
import { ContractSignForm } from '@/app/proposals/[token]/ContractSignForm'
import { DeclineChangeOrder } from './DeclineChangeOrder'

const signatureFont = Great_Vibes({ weight: '400', subsets: ['latin'], display: 'swap' })

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })

interface Props {
  id?: string
  coNumber: string
  title: string
  status: ChangeOrderRef['status']
  clauses: string[]
  summary: ChangeOrderSummary
  ownerNames: string
  jdcSignerName: string
  signed: { names: string; at: string } | null
  /** The version the Homeowner is reading; signing is refused if the office changed it since. */
  seen: string
  signUrl: string
  pdfUrl: string
}

/** One Change Order for the Homeowner: what changes, the money, JDC's signature and the sign box. */
export function ChangeOrderSection({ id, coNumber, title, status, clauses, summary, ownerNames, jdcSignerName, signed, seen, signUrl, pdfUrl }: Props) {
  return (
    <div id={id} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden scroll-mt-4">
      <div className="bg-[#0f2a4a] px-6 py-5 flex items-center gap-3">
        <ClipboardPen className="text-blue-300 shrink-0" size={22} />
        <div>
          <p className="text-blue-300 text-xs font-semibold uppercase tracking-widest mb-0.5">Change order {coNumber}</p>
          <h2 className="text-white text-xl font-bold leading-snug">{title}</h2>
        </div>
      </div>

      <div className="px-6 py-6 space-y-4">
        {clauses.map((c, i) => (
          <p key={i} className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{c}</p>
        ))}

        <div className="border border-gray-200 rounded-xl divide-y divide-gray-100 text-sm">
          {summary.previousTotal !== null && (
            <div className="flex justify-between px-4 py-2.5">
              <span className="text-gray-600">Contract price before this change</span>
              <span className="tabular-nums text-gray-800">{money(summary.previousTotal)}</span>
            </div>
          )}
          <div className="flex justify-between px-4 py-2.5">
            <span className="text-gray-600">This change</span>
            <span className="tabular-nums font-semibold text-gray-800">
              {summary.change === 0 ? 'No change' : `${summary.change > 0 ? '+' : '−'}${money(Math.abs(summary.change))}`}
            </span>
          </div>
          {summary.newTotal !== null && (
            <div className="flex justify-between px-4 py-2.5 bg-gray-50">
              <span className="font-semibold text-gray-800">New contract price</span>
              <span className="tabular-nums font-bold text-gray-900">{money(summary.newTotal)}</span>
            </div>
          )}
        </div>

        <section className="grid gap-4 sm:grid-cols-2 pt-2">
          <div className="rounded-xl border border-gray-200 px-4 py-3">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">{COMPANY_NAME}</p>
            <p className={`${signatureFont.className} text-4xl text-[#0f2a4a] leading-tight mt-1`}>{jdcSignerName}</p>
            <p className="text-xs text-gray-500 border-t border-gray-200 pt-1 mt-1">{jdcSignerName}, for {COMPANY_NAME}</p>
          </div>
          <div className="rounded-xl border border-gray-200 px-4 py-3">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Owner</p>
            {signed ? (
              <>
                <p className="text-lg font-semibold text-gray-800 mt-2">{signed.names}</p>
                <p className="text-xs text-gray-500 border-t border-gray-200 pt-1 mt-2">Signed {longDate(signed.at)}</p>
              </>
            ) : (
              <p className="text-sm text-gray-500 mt-2">{ownerNames}: signature below</p>
            )}
          </div>
        </section>
      </div>

      <div className="border-t border-gray-100 px-6 py-6">
        {signed ? (
          <div className="flex flex-col items-center gap-3 py-2 text-center">
            <CheckCircle className="text-green-500" size={40} />
            <p className="font-semibold text-green-700 text-lg">Change order signed</p>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0f2a4a] px-5 py-3 text-sm font-semibold text-white hover:bg-[#17375f]"
            >
              <Download size={16} />
              Download signed change order (PDF)
            </a>
          </div>
        ) : status === 'approved' ? (
          <p className="text-center text-sm text-gray-600">This change was approved with JDC. Nothing more is needed from you.</p>
        ) : (
          <div className="space-y-4">
            {status === 'declined' && (
              <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2 text-center">
                You declined this change. We’ll be in touch. If you change your mind, you can still sign below.
              </p>
            )}
            <ContractSignForm
              signUrl={signUrl}
              ownerNames={ownerNames}
              intro="Please read the change order above. Signing agrees to this change and its price."
              buttonLabel="Sign change order"
              consentText={CHANGE_ORDER_CONSENT_TEXT}
              action="sign"
              extra={{ seen }}
            />
            {status === 'awaiting' && <DeclineChangeOrder url={signUrl} />}
          </div>
        )}
      </div>
    </div>
  )
}
