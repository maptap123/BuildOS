import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import { accessFrom, type PermissionRow } from '@/lib/access/access'
import { getTool, type ToolContext } from './index'

vi.mock('@/lib/selections/board', () => ({
  loadSelectionsBoard: vi.fn(async (_db: unknown, jobId: string, _userId: string, opts: { includeCost?: boolean }) => ({
    estimate: null,
    allowances: [{ id: 'a1', title: 'Tile', amount: 500, spent: 0, remaining: 500, selection_count: 0 }],
    selections: [{ id: 's1', title: 'Floor tile', choices: [{ id: 'c1', builder_cost: opts?.includeCost ? 40 : null }] }],
    estimateLines: [],
    changeOrders: [],
    vendors: [],
    jobId,
  })),
}))

type Reply = { data: unknown; error: { message: string } | null }

/** A stand-in for the Supabase client: answers each table with a set reply and remembers every call. */
function fakeDb(replies: Record<string, Reply | Reply[]>) {
  const calls: { table: string; ops: [string, unknown[]][] }[] = []
  const db = {
    from(table: string) {
      const entry = { table, ops: [] as [string, unknown[]][] }
      calls.push(entry)
      const queued = replies[table]
      const reply = Array.isArray(queued) ? (queued.shift() ?? { data: null, error: null }) : (queued ?? { data: null, error: null })
      const builder: Record<string, unknown> = {}
      for (const op of ['select', 'eq', 'neq', 'is', 'not', 'or', 'ilike', 'gte', 'lt', 'lte', 'order', 'limit', 'range', 'in', 'maybeSingle', 'single']) {
        builder[op] = (...args: unknown[]) => { entry.ops.push([op, args]); return builder }
      }
      builder.then = (resolve: (r: Reply) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(reply).then(resolve, reject)
      return builder
    },
  }
  return { db, calls }
}

function perms(...flags: string[]): PermissionRow[] {
  const rows = new Map<string, PermissionRow>()
  for (const flag of flags) {
    const [module, action] = flag.split('.')
    const row = rows.get(module) ?? { module, can_view: null, can_create: null, can_edit: null, can_delete: null, can_export: null, can_manage: null }
    ;(row as unknown as Record<string, boolean>)[`can_${action}`] = true
    rows.set(module, row)
  }
  return [...rows.values()]
}

function ctx(db: unknown, ...flags: string[]): ToolContext {
  return { db, user: { id: 'u1' }, access: accessFrom('u1', perms(...flags)) } as unknown as ToolContext
}

const run = (name: string, c: ToolContext, params: Record<string, unknown> = {}) => getTool(name)!.run(c, params)
const denied = (r: unknown) => typeof r === 'object' && r !== null && 'status' in r && (r as { status: number }).status === 403

test('list_contacts opens for whoever can open the Contacts page', async () => {
  for (const flag of ['contacts.view', 'jobs.create', 'jobs.edit']) {
    const { db } = fakeDb({ contacts: { data: [], error: null } })
    assert.ok(!denied(await run('list_contacts', ctx(db, flag))), flag)
  }
  const { db } = fakeDb({})
  assert.ok(denied(await run('list_contacts', ctx(db, 'jobs.view'))), 'jobs.view alone does not open Contacts')
})

test('list_vendors opens for whoever can open the Vendors page', async () => {
  for (const flag of ['vendors.view', 'jobs.create', 'jobs.edit']) {
    const { db } = fakeDb({ vendors: { data: [], error: null } })
    assert.ok(!denied(await run('list_vendors', ctx(db, flag))), flag)
  }
  const { db } = fakeDb({})
  assert.ok(denied(await run('list_vendors', ctx(db, 'jobs.view'))), 'jobs.view alone does not open Vendors')
})

test('list_documents leaves out files on Jobs in the trash', async () => {
  const { db } = fakeDb({
    documents: {
      data: [
        { id: 'd1', file_name: 'plan.pdf', job: { name: 'Smith', deleted_at: null } },
        { id: 'd2', file_name: 'old.pdf', job: { name: 'Gone', deleted_at: '2026-11-01T00:00:00Z' } },
        { id: 'd3', file_name: 'loose.pdf', job: null },
      ],
      error: null,
    },
  })
  const result = await run('list_documents', ctx(db, 'documents.view'))
  assert.ok('ok' in result)
  const { documents, count } = result.data as { documents: { id: string }[]; count: number }
  assert.deepEqual(documents.map(d => d.id), ['d1', 'd3'])
  assert.equal(count, 2)
})

test('list_shifts reads dates as New York days, summer and winter', async () => {
  const { db, calls } = fakeDb({ time_entries: { data: [], error: null } })
  await run('list_shifts', ctx(db), { date_from: '2026-07-01', date_to: '2026-12-01' })
  const ops = calls[0].ops
  assert.deepEqual(ops.find(([op]) => op === 'gte')?.[1], ['clock_in', '2026-07-01T04:00:00.000Z'])
  assert.deepEqual(ops.find(([op]) => op === 'lt')?.[1], ['clock_in', '2026-12-02T05:00:00.000Z'])
})

test('get_template lists a Job template\'s parts in their set order', async () => {
  const { db, calls } = fakeDb({
    job_templates: { data: { id: 't1', name: 'Kitchen' }, error: null },
    job_template_schedule_items: { data: [], error: null },
    job_template_tasks: { data: [], error: null },
    job_template_selections: { data: [], error: null },
  })
  const result = await run('get_template', ctx(db, 'jobs.view'), { kind: 'job', template_id: 't1' })
  assert.ok('ok' in result)
  for (const table of ['job_template_schedule_items', 'job_template_tasks', 'job_template_selections']) {
    const ops = calls.find(c => c.table === table)!.ops
    assert.ok(ops.some(([op, args]) => op === 'order' && args[0] === 'sort_order'), table)
  }
})

test('a failed database read is an error, not an empty answer', async () => {
  const broken = { data: null, error: { message: 'boom' } }
  const cases: [string, Record<string, Reply>, string[], Record<string, unknown>][] = [
    ['list_templates', { job_templates: broken, activity_templates: broken, document_templates: broken }, ['jobs.view'], {}],
    ['get_template', { job_templates: { data: { id: 't1' }, error: null }, job_template_schedule_items: broken }, ['jobs.view'], { kind: 'job', template_id: 't1' }],
    ['get_template', { activity_templates: broken }, ['jobs.view'], { kind: 'activity', template_id: 't1' }],
    ['get_customer_page', { jobs: broken }, ['leads.view'], { job_id: 'j1' }],
    ['get_customer_page', { customer_pages: broken }, ['leads.view'], { lead_id: 'l1' }],
    ['list_contracts', { jobs: broken }, ['leads.view'], { job_id: 'j1' }],
  ]
  for (const [name, replies, flags, params] of cases) {
    const { db } = fakeDb(replies)
    const outcome = await run(name, ctx(db, ...flags), params).then(r => r, (e: unknown) => ({ thrown: e }))
    assert.ok(!('ok' in outcome), `${name} ${JSON.stringify(params)} answered as if nothing was wrong`)
  }
})

test('list_selections answers from the Selections board, hiding JDC\'s cost from anyone who doesn\'t see money', async () => {
  const { db } = fakeDb({})
  const hidden = await run('list_selections', ctx(db, 'selections.view'), { job_id: 'j1' })
  assert.ok('ok' in hidden)
  const h = hidden.data as { allowances: { id: string }[]; selections: { choices: { builder_cost: number | null }[] }[] }
  assert.deepEqual(h.allowances.map(a => a.id), ['a1'])
  assert.equal(h.selections[0].choices[0].builder_cost, null)

  const shown = await run('list_selections', ctx(db, 'selections.view', 'budget.view'), { job_id: 'j1' })
  assert.ok('ok' in shown)
  assert.equal((shown.data as typeof h).selections[0].choices[0].builder_cost, 40)
})
