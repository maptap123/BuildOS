import { test } from 'vitest'
import assert from 'node:assert/strict'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ensureJobCustomerPage } from './jobPage'
import { customerContact, loadCustomerPage } from './server'

// Every Job has a Customer Page: a Job made from a Lead keeps the Lead's page and link;
// a Job created without a Lead gets its own (GLOSSARY.md, issue #12).

type Row = Record<string, unknown>

/** A tiny in-memory stand-in for the Supabase client: just the query shapes these functions use. */
function fakeDb(tables: Record<string, Row[]>) {
  let ids = 0
  const from = (table: string) => {
    const rows = (tables[table] ??= [])
    const filters: ((r: Row) => boolean)[] = []
    let op: { kind: 'select' } | { kind: 'update'; patch: Row } | { kind: 'insert'; rows: Row[] } = { kind: 'select' }
    let limit = Infinity
    const matching = () => rows.filter(r => filters.every(f => f(r))).slice(0, limit)
    const run = (): Row[] => {
      if (op.kind === 'insert') {
        const added = op.rows.map(r => ({
          id: `new-${++ids}`, lead_id: null, job_id: null, public_token: `token-${ids}`.padEnd(40, 'x'),
          link_enabled: true, chosen_proposal_page_id: null, view_count: 0, last_viewed_at: null, ...r,
        }))
        rows.push(...added)
        return added
      }
      const found = matching()
      if (op.kind === 'update') found.forEach(r => Object.assign(r, (op as { patch: Row }).patch))
      return found
    }
    const q = {
      select: () => q,
      eq: (col: string, v: unknown) => { filters.push(r => r[col] === v); return q },
      is: (col: string, v: unknown) => { filters.push(r => (r[col] ?? null) === v); return q },
      in: (col: string, vs: unknown[]) => { filters.push(r => vs.includes(r[col])); return q },
      // PostgREST "a.eq.x,b.eq.y": any one of the eq conditions.
      or: (expr: string) => {
        const conds = expr.split(',').map(c => { const [col, , ...v] = c.split('.'); return [col, v.join('.')] as const })
        filters.push(r => conds.some(([col, v]) => r[col] === v))
        return q
      },
      order: () => q,
      limit: (n: number) => { limit = n; return q },
      update: (patch: Row) => { op = { kind: 'update', patch }; return q },
      insert: (r: Row | Row[]) => { op = { kind: 'insert', rows: Array.isArray(r) ? r : [r] }; return q },
      upsert: (r: Row) => {
        const existing = rows.find(x => x.lead_id === r.lead_id)
        if (existing) { op = { kind: 'update', patch: r }; filters.push(x => x === existing); return q }
        return q.insert(r)
      },
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      single: async () => { const d = run()[0]; return d ? { data: d, error: null } : { data: null, error: { message: 'no row' } } },
      then: (res: (v: { data: Row[]; error: null }) => unknown) => Promise.resolve({ data: run(), error: null }).then(res),
    }
    return q
  }
  return { db: { from } as unknown as SupabaseClient, tables }
}

test('a Job with no Lead gets its own Customer Page, and keeps it', async () => {
  const { db, tables } = fakeDb({ jobs: [{ id: 'job1', lead_id: null, deleted_at: null }], leads: [], customer_pages: [] })

  const first = await ensureJobCustomerPage(db, 'job1', 'user1')
  assert.equal(first.job_id, 'job1')
  assert.equal(first.lead_id, null)

  const again = await ensureJobCustomerPage(db, 'job1', 'user1')
  assert.equal(again.id, first.id)
  assert.equal(again.public_token, first.public_token)
  assert.equal(tables.customer_pages.length, 1)
})

test('a Job-only page addresses the Job\'s Client and names the Job', async () => {
  const { db } = fakeDb({
    jobs: [{ id: 'job1', lead_id: null, deleted_at: null, name: 'Smith Kitchen', client_name: 'Ann Smith', client_email: ' ann@example.com ' }],
    leads: [],
    customer_pages: [],
  })
  const page = await ensureJobCustomerPage(db, 'job1', 'user1')

  assert.deepEqual(await customerContact(db, page), { email: 'ann@example.com', name: 'Ann Smith', projectTitle: 'Smith Kitchen' })
})

test('a Job-only page holds the Job\'s Contracts and Change Orders, and nobody else\'s', async () => {
  const { db } = fakeDb({
    jobs: [{ id: 'job1', lead_id: null, deleted_at: null }],
    leads: [],
    customer_pages: [],
    proposal_pages: [{ id: 'pp-other', lead_id: null, name: 'Stray', html: '<p/>' }],
    contracts: [
      { id: 'c-mine', job_id: 'job1', lead_id: null, estimate_id: 'e1', status: 'signed' },
      { id: 'c-other', job_id: 'job2', lead_id: null, estimate_id: 'e2', status: 'signed' },
    ],
    estimates: [{ id: 'e1', job_id: 'job1', status: 'sent' }, { id: 'e2', job_id: 'job2', status: 'sent' }],
    change_orders: [{ id: 'co1', job_id: 'job1', co_number: 'CO-1', title: 'Extra outlet', status: 'draft' }],
    customer_page_items: [],
    customer_page_updates: [],
  })
  const page = await ensureJobCustomerPage(db, 'job1', 'user1')
  const loaded = await loadCustomerPage(db, page)

  assert.deepEqual(loaded.proposalPages, [])
  assert.deepEqual(loaded.contracts.map(c => c.id), ['c-mine'])
  assert.deepEqual(loaded.changeOrders.map(c => c.id), ['co1'])
  assert.deepEqual(loaded.estimates.map(e => e.id), ['e1'])
})

test('a Job made from a Lead keeps the Lead\'s Customer Page and link', async () => {
  const leadPage = {
    id: 'cp-lead', lead_id: 'lead1', job_id: null, public_token: 'lead-token'.padEnd(40, 'x'), link_enabled: true,
    chosen_proposal_page_id: null, view_count: 3, last_viewed_at: null,
  }
  const { db, tables } = fakeDb({
    jobs: [{ id: 'job1', lead_id: null, deleted_at: null }],
    leads: [{ id: 'lead1', converted_job_id: 'job1' }],
    customer_pages: [leadPage],
  })

  const page = await ensureJobCustomerPage(db, 'job1', 'user1')
  assert.equal(page.id, 'cp-lead')
  assert.equal(page.public_token, leadPage.public_token)
  assert.equal(page.job_id, 'job1')
  assert.equal(tables.customer_pages.length, 1)
})

test('a Job whose Lead never opened its page gets the Lead\'s page, not a Job-only one', async () => {
  const { db, tables } = fakeDb({
    jobs: [{ id: 'job1', lead_id: 'lead1', deleted_at: null }],
    leads: [{ id: 'lead1', converted_job_id: null }],
    customer_pages: [],
  })

  const page = await ensureJobCustomerPage(db, 'job1', 'user1')
  assert.equal(page.lead_id, 'lead1')
  assert.equal(page.job_id, 'job1')

  const again = await ensureJobCustomerPage(db, 'job1', 'user1')
  assert.equal(again.id, page.id)
  assert.equal(tables.customer_pages.length, 1)
})
