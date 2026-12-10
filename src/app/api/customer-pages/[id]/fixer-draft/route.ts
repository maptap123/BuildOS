import { NextResponse } from 'next/server'
import { officeUser, pageById } from '@/lib/customerPages/auth'
import { loadCustomerPage, type LoadedPage } from '@/lib/customerPages/server'
import { canUseBackground, PUBLIC_REQUEST_FIELDS, UUID } from '@/lib/fixer/background'

// Draft with Fixer (issue #21). The builder has already made a hidden, empty Proposal and
// uploaded the office's files to it; this queues the Fixer request that fills it in, on the
// existing background queue and worker (Fixer stays on GPT via Hermes). GET reads its status.

export const maxDuration = 30

type Params = { params: Promise<{ id: string }> }

const MESSAGE_MAX = 4000

/** The draft Proposal on this page, still hidden and built from pieces, or why not. */
function draftTarget(loaded: LoadedPage, proposalId: string): string | null {
  const pp = loaded.proposalPages.find(p => p.id === proposalId)
  if (!pp || pp.has_html || !pp.pieces) return 'That Proposal isn’t a piece-built Proposal on this Lead.'
  const item = loaded.items.find(i => i.proposal_page_id === proposalId)
  if (!item) return 'That Proposal isn’t on the Customer Page.'
  if (item.shown) return 'Fixer only drafts Proposals the Client can’t see yet. Hide it first, or start a new draft.'
  return null
}

export async function GET(request: Request, { params }: Params) {
  const g = await officeUser('can_view')
  if ('error' in g) return g.error
  const { id } = await params
  const page = await pageById(g.admin, id)
  if (!page?.lead_id) return NextResponse.json({ error: 'Customer Page not found' }, { status: 404 })
  const proposalId = new URL(request.url).searchParams.get('proposal_page_id') ?? ''
  if (!UUID.test(proposalId)) return NextResponse.json({ error: 'proposal_page_id required' }, { status: 400 })
  const { data: pp } = await g.admin.from('proposal_pages').select('id').eq('id', proposalId).eq('lead_id', page.lead_id).maybeSingle()
  if (!pp) return NextResponse.json({ error: 'That Proposal isn’t on this Lead.' }, { status: 404 })
  // Expiry only records failure; reading never starts or advances work.
  await g.admin.rpc('expire_fixer_requests')
  const { data, error } = await g.admin.from('fixer_requests').select(PUBLIC_REQUEST_FIELDS)
    .eq('proposal_page_id', proposalId).eq('kind', 'proposal_draft').order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (error) return NextResponse.json({ error: 'Could not load the draft’s status' }, { status: 503 })
  return NextResponse.json({ request: data ?? null }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request, { params }: Params) {
  const g = await officeUser('can_edit')
  if ('error' in g) return g.error
  // A draft puts an Estimate in a Proposal (estimate editing) and runs Fixer (AI access).
  if (!g.access.can('budget', 'edit') || !await canUseBackground(g.admin, g.user.id)) {
    return NextResponse.json({ error: 'Drafting with Fixer needs AI access and permission to edit estimates.' }, { status: 403 })
  }
  const { id } = await params
  const page = await pageById(g.admin, id)
  if (!page) return NextResponse.json({ error: 'Customer Page not found' }, { status: 404 })

  const body = await request.json().catch(() => null)
  const message = typeof body?.message === 'string' ? body.message.trim() : ''
  if (!body || !UUID.test(body.id ?? '') || !UUID.test(body.proposal_page_id ?? '') || !UUID.test(body.estimate_id ?? '')) {
    return NextResponse.json({ error: 'Pick an Estimate and start the draft from the builder.' }, { status: 400 })
  }
  if (!message || message.length > MESSAGE_MAX) {
    return NextResponse.json({ error: `Write a few sentences for Fixer (up to ${MESSAGE_MAX.toLocaleString()} characters).` }, { status: 400 })
  }

  const loaded = await loadCustomerPage(g.admin, page)
  const problem = draftTarget(loaded, body.proposal_page_id)
  if (problem) return NextResponse.json({ error: problem }, { status: 409 })
  const estimate = loaded.estimates.find(e => e.id === body.estimate_id)
  if (!estimate || estimate.status === 'voided') {
    return NextResponse.json({ error: 'Pick an Estimate on this Lead or its Job (not a voided one).' }, { status: 400 })
  }

  // A lost response can be retried with the same id, but only for this very draft.
  const { data: existing } = await g.admin.from('fixer_requests').select(`${PUBLIC_REQUEST_FIELDS},kind,proposal_page_id`)
    .eq('id', body.id).eq('user_id', g.user.id).maybeSingle()
  if (existing) {
    const { kind, proposal_page_id, ...request } = existing
    if (kind !== 'proposal_draft' || proposal_page_id !== body.proposal_page_id
      || request.estimate_id !== body.estimate_id || request.message !== message) {
      return NextResponse.json({ error: 'That request id was already used for another message.' }, { status: 409 })
    }
    return NextResponse.json({ request })
  }

  const { data: worker } = await g.admin.from('fixer_worker_health').select('seen_at').eq('id', 'hermes').maybeSingle()
  if (process.env.FIXER_BACKGROUND_ENABLED !== 'true' || !worker || Date.now() - Date.parse(worker.seen_at) > 120000) {
    return NextResponse.json({ error: 'Fixer isn’t available right now. Your files are saved on the draft; try again shortly.' }, { status: 503 })
  }
  const { data, error } = await g.admin.rpc('enqueue_fixer_draft', {
    p_id: body.id, p_user: g.user.id, p_estimate: body.estimate_id, p_page: body.proposal_page_id, p_message: message,
  })
  if (error) {
    return NextResponse.json({ error: error.code === '23505' ? 'Fixer is already drafting this Proposal.' : 'Could not start the draft. Try again.' }, { status: 409 })
  }
  return NextResponse.json({ request: data }, { status: 202 })
}
