import { beforeEach, test, vi } from 'vitest'
import assert from 'node:assert/strict'
import { accessFrom, type PermissionRow } from '@/lib/access/access'
import { getTool, type ToolContext } from './index'

// The shared office action is the seam: Fixer must change a Customer Page only through the
// same applyAction the builder uses, with the same permission rules.
const page = { id: 'cp1', lead_id: 'l1', job_id: null, public_token: 't', link_enabled: true, chosen_proposal_page_id: null, view_count: 0, last_viewed_at: null }
const loaded = {
  page,
  items: [
    { id: 'i-proposal', kind: 'proposal', shown: false, proposal_page_id: 'pp1' },
    { id: 'i-contract', kind: 'contract', shown: false, contract_id: 'c1' },
  ],
}
const mocks = vi.hoisted(() => ({
  applyAction: vi.fn(),
  ensureCustomerPage: vi.fn(),
  ensureJobCustomerPage: vi.fn(),
}))

vi.mock('@/lib/customerPages/server', async importOriginal => {
  const real = await importOriginal<typeof import('@/lib/customerPages/server')>()
  return {
    ...real,
    applyAction: mocks.applyAction,
    ensureCustomerPage: mocks.ensureCustomerPage,
    loadCustomerPage: vi.fn(async () => loaded),
    officeState: vi.fn(async () => ({ id: 'cp1', items: [] })),
  }
})
vi.mock('@/lib/customerPages/jobPage', () => ({ ensureJobCustomerPage: mocks.ensureJobCustomerPage }))

beforeEach(() => {
  mocks.applyAction.mockReset().mockResolvedValue({ to: 'r@x.com', subject: 's', body: 'b' })
  mocks.ensureCustomerPage.mockReset().mockResolvedValue(page)
  mocks.ensureJobCustomerPage.mockReset().mockResolvedValue(page)
})

function perms(...flags: string[]): PermissionRow[] {
  return flags.map(flag => {
    const [module, action] = flag.split('.')
    return { module, can_view: null, can_create: null, can_edit: null, can_delete: null, can_export: null, can_manage: null, [`can_${action}`]: true }
  })
}

/** A db that answers "the Lead/Job exists" and nothing else. */
const db = {
  from() {
    const b: Record<string, unknown> = {}
    for (const op of ['select', 'eq', 'is', 'limit', 'maybeSingle']) b[op] = () => b
    b.then = (resolve: (r: unknown) => unknown) => resolve({ data: { id: 'x' }, error: null })
    return b
  },
}
const ctx = (...flags: string[]) => ({ db, user: { id: 'u1' }, access: accessFrom('u1', perms(...flags)) }) as unknown as ToolContext
const office = () => ctx('admin.manage')
const asked = { explicit_user_request: true, instruction_quote: 'show the bathroom estimate on the Smith page' }

test('change_customer_page shows an item through the shared office action', async () => {
  const result = await getTool('change_customer_page')!.run(office(), { ...asked, lead_id: 'l1', action: 'show', item_id: 'i-proposal' })
  assert.ok('ok' in result, JSON.stringify(result))
  assert.equal(mocks.applyAction.mock.calls.length, 1)
  const [, passedLoaded, userId, action] = mocks.applyAction.mock.calls[0]
  assert.equal(passedLoaded, loaded)
  assert.equal(userId, 'u1')
  assert.deepEqual(action, { action: 'show', item_id: 'i-proposal' })
})

test('change_customer_page maps hide, remove, add and choose onto the same office actions', async () => {
  const cases: [Record<string, unknown>, unknown][] = [
    [{ action: 'hide', item_id: 'i-proposal' }, { action: 'hide', item_id: 'i-proposal' }],
    [{ action: 'remove', item_id: 'i-proposal' }, { action: 'remove', item_id: 'i-proposal' }],
    [{ action: 'add', kind: 'proposal', ref_id: 'pp2' }, { action: 'add_proposal', proposal_page_id: 'pp2' }],
    [{ action: 'add', kind: 'estimate', ref_id: 'e1' }, { action: 'add_estimate', estimate_id: 'e1' }],
    [{ action: 'add', kind: 'contract', ref_id: 'c2' }, { action: 'add_contract', contract_id: 'c2' }],
    [{ action: 'add', kind: 'change_order', ref_id: 'co1' }, { action: 'add_change_order', change_order_id: 'co1' }],
    [{ action: 'choose_proposal', proposal_page_id: 'pp1' }, { action: 'choose', proposal_page_id: 'pp1' }],
  ]
  for (const [params, expected] of cases) {
    mocks.applyAction.mockClear()
    const result = await getTool('change_customer_page')!.run(office(), { ...asked, job_id: 'j1', ...params })
    assert.ok('ok' in result, JSON.stringify(result))
    assert.deepEqual(mocks.applyAction.mock.calls[0][3], expected)
  }
  assert.equal(mocks.ensureJobCustomerPage.mock.calls[0][1], 'j1')
})

