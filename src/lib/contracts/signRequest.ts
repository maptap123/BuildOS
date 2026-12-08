import { draftProblem, signContract, type ContractRow } from './server'
import type { SupabaseClient } from '@supabase/supabase-js'

// One way to sign a Contract from a public link, whichever link the Homeowner used
// (the Customer Page, or an Estimate's client link shared before the Customer Page).

const PNG_PREFIX = 'data:image/png;base64,'
const MAX_SIGNATURE_CHARS = 400_000

const clean = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

type Result = { status: number; body: Record<string, unknown> }
const fail = (status: number, error: string): Result => ({ status, body: { error } })

/**
 * The people signing, from a public sign request: 1 or 2, each with a typed name and a drawn
 * signature. Shared by Contracts and Change Orders. The consent box is checked by the caller.
 */
export function parseSigners(body: Record<string, unknown>): { signers: { name: string; signature_png: string }[] } | { error: string } {
  const raw = Array.isArray(body.signers) ? body.signers.slice(0, 2) : []
  const signers = raw
    .map((s: { name?: unknown; signature_png?: unknown }) => ({
      name: clean(s?.name).slice(0, 120),
      signature_png: typeof s?.signature_png === 'string' ? s.signature_png : '',
    }))
    .filter(s => s.name || s.signature_png)
  if (signers.length === 0) return { error: 'Please type your name and sign.' }
  for (const s of signers) {
    if (!s.name) return { error: 'Please type the name of each person signing.' }
    if (!s.signature_png.startsWith(PNG_PREFIX) || s.signature_png.length < 200) return { error: `Please draw a signature for ${s.name}.` }
    if (s.signature_png.length > MAX_SIGNATURE_CHARS) return { error: 'That signature is too large. Please clear it and sign again.' }
  }
  return { signers }
}

/** Where a public signature came from, kept with the signature. */
export function requestOrigin(request: Request) {
  const fwd = request.headers.get('x-forwarded-for')
  return { ip: fwd ? fwd.split(',')[0].trim() : null, userAgent: request.headers.get('user-agent') }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function handleSignRequest(
  admin: SupabaseClient,
  request: Request,
  est: any,
  contract: ContractRow,
  body: Record<string, unknown>,
): Promise<Result> {
  if (contract.status === 'signed') return fail(409, 'This contract has already been signed.')
  if (est.status !== 'sent') return fail(409, 'This contract is not open for signing right now. Please contact JDC.')
  if (draftProblem(est, contract)) return fail(409, 'This contract is still being prepared. Please contact JDC.')
  if (body.consent !== true) return fail(400, 'Please tick the box to agree to sign electronically.')

  const parsed = parseSigners(body)
  if ('error' in parsed) return fail(400, parsed.error)
  const { signers } = parsed

  try {
    const result = await signContract(admin, est, contract, { signers, ...requestOrigin(request) })
    return { status: 200, body: { status: 'approved', signed: true, job: { id: result.job.id } } }
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : 'The contract could not be signed.')
  }
}
