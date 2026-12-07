import { Great_Vibes } from 'next/font/google'
import { CheckCircle, Download, FileSignature } from 'lucide-react'
import { COMPANY_NAME, money, type ContractPayment } from '@/lib/contracts/wording'
import { ContractSignForm } from './ContractSignForm'

const signatureFont = Great_Vibes({ weight: '400', subsets: ['latin'], display: 'swap' })

interface Props {
  token: string
  title: string
  clauses: string[]
  payments: ContractPayment[]
  ownerNames: string
  jdcSignerName: string
  signed: { names: string; at: string } | null
  /** Where to sign and fetch the PDF; defaults to the Estimate's client link. */
  signUrl?: string
  pdfUrl?: string
}

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })

/** The Contract on the Customer Page: wording, Payment Schedule, JDC's signature and the sign box. */
export function ContractSection({ token, title, clauses, payments, ownerNames, jdcSignerName, signed, signUrl, pdfUrl }: Props) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="bg-[#0f2a4a] px-6 py-5 flex items-center gap-3">
        <FileSignature className="text-blue-300 shrink-0" size={22} />
        <div>
          <p className="text-blue-300 text-xs font-semibold uppercase tracking-widest mb-0.5">Contract</p>
          <h2 className="text-white text-xl font-bold leading-snug">{title}</h2>
        </div>
      </div>

      <div className="px-6 py-6 space-y-4">
        {clauses.map((c, i) => (
          <p key={i} className="text-sm text-gray-700 leading-relaxed">{c}</p>
        ))}

        <section className="pt-2">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Payment schedule</p>
          <div className="border border-gray-200 rounded-xl divide-y divide-gray-100">
            {payments.map((p, i) => (
              <div key={i} className="flex items-start justify-between gap-4 px-4 py-2.5 text-sm">
                <span className="text-gray-700">
                  <span className="text-gray-400 tabular-nums mr-2">{i + 1}.</span>
                  {p.when}
                </span>
                <span className="font-semibold text-gray-800 tabular-nums whitespace-nowrap">{money(p.amount)}</span>
              </div>
            ))}
          </div>
        </section>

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
            <p className="font-semibold text-green-700 text-lg">Contract signed</p>
            <p className="text-sm text-gray-500">Thank you. A copy has been saved for both of us.</p>
            <a
              href={pdfUrl ?? `/api/proposals/client/${token}/contract-pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0f2a4a] px-5 py-3 text-sm font-semibold text-white hover:bg-[#17375f]"
            >
              <Download size={16} />
              Download signed contract (PDF)
            </a>
          </div>
        ) : (
          <ContractSignForm signUrl={signUrl ?? `/api/proposals/client/${token}`} ownerNames={ownerNames} />
        )}
      </div>
    </div>
  )
}
