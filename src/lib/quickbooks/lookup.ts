/**
 * Live, read-only QuickBooks lookups by name, for Fixer. Everything goes through
 * the GET-only client, so nothing here can change QuickBooks.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { getQBClient, loadTokens, refreshTokenIfNeeded } from './client'

type Row = Record<string, unknown> & {
  Id?: string
  DisplayName?: string
  Active?: boolean
  Balance?: number
  DocNumber?: string
  TxnDate?: string
  DueDate?: string
  TotalAmt?: number
  TxnStatus?: string
  CustomerRef?: { name?: string }
  VendorRef?: { name?: string }
}

/** Keeps only what can appear in a name, then escapes it for QuickBooks' query language. */
export const qbName = (value: unknown) =>
  String(value ?? '').replace(/[^\p{L}\p{N} &.'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/'/g, "\\'")

export async function searchQuickBooks(admin: SupabaseClient, name: unknown) {
  const like = qbName(name)
  if (like.length < 2) throw new Error('A customer or vendor name is required')
  // Token errors carry Intuit's response, which has no business in a chat.
  const tokens = await loadTokens(admin).then(found => refreshTokenIfNeeded(admin, found)).catch(err => {
    console.error('[quickbooks lookup]', err)
    throw new Error('Could not connect to QuickBooks')
  })
  const { qbFetch } = getQBClient(tokens)
  const query = async (entity: string, rest: string) => {
    const res = await qbFetch(`/query?query=${encodeURIComponent(`SELECT * FROM ${entity} ${rest}`)}&minorversion=65`)
    if (!res.ok) throw new Error('QuickBooks did not answer that lookup')
    return ((await res.json()).QueryResponse?.[entity] ?? []) as Row[]
  }
  const named = `WHERE DisplayName LIKE '%${like}%' AND Active IN (true, false) MAXRESULTS 8`
  const [customers, vendors] = await Promise.all([query('Customer', named), query('Vendor', named)])

  const ids = (rows: Row[]) => rows.map(r => `'${String(r.Id).replace(/\D/g, '')}'`).join(',')
  const recent = 'ORDERBY TxnDate DESC MAXRESULTS 20'
  const forCustomers = (entity: string) =>
    customers.length ? query(entity, `WHERE CustomerRef IN (${ids(customers)}) ${recent}`) : Promise.resolve([])
  const [estimates, invoices, payments, bills] = await Promise.all([
    forCustomers('Estimate'),
    forCustomers('Invoice'),
    forCustomers('Payment'),
    vendors.length ? query('Bill', `WHERE VendorRef IN (${ids(vendors)}) ${recent}`) : Promise.resolve([]),
  ])

  const document = (r: Row) => ({
    who: r.CustomerRef?.name ?? r.VendorRef?.name,
    number: r.DocNumber, date: r.TxnDate, due: r.DueDate, total: r.TotalAmt, open_balance: r.Balance, status: r.TxnStatus,
  })
  const party = (r: Row) => ({ name: r.DisplayName, open_balance: r.Balance, active: r.Active })
  return {
    searched_for: String(name),
    customers: customers.map(party),
    vendors: vendors.map(party),
    estimates: estimates.map(document),
    invoices: invoices.map(document),
    payments_received: payments.map(document),
    vendor_bills: bills.map(document),
    note: 'Live from QuickBooks. Up to 20 of the newest of each kind.',
  }
}
