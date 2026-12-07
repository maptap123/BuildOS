import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { draftDefaults, draftProblem, estimateClientTotal, getContract, loadEstimate, type ContractRow } from '@/lib/contracts/server'
import type { ContractPayment } from '@/lib/contracts/wording'

// The office sets up an Estimate's Contract here: owner names, address and Payment
// Schedule. Editable until the Homeowner signs. Same permission as editing estimates.

type Params = { params: Promise<{ id: string }> }

async function guard(need: 'can_view' | 'can_edit') {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const admin = createAdminClient()
  const { data: perm } = await admin.from('user_permissions').select('can_view, can_edit')
    .eq('user_id', user.id).eq('module', 'budget').maybeSingle()
  if (!perm?.[need]) return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  return { admin, user }
}

function present(est: Awaited<ReturnType<typeof loadEstimate>>, contract: ContractRow | null) {
  return {
    contract,
    defaults: draftDefaults(est),
    total: estimateClientTotal(est.lines ?? []),
    problem: contract ? draftProblem(est, contract) : 'Not set up yet.',
    estimate_status: est.status,
    public_token: est.public_token,
  }
}

export async function GET(_req: Request, { params }: Params) {
  const g = await guard('can_view')
  if ('error' in g) return g.error
  const { id } = await params
  const est = await loadEstimate(g.admin, { id })
  if (!est) return NextResponse.json({ error: 'Estimate not found' }, { status: 404 })
  return NextResponse.json(present(est, await getContract(g.admin, id)))
}

const text = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined)

export async function PUT(request: Request, { params }: Params) {
  const g = await guard('can_edit')
  if ('error' in g) return g.error
  const { id } = await params
  const est = await loadEstimate(g.admin, { id })
  if (!est) return NextResponse.json({ error: 'Estimate not found' }, { status: 404 })
  if (!est.lead_id) return NextResponse.json({ error: 'This estimate is not linked to a lead.' }, { status: 400 })

  const existing = await getContract(g.admin, id)
  if (existing?.status === 'signed') {
    return NextResponse.json({ error: 'This contract is signed and can no longer be changed. Use a change order.' }, { status: 409 })
  }

  const body = await request.json().catch(() => ({}))
  const update: Record<string, unknown> = {}
  const owner = text(body.owner_names); if (owner !== undefined) update.owner_names = owner
  const addr = text(body.site_address); if (addr !== undefined) update.site_address = addr
  const city = text(body.site_city_line); if (city !== undefined) update.site_city_line = city
  if (Array.isArray(body.payments)) {
    const payments: ContractPayment[] = body.payments.slice(0, 12).map((p: { amount?: unknown; when?: unknown }) => ({
      amount: Math.round(Number(p?.amount) * 100) / 100,
      when: text(p?.when, 200) ?? '',
    }))
    if (payments.some(p => !Number.isFinite(p.amount) || p.amount < 0)) {
      return NextResponse.json({ error: 'Every payment needs a dollar amount.' }, { status: 400 })
    }
    update.payments = payments
  }

  let saved
  if (existing) {
    const { data, error } = await g.admin.from('contracts').update(update).eq('id', existing.id).eq('status', 'draft').select('*').single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    saved = data
  } else {
    const { data, error } = await g.admin.from('contracts')
      .insert({ ...draftDefaults(est), ...update, estimate_id: id, lead_id: est.lead_id, job_id: est.job_id, created_by: g.user.id })
      .select('*').single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    saved = data
  }
  return NextResponse.json(present(est, saved as ContractRow))
}

export async function DELETE(_req: Request, { params }: Params) {
  const g = await guard('can_edit')
  if ('error' in g) return g.error
  const { id } = await params
  const { error } = await g.admin.from('contracts').delete().eq('estimate_id', id).eq('status', 'draft')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
