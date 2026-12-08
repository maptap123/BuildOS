// What a Homeowner agrees to when they sign a Change Order on their Customer Page.
// The contract's own Payment Schedule already ends with "balance upon substantial
// completion, plus any agreed upon extras", so a Change Order is paid with that balance.
// Shared by the server and the browser: keep it free of server-only imports.

import { COMPANY_NAME, money } from '@/lib/contracts/wording'

export type ChangeOrderType = 'additive' | 'deductive' | 'neutral'

export const CHANGE_ORDER_CONSENT_TEXT =
  'I agree to sign this change order electronically. I confirm that my action here represents my electronic signature and is binding.'

const cents = (n: number) => Math.round(n * 100) / 100

export interface ChangeOrderMoney {
  type: ChangeOrderType
  amount: number
  /** The signed Contract's price (the Job's contract amount), or null when there isn't one. */
  contractAmount: number | null
  /** The signed effect of the Job's earlier approved Change Orders (deductions negative). */
  priorChanges: number
}

export interface ChangeOrderSummary {
  /** This change's effect on the price: positive adds, negative takes off. */
  change: number
  previousTotal: number | null
  newTotal: number | null
}

/** The signed effect of one Change Order on the project price. */
export function signedChange(type: ChangeOrderType, amount: number): number {
  if (type === 'neutral') return 0
  const a = cents(Math.abs(Number(amount) || 0))
  return type === 'deductive' ? -a : a
}

export function changeOrderSummary(m: ChangeOrderMoney): ChangeOrderSummary {
  const change = signedChange(m.type, m.amount)
  if (m.contractAmount === null) return { change, previousTotal: null, newTotal: null }
  const previousTotal = cents(m.contractAmount + m.priorChanges)
  return { change, previousTotal, newTotal: cents(previousTotal + change) }
}

export interface ChangeOrderTerms {
  coNumber: string
  title: string
  description: string | null
  ownerNames: string
  siteAddress: string
  /** When the Homeowner signed the Contract this changes; null when none is on file. */
  contractSignedAt: string | null
  summary: ChangeOrderSummary
}

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })

/** The Change Order's wording, one paragraph per entry. */
export function changeOrderClauses(t: ChangeOrderTerms): string[] {
  const agreement = t.contractSignedAt
    ? `the Construction Contract between ${COMPANY_NAME} and ${t.ownerNames}, signed ${longDate(t.contractSignedAt)},`
    : `the agreement between ${COMPANY_NAME} and ${t.ownerNames}`
  const out = [`Change Order ${t.coNumber} changes ${agreement} for the work at ${t.siteAddress}.`]

  const work = [t.title.trim().replace(/[.!?]+$/, ''), t.description?.trim()].filter(Boolean).join('. ')
  out.push(`The change: ${work}${/[.!?]$/.test(work) ? '' : '.'}`)

  const { change, previousTotal, newTotal } = t.summary
  const totals = previousTotal !== null && newTotal !== null
    ? `, from ${money(previousTotal)} to ${money(newTotal)}` : ''
  if (change > 0) {
    out.push(`This change adds ${money(change)} to the contract price${totals}. The amount is added to the final balance payment, due upon substantial completion.`)
  } else if (change < 0) {
    out.push(`This change takes ${money(-change)} off the contract price${totals}. The amount is taken off the final balance payment.`)
  } else {
    out.push('This change does not change the contract price.')
  }
  out.push('All other terms of the contract stay the same.')
  return out
}