test('draft_customer_page_update saves the Update hidden, through the shared office action', async () => {
  const result = await getTool('draft_customer_page_update')!.run(office(), { ...asked, lead_id: 'l1', body: '  Tile is in.  ' })
  assert.ok('ok' in result, JSON.stringify(result))
  assert.deepEqual(mocks.applyAction.mock.calls[0][3], { action: 'add_update', body: 'Tile is in.', photos: [], hidden: true })
})

test('crew, and anyone who cannot edit Leads, cannot change a Customer Page', async () => {
  for (const c of [ctx('jobs.view', 'tasks.create', 'daily_logs.create'), ctx('leads.view')]) {
    for (const [name, params] of [
      ['change_customer_page', { ...asked, lead_id: 'l1', action: 'show', item_id: 'i-proposal' }],
      ['draft_customer_page_update', { ...asked, lead_id: 'l1', body: 'hi' }],
    ] as const) {
      const result = await getTool(name)!.run(c, params)
      assert.ok('error' in result && result.status === 403, `${name} let them in`)
    }
  }
  assert.equal(mocks.applyAction.mock.calls.length, 0)
  assert.equal(mocks.ensureCustomerPage.mock.calls.length, 0)
})

test('the Contract, Change Orders and Estimates on the page need estimate editing, as in the builder', async () => {
  const leadsOnly = ctx('leads.view', 'leads.edit')
  const blocked = await getTool('change_customer_page')!.run(leadsOnly, { ...asked, lead_id: 'l1', action: 'show', item_id: 'i-contract' })
  assert.ok('error' in blocked && blocked.status === 403)
  const add = await getTool('change_customer_page')!.run(leadsOnly, { ...asked, lead_id: 'l1', action: 'add', kind: 'estimate', ref_id: 'e1' })
  assert.ok('error' in add && add.status === 403)
  assert.equal(mocks.applyAction.mock.calls.length, 0)
  const allowed = await getTool('change_customer_page')!.run(leadsOnly, { ...asked, lead_id: 'l1', action: 'show', item_id: 'i-proposal' })
  assert.ok('ok' in allowed)
})

test('nothing changes unless an Office-team member explicitly asked in their latest message', async () => {
  for (const missing of [{}, { explicit_user_request: true }, { instruction_quote: 'show it please' }]) {
    const r1 = await getTool('change_customer_page')!.run(office(), { ...missing, lead_id: 'l1', action: 'show', item_id: 'i-proposal' })
    const r2 = await getTool('draft_customer_page_update')!.run(office(), { ...missing, lead_id: 'l1', body: 'hi' })
    assert.ok('error' in r1 && r1.status === 400)
    assert.ok('error' in r2 && r2.status === 400)
  }
  assert.equal(mocks.applyAction.mock.calls.length, 0)
})

test('a refused office action comes back as Fixer\'s error, with its status', async () => {
  const { ActionError } = await import('@/lib/customerPages/server')
  mocks.applyAction.mockRejectedValueOnce(new ActionError('This proposal page hasn’t been built yet.'))
  const result = await getTool('change_customer_page')!.run(office(), { ...asked, lead_id: 'l1', action: 'show', item_id: 'i-proposal' })
  assert.ok('error' in result && result.status === 400 && /built yet/.test(result.error))
})

test('the email draft is handed back, never sent', async () => {
  const result = await getTool('change_customer_page')!.run(office(), { ...asked, lead_id: 'l1', action: 'show', item_id: 'i-proposal' })
  assert.ok('ok' in result)
  const data = result.data as { email_draft: unknown; email_sent: boolean }
  assert.deepEqual(data.email_draft, { to: 'r@x.com', subject: 's', body: 'b' })
  assert.equal(data.email_sent, false)
})
