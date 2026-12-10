import type { SupabaseClient } from '@supabase/supabase-js'
import { resolveProposalDisplay } from '@/lib/estimates/proposalDisplay'
import { priceEstimate, priceLine } from '@/lib/estimates/totals'
import { comparePhases } from '@/lib/estimates/divisions'
import { convertAcceptedProposalToJob } from '@/lib/proposals/conversion'
import { sendCustomerEmail, escapeHtml } from '@/lib/email/customerMail'
import { pushChatMessage } from '@/lib/teamChat/server'
import { absoluteUrl } from '@/lib/appUrl'
import {
  CONTRACT_TITLE, CONSENT_TEXT, COMPANY_NAME, WORDING_VERSION,
  contractClauses, splitPayments, paymentsProblem, money, type ContractPayment,
} from './wording'
import { renderContractPdf, type ContractSnapshot, type SignedParty } from './pdf'

type Admin = SupabaseClient

export interface ContractRow {
  id: string
  estimate_id: string
  lead_id: string | null
  job_id: string | null
  status: 'draft' | 'signed'
  owner_names: string
  site_address: string
  site_city_line: string
  contract_amount: number | null
  payments: ContractPayment[]
  jdc_signer_name: string
  signers: SignedParty[] | null
  signed_at: string | null
  pdf_path: string | null
  emailed_at: string | null
  email_error: string | null
  wording_snapshot: ContractSnapshot | null
}

interface EstimateLine {
  description: string
  phase: string | null
  quantity: number
  unit_cost: number
  markup_pct: number
  sort_order: number
  client_visible: boolean | null
}

const ESTIMATE_SELECT = `
  id, lead_id, job_id, title, job_name, version, status, scope_text, public_token,
  proposal_display, show_line_details, show_cost_breakdown,
  lead:lead_id ( title, client_name, client_email, address ),
  job:job_id ( id, name, client_name, client_email, site_address, city, state, postal_code ),
  lines:estimate_lines ( description, phase, quantity, unit_cost, markup_pct, sort_order, client_visible )
`

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function loadEstimate(admin: Admin, by: { id?: string; token?: string }) {
  let q = admin.from('estimates').select(ESTIMATE_SELECT)
  q = by.id ? q.eq('id', by.id) : q.eq('public_token', by.token!)
  const { data } = await q.maybeSingle()
  return data as any | null
}

/** The price the Homeowner sees: the client-visible lines at their marked-up prices. */
export function estimateClientTotal(lines: EstimateLine[]): number {
  const total = priceEstimate(lines.filter(l => l.client_visible !== false)).price
  return Math.round(total * 100) / 100
}

export function estimateTitle(est: any): string {
  return est.title || est.job_name || est.lead?.title || `Estimate v${est.version}`
}

function cityLine(job: any): string {
  if (!job) return ''
  const st = typeof job.state === 'string' ? job.state.replace(/\./g, '').trim().toUpperCase().slice(0, 2) : ''
  const left = [job.city?.trim(), st].filter(Boolean).join(', ')
  return [left, job.postal_code?.trim()].filter(Boolean).join(' ')
}

/** A new draft's fields, filled from the Job (best) or the Lead. */
export function draftDefaults(est: any) {
  const total = estimateClientTotal(est.lines ?? [])
  return {
    owner_names: (est.job?.client_name || est.lead?.client_name || '').trim(),
    site_address: (est.job?.site_address || est.lead?.address || '').trim(),
    site_city_line: cityLine(est.job),
    payments: splitPayments(total, 4),
  }
}

export async function getContract(admin: Admin, estimateId: string): Promise<ContractRow | null> {
  const { data } = await admin.from('contracts').select('*').eq('estimate_id', estimateId).maybeSingle()
  return (data as ContractRow | null) ?? null
}

export function specReference(est: any) {
  return `estimate attached to this contract ("${estimateTitle(est)}", version ${est.version})`
}

