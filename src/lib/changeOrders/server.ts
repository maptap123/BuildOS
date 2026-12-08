import type { SupabaseClient } from '@supabase/supabase-js'
import { absoluteUrl } from '@/lib/appUrl'
import { sendCustomerEmail, escapeHtml } from '@/lib/email/customerMail'
import { postOfficeChat } from '@/lib/contracts/server'
import { parseSigners, requestOrigin } from '@/lib/contracts/signRequest'
import { renderContractPdf, type ContractSnapshot, type SignedParty } from '@/lib/contracts/pdf'
import { COMPANY_NAME, money } from '@/lib/contracts/wording'
import type { ChangeOrderRef } from '@/lib/customerPages/view'
import {
  CHANGE_ORDER_CONSENT_TEXT, changeOrderClauses, changeOrderSummary, signedChange,
  type ChangeOrderSummary, type ChangeOrderType,
} from './wording'

// A Homeowner signs a Change Order from a public link (their Customer Page, or the older
// /co/<token> link), the same way as the Contract. Once signed it is frozen in the database.

type Admin = SupabaseClient

export interface ChangeOrderRow {
  id: string
  job_id: string
  co_number: string
  title: string
  description: string | null
  status: 'draft' | 'submitted' | 'approved' | 'rejected' | 'voided'
  type: ChangeOrderType
  amount: number
  client_token: string | null
  client_approved_at: string | null
  client_rejected_at: string | null
  created_by: string
  signers: SignedParty[] | null
  signed_at: string | null
  signed_ip: string | null
  wording_snapshot: (ContractSnapshot & { summary: ChangeOrderSummary }) | null
  pdf_path: string | null
  updated_at: string
}

export const CHANGE_ORDER_SELECT = `id, job_id, co_number, title, description, status, type, amount, client_token,
  client_approved_at, client_rejected_at, created_by, signers, signed_at, signed_ip, wording_snapshot, pdf_path, updated_at`

/** Where a Change Order stands for the Homeowner. Drafts and voided ones are never offered. */
export function customerStatus(co: Pick<ChangeOrderRow, 'status' | 'signed_at' | 'client_rejected_at'>): ChangeOrderRef['status'] {
  if (co.signed_at) return 'signed'
  if (co.status === 'approved') return 'approved'
  if (co.status === 'submitted') return co.client_rejected_at ? 'declined' : 'awaiting'
  return 'not_offered'
}

/* eslint-disable @typescript-eslint/no-explicit-any */
interface JobParty {
  jobName: string; ownerNames: string; siteAddress: string; email: string
  contractSignedAt: string | null; contractAmount: number | null
  /** JDC's signer on the Job's (first) signed Contract: Lisa Cox. */
  jdcSignerName: string
}

async function jobParty(admin: Admin, jobId: string): Promise<JobParty> {
  const [{ data: job }, { data: contract }] = await Promise.all([
    admin.from('jobs').select('name, client_name, client_email, site_address, city, state, postal_code, contract_amount').eq('id', jobId).maybeSingle(),
    admin.from('contracts').select('owner_names, site_address, site_city_line, signed_at, contract_amount, jdc_signer_name')
      .eq('job_id', jobId).eq('status', 'signed').order('signed_at').limit(1).maybeSingle(),
  ])
  const j = job as any
  const jobAddress = [j?.site_address, [j?.city, j?.state].filter(Boolean).join(', '), j?.postal_code].filter(Boolean).join(', ')
  return {
    jobName: j?.name ?? 'the job',
    ownerNames: (contract?.owner_names || j?.client_name || '').trim() || 'the Owner',
    siteAddress: contract ? [contract.site_address, contract.site_city_line].filter(Boolean).join(', ') : jobAddress || 'the job site',
    email: (j?.client_email ?? '').trim(),
    contractSignedAt: contract?.signed_at ?? null,
    contractAmount: contract?.contract_amount ?? j?.contract_amount ?? null,
    jdcSignerName: contract?.jdc_signer_name || 'Lisa Cox',
  }
}

/** The Change Order's wording and money as of now, given the Job's signed Contract and earlier approved changes. */
export async function buildChangeOrderSnapshot(admin: Admin, co: ChangeOrderRow): Promise<ContractSnapshot & { summary: ChangeOrderSummary }> {
  const party = await jobParty(admin, co.job_id)
  const { data: earlier } = await admin.from('change_orders').select('type, amount')
    .eq('job_id', co.job_id).eq('status', 'approved').neq('id', co.id)
  const priorChanges = (earlier ?? []).reduce((s, c) => s + signedChange(c.type, Number(c.amount)), 0)
  const summary = changeOrderSummary({
    type: co.type, amount: Number(co.amount), contractAmount: party.contractAmount === null ? null : Number(party.contractAmount), priorChanges,
  })
  return {
    version: 'change-order-2026-12-08',
    title: `Change Order ${co.co_number}`,
    clauses: changeOrderClauses({
      coNumber: co.co_number,
      title: co.title,
      description: co.description,
      ownerNames: party.ownerNames,
      siteAddress: party.siteAddress,
      contractSignedAt: party.contractSignedAt,
      summary,
    }),
    estimate: { title: co.title, total: summary.change, showAmounts: true, groups: [] },
    summary,
  }
}

