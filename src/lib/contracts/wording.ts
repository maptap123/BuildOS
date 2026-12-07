// JDC's standard homeowner contract ("Construction Contract Proposal"), copied word for
// word from JDC Blank Contract.pdf (SharePoint, 2026-08-19). See docs/contract-wording-source.md.
// August approved this wording as-is on 2026-12-05; the same wording is used in every state.
// Shared by the server and the browser: keep it free of server-only imports.

export const CONTRACT_TITLE = 'Construction Contract Proposal'
export const COMPANY_NAME = 'JDC Remodeling, LLC'
export const WORDING_VERSION = '2026-08-19'

export const CONSENT_TEXT =
  'I agree to sign this contract electronically. I confirm that my action here represents my electronic signature and is binding.'

export interface ContractPayment {
  amount: number
  when: string
}

export interface ContractFields {
  ownerNames: string
  siteAddress: string
  siteCityLine: string
  specReference: string
  contractAmount: number
  payments: ContractPayment[]
}

export const DEPOSIT_WHEN = 'upon execution of the contract'
export const BALANCE_WHEN = 'balance upon substantial completion, plus any agreed upon extras'
/** Standard wording for the payments between the deposit and the balance, in order. */
export const MIDDLE_WHENS = ['when ordering materials', 'when project begins', 'when drywall is finished']
export const DEFAULT_DEPOSIT = 500

export const money = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(n)

const cents = (n: number) => Math.round(n * 100) / 100

/**
 * The standard Payment Schedule: a $500 deposit, then the rest of the price split evenly
 * in whole dollars, with the leftover dollars and cents on the last (balance) payment.
 * With one payment the whole price is due on completion; with two, deposit + balance.
 */
export function splitPayments(contractAmount: number, count: number, deposit = DEFAULT_DEPOSIT): ContractPayment[] {
  const total = cents(Math.max(0, contractAmount))
  const n = Math.max(1, Math.min(12, Math.floor(count)))
  if (n === 1) return [{ amount: total, when: BALANCE_WHEN }]
  const dep = Math.min(cents(deposit), total)
  const rest = cents(total - dep)
  const each = Math.floor(rest / (n - 1))
  const payments: ContractPayment[] = [{ amount: dep, when: DEPOSIT_WHEN }]
  for (let i = 0; i < n - 2; i++) {
    payments.push({ amount: each, when: MIDDLE_WHENS[i] ?? MIDDLE_WHENS[MIDDLE_WHENS.length - 1] })
  }
  payments.push({ amount: cents(rest - each * (n - 2)), when: BALANCE_WHEN })
  return payments
}

/** Re-fits the last (balance) payment so the schedule always adds up to the price. */
export function rebalance(contractAmount: number, payments: ContractPayment[]): ContractPayment[] {
  if (payments.length === 0) return payments
  const head = payments.slice(0, -1).map(p => ({ ...p, amount: cents(Number(p.amount) || 0) }))
  const used = head.reduce((s, p) => s + p.amount, 0)
  const last = payments[payments.length - 1]
  return [...head, { ...last, amount: cents(contractAmount - used) }]
}

export function paymentsProblem(contractAmount: number, payments: ContractPayment[]): string | null {
  if (payments.length === 0) return 'Add at least one payment.'
  if (payments.some(p => !(Number(p.amount) >= 0))) return 'Every payment needs an amount.'
  if (payments.some(p => !p.when.trim())) return 'Every payment needs a "when".'
  const sum = cents(payments.reduce((s, p) => s + Number(p.amount), 0))
  if (Math.abs(sum - cents(contractAmount)) > 0.009) {
    return `The payments add up to ${money(sum)}, but the price is ${money(contractAmount)}.`
  }
  return null
}

/** "$500.00 upon execution of the contract, $12,261.00 when ordering materials, ... and balance upon substantial completion" */
export function paymentSentence(payments: ContractPayment[]): string {
  return payments
    .map((p, i) => {
      const isLast = i === payments.length - 1 && payments.length > 1
      const when = p.when.trim()
      return `${isLast ? 'and ' : ''}${money(p.amount)} ${when}`
    })
    .join(', ')
}

const withExtras = (s: string) => (/agreed upon extras/i.test(s) ? s : `${s}, plus any agreed upon extras`)

/** The contract's clauses with the blanks filled in, in order. */
export function contractClauses(f: ContractFields): string[] {
  const owners = f.ownerNames.trim() || '________________'
  const place = [f.siteAddress.trim(), f.siteCityLine.trim()].filter(Boolean).join(', ') || '________________'
  return [
    `We herewith submit proposal for materials and labor to be supplied at the sole request and order of: ${owners} hereinafter referred to as "OWNER" for work to be performed at premises set forth below, according to the following terms and specifications: ${place}`,
    `(Specifications are as stated in the ${f.specReference})`,
    'All materials are guaranteed to be as specified and to carry manufacturer\'s warranty.',
    'All work will be completed in a neat and workmanlike manner (conforming to and remedied as per the Indiana Quality Assurance Building Standards manual).',
    'In the event a dispute arises regarding satisfaction of workmanship, materials and/or other, both parties agree to bind themselves over to arbitration by a qualified arbitrator chosen by the Indiana Builders Association and will abide by the findings and resolutions.',
    'Our labor comes with a one (1) year warranty.',
    'Any alteration or deviation from above specifications involving extra labor and/or material costs will become an extra charge over the below agreed amount.',
    'Agreements made with mechanics or subcontractors on the job are not recognized. No statement, arrangement or understanding, expressed or implied not contained herein will be recognized.',
    'The parties acknowledge that the contract price is based on the prices of materials as of the date hereof. If the price of any material to be used in the work increases by more than five percent from the price used in determining the contract price, the contract price is subject to being increased to account for the increase in the price of such materials. In the event of any such increases, Contractor shall notify Owner and the parties shall seek to adjust the contract price pursuant to a written change order to be signed by both parties. If the parties are unable to mutually agree to an adjusted contract price, then either party may terminate this Contract by providing written notice to the other party, in which event this Contract shall be deemed terminated. Owner shall be liable for its nonrefundable Deposit, for any work that Contractor has performed through the date of cancellation, and for any materials ordered or subcontractors retained through the time of cancellation.',
    `${COMPANY_NAME} is not responsible for delays due to back ordered materials or circumstances beyond our control.`,
    `We propose to furnish and install the above complete in accordance with the above specifications for the sum of ${money(f.contractAmount)} dollars. Payment to be made as follows: ${withExtras(paymentSentence(f.payments))}. Any extras will be made through a change order.`,
    'The foregoing terms, specifications and conditions are satisfactory and are hereby agreed to. You are authorized to do the work as specified and payment will be as outlined above. The owner upon signing this agreement represents and warrants that he/she is the owner of the premises, and that he/she has read this agreement and agrees also to pay, after thirty (30) days of completion, a 1-1/2% service charge per month on any unpaid balance.',
  ]
}