export function buildSnapshot(est: any, c: Pick<ContractRow, 'owner_names' | 'site_address' | 'site_city_line' | 'payments'>): ContractSnapshot {
  const total = estimateClientTotal(est.lines ?? [])
  const disp = resolveProposalDisplay(est)
  const visible = (est.lines as EstimateLine[]).filter(l => l.client_visible !== false)
    .sort((a, b) => a.sort_order - b.sort_order)
  let groups: ContractSnapshot['estimate']['groups']
  if (disp.mode === 'itemized') {
    const map = new Map<string, { description: string; amount: number | null }[]>()
    for (const l of visible) {
      const phase = disp.showPhases ? (l.phase ?? 'Project') : ''
      map.set(phase, [...(map.get(phase) ?? []), { description: l.description, amount: priceLine(l).price }])
    }
    groups = [...map.entries()].sort((a, b) => comparePhases(a[0], b[0])).map(([phase, lines]) => ({ phase, lines }))
  } else {
    groups = [{ phase: '', lines: [{ description: est.scope_text?.trim() || estimateTitle(est), amount: null }] }]
  }
  return {
    version: WORDING_VERSION,
    title: CONTRACT_TITLE,
    clauses: contractClauses({
      ownerNames: c.owner_names,
      siteAddress: c.site_address,
      siteCityLine: c.site_city_line,
      specReference: specReference(est),
      contractAmount: total,
      payments: c.payments,
    }),
    estimate: {
      title: `${estimateTitle(est)} (version ${est.version})`,
      total,
      showAmounts: disp.mode === 'itemized' && disp.showLineTotal,
      groups,
    },
  }
}

/** Why a draft can't be signed yet, in words for the office; null when it's ready. */
export function draftProblem(est: any, c: ContractRow): string | null {
  if (!c.owner_names.trim()) return 'Add the owner names.'
  if (!c.site_address.trim()) return 'Add the job address.'
  return paymentsProblem(estimateClientTotal(est.lines ?? []), c.payments)
}

export interface SignInput {
  signers: { name: string; signature_png: string }[]
  ip: string | null
  userAgent: string | null
}

/**
 * The Homeowner signs: accepts the Estimate (creating/linking the Job), locks the price on
 * the Job, freezes the Contract, then files the PDF, emails it and tells the Office chat.
 * The last three never undo a signature: a failure there is recorded and reported.
 */
export async function signContract(admin: Admin, est: any, contract: ContractRow, input: SignInput) {
  const now = new Date().toISOString()
  const amount = estimateClientTotal(est.lines ?? [])
  const snapshot = buildSnapshot(est, contract)
  const signers: SignedParty[] = input.signers.map(s => ({ ...s, signed_at: now }))

  // One signed Contract per Job: later changes are Change Orders. Checked before anything is written.
  const { count: alreadySigned } = await admin.from('contracts').select('id', { count: 'exact', head: true })
    .eq('lead_id', est.lead_id).eq('status', 'signed')
  if (alreadySigned) throw new Error('This project already has a signed contract. Please contact JDC about changes.')

  const conversion = await convertAcceptedProposalToJob({ admin, leadId: est.lead_id, estimateId: est.id })
  const jobId: string = conversion.job.id

  // Price first (allowed while the Contract is still a draft), then freeze the Contract.
  const { error: jobErr } = await admin.from('jobs').update({ contract_amount: amount }).eq('id', jobId)
  if (jobErr) throw new Error(jobErr.message)

  const { data: signed, error: signErr } = await admin.from('contracts').update({
    status: 'signed',
    job_id: jobId,
    lead_id: est.lead_id,
    contract_amount: amount,
    signers,
    consent_text: CONSENT_TEXT,
    signed_at: now,
    signed_ip: input.ip,
    signed_user_agent: input.userAgent,
    wording_snapshot: snapshot,
  }).eq('id', contract.id).eq('status', 'draft').select('*').maybeSingle()
  if (signErr) throw new Error(signErr.message)
  if (!signed) throw new Error('This contract was already signed.')

  const names = signers.map(s => s.name).join(' and ')
  await admin.from('estimates').update({
    status: 'approved',
    client_approved_at: now,
    client_name: names,
    client_signature: names,
  }).eq('id', est.id)

  const actor = (signed as any).created_by ?? conversion.job.created_by
  if (actor) {
    await admin.from('lead_activities').insert({
      lead_id: est.lead_id,
      note: `Contract signed online by ${names} for ${money(amount)}.`,
      created_by: actor,
    })
  }

  const filed = await fileSignedPdf(admin, signed as ContractRow, jobId, actor ?? null).catch(e => ({ error: String(e?.message ?? e) }))
  const emailed = 'pdf' in filed
    ? await emailSignedPdf(admin, est, signed as ContractRow, filed.pdf).catch(e => ({ ok: false, error: String(e?.message ?? e) }))
    : { ok: false, error: `the PDF could not be made: ${filed.error}` }
  if ('error' in filed) await admin.from('contracts').update({ email_error: emailed.error }).eq('id', contract.id)

  await tellOffice(admin, {
    jobId,
    jobName: conversion.job.name,
    names,
    amount,
    problems: [
      'error' in filed ? `the signed PDF couldn’t be saved (${filed.error})` : null,
      !emailed.ok ? `it wasn’t emailed to the customer (${emailed.error})` : null,
    ].filter(Boolean) as string[],
  })

  return { job: conversion.job, contract: signed as ContractRow }
}

