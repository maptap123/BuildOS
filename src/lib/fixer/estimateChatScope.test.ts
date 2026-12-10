import { beforeEach, test, vi } from 'vitest'
import assert from 'node:assert/strict'

// The Estimate Builder chat (its saved requests, and the history the worker sends Fixer)
// only ever holds Estimate Builder requests: a Draft-with-Fixer request on the same
// Estimate (issue #21) never shows in it or feeds it.

/** Every filter each query ran, e.g. ["fixer_requests", "eq user_id u1", ...]. */
let queries: string[][] = []
let claimed: Record<string, unknown> | null = null

function fakeDb() {
  return {
    rpc: async (name: string) => ({ data: name === 'claim_fixer_request' ? claimed : null, error: null }),
    from(table: string) {
      const q = [table]
      queries.push(q)
      const b: Record<string, unknown> = {}
      for (const op of ['select', 'order', 'limit', 'lt', 'in']) b[op] = () => b
      b.eq = (col: string, val: unknown) => { q.push(`eq ${col} ${val}`); return b }
      b.single = b.maybeSingle = () => b
      b.then = (resolve: (r: unknown) => unknown) => resolve({
        data: table === 'estimates' ? { id: 'e1', is_locked: false } : table === 'fixer_requests' ? [] : [],
        error: null,
      })
      return b
    },
  }
}

const db = fakeDb()
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => db }))
vi.mock('@/lib/fixer/background', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/fixer/background')>(),
  backgroundGuard: async () => ({ admin: db, user: { id: 'u1' } }),
  canUseBackground: async () => true,
}))

const ESTIMATE = '11111111-1111-4111-8111-111111111111'
const historyQueries = () => queries.filter(q => q[0] === 'fixer_requests' && q.some(f => f.startsWith('eq estimate_id')))

beforeEach(() => { queries = []; claimed = null })

test('the Estimate Builder chat lists only Estimate Builder requests', async () => {
  const { GET } = await import('@/app/api/hermes/requests/route')
  await GET(new Request(`http://x/api/hermes/requests?estimate_id=${ESTIMATE}`))
  const [q] = historyQueries()
  assert.ok(q?.includes('eq kind estimate'), JSON.stringify(queries))
})

test('the worker gives Fixer only earlier Estimate Builder requests as history', async () => {
  process.env.FIXER_WORKER_KEY = 'k'.repeat(40)
  claimed = { id: 'r1', user_id: 'u1', estimate_id: ESTIMATE, lease_token: 'l', created_at: '2026-12-10', kind: 'estimate' }
  const { POST } = await import('@/app/api/hermes/worker/route')
  await POST(new Request('http://x/api/hermes/worker', {
    method: 'POST', headers: { authorization: `Bearer ${'k'.repeat(40)}` }, body: JSON.stringify({ action: 'claim' }),
  }))
  const [q] = historyQueries()
  assert.ok(q?.includes('eq kind estimate'), JSON.stringify(queries))
})