export function changeOrderFileName(co: Pick<ChangeOrderRow, 'co_number' | 'signed_at'>) {
  return `Change_Order_${co.co_number}_${(co.signed_at ?? '').slice(0, 10)}.pdf`
}

export function changeOrderPdfBytes(co: ChangeOrderRow, ownerNames: string, jdcSignerName: string) {
  return renderContractPdf({
    snapshot: co.wording_snapshot!,
    ownerNames,
    jdcSignerName,
    signers: co.signers ?? [],
    consentText: CHANGE_ORDER_CONSENT_TEXT,
    signedIp: co.signed_ip,
    contractId: co.id,
    documentKind: 'change_order',
  })
}

/**
 * Where a Change Order may be acted on. Once it is an item on a Customer Page, the page rules:
 * only while it is shown there and the page's link is on (hidden means hidden everywhere,
 * including its own older /co link). `pageToken` is the page that shows it, if any.
 */
export async function changeOrderAccess(admin: Admin, coId: string): Promise<{ open: boolean; pageToken: string | null }> {
  const { data } = await admin.from('customer_page_items')
    .select('shown, page:customer_page_id ( public_token, link_enabled )').eq('change_order_id', coId)
  const rows = (data ?? []) as unknown as { shown: boolean; page: { public_token: string; link_enabled: boolean } | null }[]
  if (!rows.length) return { open: true, pageToken: null }
  const showing = rows.find(r => r.shown && r.page?.link_enabled)
  return { open: Boolean(showing), pageToken: showing?.page?.public_token ?? null }
}

type Result = { status: number; body: Record<string, unknown> }
const fail = (status: number, error: string): Result => ({ status, body: { error } })

/** A public sign or decline request for one Change Order. */
export async function handleChangeOrderRequest(admin: Admin, request: Request, co: ChangeOrderRow, body: Record<string, unknown>): Promise<Result> {
  if (!(await changeOrderAccess(admin, co.id)).open) return fail(404, 'This change order isn’t available here. Please contact JDC.')
  const state = customerStatus(co)
  if (state === 'signed') return fail(409, 'This change order has already been signed.')
  if (state !== 'awaiting' && !(state === 'declined' && body.action === 'sign')) {
    return fail(409, 'This change order is not open for signing right now. Please contact JDC.')
  }

  if (body.action === 'decline') {
    await admin.from('change_orders').update({ client_rejected_at: new Date().toISOString() }).eq('id', co.id).is('signed_at', null)
    const party = await jobParty(admin, co.job_id)
    await postOfficeChat(admin, `✋ ${party.ownerNames} declined change order ${co.co_number} (${co.title}) on ${party.jobName}.\n${absoluteUrl(`/jobs/${co.job_id}/change-orders`)}`)
    return { status: 200, body: { declined: true } }
  }

  // The Homeowner signs exactly what they read: an office edit since the page loaded stops it.
  if (body.seen !== co.updated_at) return fail(409, 'This change order was just updated by JDC. Please reload the page and review it again before signing.')
  if (body.consent !== true) return fail(400, 'Please tick the box to agree to sign electronically.')
  const parsed = parseSigners(body)
  if ('error' in parsed) return fail(400, parsed.error)
  try {
    await signChangeOrder(admin, co, { signers: parsed.signers, ...requestOrigin(request) })
    return { status: 200, body: { signed: true } }
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : 'The change order could not be signed.')
  }
}

/**
 * The Homeowner signs: the Change Order is approved and frozen with its wording, then the PDF
 * is filed on the Job, emailed and the Office chat told. Those last steps never undo a signature.
 */
