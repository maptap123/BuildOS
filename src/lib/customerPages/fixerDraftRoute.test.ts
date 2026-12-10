import { beforeEach, test, vi } from 'vitest'
import assert from 'node:assert/strict'

// Draft with Fixer (issue #21): a lost response is retried with the same request id. That id
// only ever gives back the very same draft request, never some other request of this user's.

const PP = '22222222-2222-4222-8222-222222222222'
const EST = '33333333-3333-4333-8333-333333333333'
const RID = '44444444-4444-4444-8444-444444444444'
const MESSAGE = 'Primary bath, curbless shower.'

let existing: Record<string, unknown> | null
const db = {
  rpc: async () => ({ data: { id: RID, status: 'queued' }, error: null }),
  from(table: string) {
    const b: Record<string, unknown> = {}
    for (const op of ['select', 'eq', 'order', 'limit']) b[op] = () => b
    b.maybeSingle = async () => ({ data: table === 'fixer_requests' ? existing : { seen_at: new Date().toISOString() }, error: null })
    return b
  },
}

vi.mock('@/lib/customerPages/auth', () => ({
  officeUser: async () => ({ admin: db, user: { id: 'u1' }, access: { can: () => true } }),
  pageById: async () => ({ id: 'cp1', lead_id: 'l1' }),
}))
vi.mock('@/lib/customerPages/server', () => ({
  loadCustomerPage: async () => ({
    proposalPages: [{ id: PP, has_html: false, pieces: [] }],
    items: [{ id: 'i1', kind: 'proposal', proposal_page_id: PP, shown: false }],
    estimates: [{ id: EST, status: 'draft' }],
  }),
}))
vi.mock('@/lib/fixer/background', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/fixer/background')>(),
  canUseBackground: async () => true,
}))

const same = { id: RID, kind: 'proposal_draft', proposal_page_id: PP, estimate_id: EST, message: MESSAGE, status: 'running' }

async function post() {
  const { POST } = await import('@/app/api/customer-pages/[id]/fixer-draft/route')
  const res = await POST(new Request('http://x', {
    method: 'POST', body: JSON.stringify({ id: RID, proposal_page_id: PP, estimate_id: EST, message: MESSAGE }),
  }), { params: Promise.resolve({ id: 'cp1' }) })
  return { status: res!.status, body: await res!.json() }
}

beforeEach(() => { existing = null })

test('retrying the same draft gives back its request', async () => {
  existing = same
  const r = await post()
  assert.equal(r.status, 200)
  assert.equal(r.body.request.id, RID)
})

test('a request id already used for anything else is refused', async () => {
  for (const other of [
    { ...same, kind: 'estimate' },
    { ...same, proposal_page_id: '55555555-5555-4555-8555-555555555555' },
    { ...same, estimate_id: '66666666-6666-4666-8666-666666666666' },
    { ...same, message: 'Something else' },
  ]) {
    existing = other
    const r = await post()
    assert.equal(r.status, 409, JSON.stringify(other))
    assert.equal(r.body.request, undefined)
  }
})