export async function contractPdfBytes(admin: Admin, c: ContractRow): Promise<Uint8Array> {
  return renderContractPdf({
    snapshot: c.wording_snapshot!,
    ownerNames: c.owner_names,
    jdcSignerName: c.jdc_signer_name,
    signers: c.signers ?? [],
    consentText: CONSENT_TEXT,
    signedIp: (c as any).signed_ip ?? null,
    contractId: c.id,
  })
}

export function contractFileName(c: ContractRow) {
  const who = c.owner_names.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Owner'
  return `Contract_${who}_${(c.signed_at ?? '').slice(0, 10)}.pdf`
}

async function fileSignedPdf(admin: Admin, c: ContractRow, jobId: string, uploadedBy: string | null) {
  const pdf = await contractPdfBytes(admin, c)
  const fileName = contractFileName(c)
  const filePath = `${jobId}/contracts/${c.id}.pdf`
  const up = await admin.storage.from('documents').upload(filePath, pdf, { contentType: 'application/pdf', upsert: true })
  if (up.error) throw new Error(up.error.message)
  const { data: doc, error } = await admin.from('documents').insert({
    job_id: jobId,
    module: 'job',
    related_record_id: c.id,
    folder: 'Contracts',
    file_name: fileName,
    file_path: filePath,
    file_type: 'application/pdf',
    file_size: pdf.byteLength,
    storage_bucket: 'documents',
    uploaded_by: uploadedBy,
  }).select('id').single()
  if (error) throw new Error(error.message)
  await admin.from('contracts').update({ pdf_path: filePath, document_id: doc.id }).eq('id', c.id)
  return { pdf }
}

async function emailSignedPdf(admin: Admin, est: any, c: ContractRow, pdf: Uint8Array) {
  const to = (est.job?.client_email || est.lead?.client_email || '').trim()
  // The Customer Page link only when this Contract is shown there; else the Estimate's link.
  // The Lead's page, or for a Job created without a Lead, the Job's own.
  const { data: page } = est.lead_id
    ? await admin.from('customer_pages').select('id, public_token, link_enabled').eq('lead_id', est.lead_id).maybeSingle()
    : c.job_id
      ? await admin.from('customer_pages').select('id, public_token, link_enabled').eq('job_id', c.job_id).is('lead_id', null).maybeSingle()
      : { data: null }
  const { data: item } = page?.link_enabled
    ? await admin.from('customer_page_items').select('id').eq('customer_page_id', page.id).eq('contract_id', c.id).eq('shown', true).maybeSingle()
    : { data: null }
  const link = absoluteUrl(item ? `/c/${page!.public_token}` : `/proposals/${est.public_token}`)
  const html =
    `<p>Hello ${escapeHtml(c.owner_names)},</p>` +
    `<p>Thank you for choosing ${COMPANY_NAME}. Your signed contract is attached.</p>` +
    `<p>You can see it any time on your project page: <a href="${link}">${link}</a></p>` +
    `<p>JDC Remodeling<br>(812) 637-2684</p>`
  const sent = await sendCustomerEmail({
    to,
    subject: `Your signed contract with ${COMPANY_NAME}`,
    html,
    attachments: [{ name: contractFileName(c), contentType: 'application/pdf', bytes: pdf }],
  })
  await admin.from('contracts').update(sent.ok ? { emailed_at: new Date().toISOString(), email_error: null } : { email_error: sent.error }).eq('id', c.id)
  return sent.ok ? { ok: true, error: '' } : { ok: false, error: sent.error }
}

async function tellOffice(admin: Admin, m: { jobId: string; jobName: string; names: string; amount: number; problems: string[] }) {
  let body = `✍️ ${m.names} signed their contract for ${m.jobName} – ${money(m.amount)}.\n${absoluteUrl(`/jobs/${m.jobId}`)}`
  if (m.problems.length) body += `\n⚠️ Heads up: ${m.problems.join('; ')}. The signed PDF can be downloaded from the customer’s link or the job.`
  await postOfficeChat(admin, body)
}

/** A message from Fixer in the Office team chat (env CONTRACT_OFFICE_CHAT_NAME overrides, for tests). Never throws. */
export async function postOfficeChat(admin: Admin, body: string) {
  try {
    const { data: room } = await admin.from('team_chats').select('id,name').eq('name', process.env.CONTRACT_OFFICE_CHAT_NAME || 'Office').maybeSingle()
    if (!room) return
    await admin.from('team_chat_messages').insert({ chat_id: room.id, is_fixer: true, body })
    await pushChatMessage(admin, room, { senderId: null, senderName: 'Fixer', body })
  } catch (err) {
    console.error('[contracts] office chat post failed', err)
  }
}
