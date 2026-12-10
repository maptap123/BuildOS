import { beforeEach, test, vi } from 'vitest'
import assert from 'node:assert/strict'
import { accessFrom, type PermissionRow } from '@/lib/access/access'
import { getTool, type ToolContext } from './index'

// Draft with Fixer (issue #21). The seam is the shared office action: Fixer's draft is saved
// through the same save_proposal the builder's Proposal editor uses, never by its own writes.
const page = { id: 'cp1', lead_id: 'l1', job_id: null, public_token: 't', link_enabled: true, chosen_proposal_page_id: null, view_count: 0, last_viewed_at: null }
let loaded: Record<string, unknown>
const mocks = vi.hoisted(() => ({ applyAction: vi.fn(), ensureCustomerPage: vi.fn() }))

vi.mock('@/lib/customerPages/server', async importOriginal => {
  const real = await importOriginal<typeof import('@/lib/customerPages/server')>()
  return {
    ...real,
    applyAction: mocks.applyAction,
    ensureCustomerPage: mocks.ensureCustomerPage,
    loadCustomerPage: vi.fn(async () => loaded),
  }
})

beforeEach(() => {
  mocks.applyAction.mockReset().mockResolvedValue(null)
  mocks.ensureCustomerPage.mockReset().mockResolvedValue(page)
  loaded = {
    page,
    items: [{ id: 'i-draft', kind: 'proposal', shown: false, proposal_page_id: 'pp-draft' }],
    proposalPages: [{ id: 'pp-draft', name: 'Draft', has_html: false, pieces: [] }],
    proposalAssets: [{ id: 'a1', page_id: 'pp-draft' }, { id: 'a-other', page_id: 'pp-other' }],
    estimates: [{ id: 'e-picked' }, { id: 'e-other' }],
  }
})

function perms(...flags: string[]): PermissionRow[] {
  return flags.map(flag => {
    const [module, action] = flag.split('.')
    return { module, can_view: null, can_create: null, can_edit: null, can_delete: null, can_export: null, can_manage: null, [`can_${action}`]: true }
  })
}

/** A db that knows the draft Proposal belongs to Lead l1, and records any write. */
const writes: string[] = []
const db = {
  from(table: string) {
    const b: Record<string, unknown> = {}
    for (const op of ['select', 'eq', 'is', 'limit', 'maybeSingle', 'single']) b[op] = () => b
    for (const op of ['insert', 'update', 'upsert', 'delete']) b[op] = () => { writes.push(`${op} ${table}`); return b }
    b.then = (resolve: (r: unknown) => unknown) => resolve({ data: { id: 'pp-draft', lead_id: 'l1' }, error: null })
    return b
  },
}
const draftRequest = { id: 'r1', user_id: 'u1', estimate_id: 'e-picked', lease_token: 'lease', kind: 'proposal_draft', proposal_page_id: 'pp-draft' }
const ctx = (background: unknown, ...flags: string[]) =>
  ({ db, user: { id: 'u1' }, access: accessFrom('u1', perms(...(flags.length ? flags : ['admin.manage']))), background }) as unknown as ToolContext
const tool = () => getTool('draft_proposal')!

test('draft_proposal saves the draft through the editor\'s own save_proposal, with the picked Estimate', async () => {
  const result = await tool().run(ctx(draftRequest), {
    name: 'Option 1 · Primary bath',
    pieces: [
      { type: 'intro', title: 'Your new bathroom', text: 'A curbless shower.' },
      { type: 'gallery', title: 'Renders', asset_ids: ['a1'] },
      { type: 'estimate', estimate_id: 'e-other' },
    ],
  })
  assert.ok('ok' in result, JSON.stringify(result))
  assert.equal(mocks.applyAction.mock.calls.length, 1)
  const [, , userId, action] = mocks.applyAction.mock.calls[0]
  assert.equal(userId, 'u1')
  assert.equal(action.action, 'save_proposal')
  assert.equal(action.proposal_page_id, 'pp-draft')
  assert.equal(action.name, 'Option 1 · Primary bath')
  assert.deepEqual(action.pieces.filter((p: { type: string }) => p.type === 'estimate').map((p: { estimate_id: string }) => p.estimate_id), ['e-picked'])
  assert.deepEqual(writes, [], 'Fixer writes nothing itself: no Estimate, no lines')
})

test('draft_proposal cannot use a file from another Proposal', async () => {
  const result = await tool().run(ctx(draftRequest), { pieces: [{ type: 'gallery', title: '', asset_ids: ['a-other'] }] })
  assert.ok('error' in result)
  assert.equal(mocks.applyAction.mock.calls.length, 0)
})

test('draft_proposal never touches a Proposal the Client can already see', async () => {
  loaded.items = [{ id: 'i-draft', kind: 'proposal', shown: true, proposal_page_id: 'pp-draft' }]
  const result = await tool().run(ctx(draftRequest), { pieces: [{ type: 'intro', title: 'x', text: 'y' }] })
  assert.ok('error' in result)
  assert.equal(mocks.applyAction.mock.calls.length, 0)
})

test('draft_proposal only works inside a Draft with Fixer request', async () => {
  const estimateRequest = { ...draftRequest, kind: 'estimate', proposal_page_id: null }
  for (const background of [undefined, estimateRequest]) {
    const result = await tool().run(ctx(background), { pieces: [] })
    assert.ok('error' in result)
  }
  assert.equal(mocks.applyAction.mock.calls.length, 0)
})

test('draft_proposal needs someone who can edit Leads and Estimates', async () => {
  const result = await tool().run(ctx(draftRequest, 'leads.edit'), { pieces: [{ type: 'intro', title: 'x', text: 'y' }] })
  assert.ok('error' in result)
  assert.equal(mocks.applyAction.mock.calls.length, 0)
})