export async function signChangeOrder(
  admin: Admin,
  co: ChangeOrderRow,
  input: { signers: { name: string; signature_png: string }[]; ip: string | null; userAgent: string | null },
) {
  const now = new Date().toISOString()
  const snapshot = await buildChangeOrderSnapshot(admin, co)
  const signers: SignedParty[] = input.signers.map(s => ({ ...s, signed_at: now }))
  const names = signers.map(s => s.name).join(' and ')

  const { data: signed, error } = await admin.from('change_orders').update({
    status: 'approved',
    approved_date: now.slice(0, 10),
    client_approved_at: now,
    client_rejected_at: null,
    client_name: names,
    signers,
    signed_at: now,
    signed_ip: input.ip,
    signed_user_agent: input.userAgent,
    consent_text: CHANGE_ORDER_CONSENT_TEXT,
    wording_snapshot: snapshot,
  }).eq('id', co.id).eq('status', 'submitted').is('signed_at', null).eq('updated_at', co.updated_at)
    .select(CHANGE_ORDER_SELECT).maybeSingle()
  if (error) throw new Error(error.message)
  if (!signed) throw new Error('This change order was just updated or withdrawn. Please reload the page and review it again.')

  const row = signed as unknown as ChangeOrderRow
  const party = await jobParty(admin, co.job_id)
  const problems: string[] = []
  let pdf: Uint8Array | null = null
  try {
    pdf = await changeOrderPdfBytes(row, party.ownerNames, party.jdcSignerName)
    await fileSignedPdf(admin, row, pdf)
  } catch (e) {
    problems.push(`the signed PDF couldn’t be saved (${e instanceof Error ? e.message : String(e)})`)
  }
  if (pdf) {
    const sent = await emailSignedPdf(admin, row, party, pdf).catch(e => ({ ok: false as const, error: String(e?.message ?? e) }))
    if (!sent.ok) problems.push(`it wasn’t emailed to the customer (${sent.error})`)
  }

  const { change, newTotal } = snapshot.summary
  const price = change === 0 ? 'no price change' : `${change > 0 ? '+' : '−'}${money(Math.abs(change))}`
  let body = `✍️ ${names} signed change order ${co.co_number} (${co.title}) on ${party.jobName}: ${price}` +
    `${newTotal !== null ? `, new total ${money(newTotal)}` : ''}.\n${absoluteUrl(`/jobs/${co.job_id}/change-orders`)}`
  if (problems.length) body += `\n⚠️ Heads up: ${problems.join('; ')}. The signed PDF can be downloaded from the customer’s link.`
  await postOfficeChat(admin, body)
  return row
}

async function fileSignedPdf(admin: Admin, co: ChangeOrderRow, pdf: Uint8Array) {
  const filePath = `${co.job_id}/change-orders/${co.id}.pdf`
  const up = await admin.storage.from('documents').upload(filePath, pdf, { contentType: 'application/pdf', upsert: true })
  if (up.error) throw new Error(up.error.message)
  const { data: doc, error } = await admin.from('documents').insert({
    job_id: co.job_id,
    module: 'job',
    related_record_id: co.id,
    folder: 'Change Orders',
    file_name: changeOrderFileName(co),
    file_path: filePath,
    file_type: 'application/pdf',
    file_size: pdf.byteLength,
    storage_bucket: 'documents',
    uploaded_by: co.created_by,
  }).select('id').single()
  if (error) throw new Error(error.message)
  await admin.from('change_orders').update({ pdf_path: filePath, document_id: doc.id }).eq('id', co.id)
}

async function emailSignedPdf(admin: Admin, co: ChangeOrderRow, party: JobParty, pdf: Uint8Array) {
  // The Customer Page link only when this Change Order is shown there.
  const { pageToken } = await changeOrderAccess(admin, co.id)
  const link = pageToken ? absoluteUrl(`/c/${pageToken}`) : null
  const html =
    `<p>Hello ${escapeHtml(party.ownerNames)},</p>` +
    `<p>Thank you. Your signed change order ${escapeHtml(co.co_number)} (${escapeHtml(co.title)}) is attached.</p>` +
    (link ? `<p>You can see it any time on your project page: <a href="${link}">${link}</a></p>` : '') +
    `<p>JDC Remodeling<br>(812) 637-2684</p>`
  const sent = await sendCustomerEmail({
    to: party.email,
    subject: `Your signed change order with ${COMPANY_NAME}`,
    html,
    attachments: [{ name: changeOrderFileName(co), contentType: 'application/pdf', bytes: pdf }],
  })
  await admin.from('change_orders').update(sent.ok ? { emailed_at: new Date().toISOString(), email_error: null } : { email_error: sent.error }).eq('id', co.id)
  return sent.ok ? { ok: true as const, error: '' } : { ok: false as const, error: sent.error }
}

/** The signed PDF, from storage or rebuilt from the frozen wording. */
export async function signedChangeOrderPdf(admin: Admin, co: ChangeOrderRow): Promise<Uint8Array> {
  if (co.pdf_path) {
    const { data } = await admin.storage.from('documents').download(co.pdf_path)
    if (data) return new Uint8Array(await data.arrayBuffer())
  }
  const party = await jobParty(admin, co.job_id)
  return changeOrderPdfBytes(co, party.ownerNames, party.jdcSignerName)
}

/** What the Homeowner's Change Order card shows: frozen wording once signed, live wording before. */
export async function changeOrderDisplay(admin: Admin, co: ChangeOrderRow) {
  const party = await jobParty(admin, co.job_id)
  const snap = co.signed_at && co.wording_snapshot ? co.wording_snapshot : await buildChangeOrderSnapshot(admin, co)
  return {
    coNumber: co.co_number,
    title: co.title,
    status: customerStatus(co),
    clauses: snap.clauses,
    summary: snap.summary,
    ownerNames: party.ownerNames,
    jdcSignerName: party.jdcSignerName,
    seen: co.updated_at,
    signed: co.signed_at ? { names: (co.signers ?? []).map(s => s.name).join(' and '), at: co.signed_at } : null,
  }
}
