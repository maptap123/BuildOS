import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

type Row = Record<string, unknown>
class Query {
  columns = '*'
  constructor(public rows: Row[], private onInsert: (rows: Row[]) => Row[] = r => r) {}
  insert(rows: Row[]) { this.rows = this.onInsert(rows); return this }
  limit() { return this }
  range() { return this }
  or() { return this }
  select(columns = '*') { this.columns = columns; return this }
  eq(key: string, value: unknown) { this.rows = this.rows.filter(r => r[key] === value); return this }
  in(key: string, values: unknown[]) { this.rows = this.rows.filter(r => values.includes(r[key])); return this }
  is(key: string, value: unknown) { this.rows = this.rows.filter(r => (r[key] ?? null) === value); return this }
  gt(key: string, value: string) { this.rows = this.rows.filter(r => String(r[key]) > value); return this }
  order() { return this }
  result() { return this.rows.map(r => this.columns === '*' ? r : Object.fromEntries(this.columns.split(',').map(k => k.trim()).map(k => [k, r[k]]))) }
  async single() { return { data: this.result()[0] ?? null, error: null } }
  async maybeSingle() { return this.single() }
  then<T>(callback: (result: { data: Row[]; error: null }) => T) { return Promise.resolve(callback({ data: this.result(), error: null })) }
}

async function main() {
  const uid = '10000000-0000-4000-8000-000000000001', eid = '20000000-0000-4000-8000-000000000001'
  const id = '30000000-0000-4000-8000-000000000001', lease = '40000000-0000-4000-8000-000000000001'
  const state = { user: null as { id: string } | null, tables: {} as Record<string, Row[]>, calls: [] as { name: string; args: Row }[] }
  const admin = {
    from: (table: string) => new Query([...(state.tables[table] ?? [])], rows => {
      const added = rows.map((r, i) => ({ id: `${table}-${(state.tables[table]?.length ?? 0) + i}`, ...r }))
      ;(state.tables[table] ??= []).push(...added)
      return added
    }),
    rpc: async (name: string, args: Row = {}) => { state.calls.push({ name, args }); return { data: name === 'enqueue_fixer_request' ? { id: args.p_id, status: 'queued' } : null, error: null } },
  }
  const globals = globalThis as unknown as { __fixerRouteTest: { admin: typeof admin; getUser: () => { data: { user: typeof state.user } } } }
  globals.__fixerRouteTest = { admin, getUser: () => ({ data: { user: state.user } }) }
  const compiled = await build({ stdin: { contents: `export * as requests from './src/app/api/hermes/requests/route'; export * as worker from './src/app/api/hermes/worker/route'; export * as agent from './src/app/api/agent/route';`, resolveDir: process.cwd(), loader: 'ts' },
    bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external',
    plugins: [{ name: 'test-auth-and-database', setup(build) {
      build.onResolve({ filter: /lib\/supabase\/(admin|server)$/ }, args => ({ path: args.path.endsWith('/admin') ? 'admin' : 'server', namespace: 'test-db' }))
      build.onLoad({ filter: /.*/, namespace: 'test-db' }, args => ({ contents: args.path === 'admin'
        ? 'export function createAdminClient(){ return globalThis.__fixerRouteTest.admin }'
        : 'export async function createClient(){ return {auth:{getUser:async()=>globalThis.__fixerRouteTest.getUser()}} }', loader: 'js' }))
    } }],
  })
  await mkdir('.playwright-mcp', { recursive: true })
  const file = resolve('.playwright-mcp/fixer-route-tests.cjs')
  await writeFile(file, compiled.outputFiles[0].text)
  const routes = createRequire(import.meta.url)(file) as Record<string, Record<string, (r: Request) => Promise<Response>>>
  const get = () => new Request(`https://buildos.test/api/hermes/requests?estimate_id=${eid}`)
  const post = (body: Row, token?: string) => new Request('https://buildos.test/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })
  assert.equal((await routes.requests.GET(get())).status, 401)
  state.user = { id: uid }
  state.tables.users = [{ id: uid, is_active: true }]
  assert.equal((await routes.requests.GET(get())).status, 403)
  state.tables.user_permissions = [{ user_id: uid, module: 'ai', can_view: true }, { user_id: uid, module: 'budget', can_view: true, can_create: true }]
  state.tables.fixer_requests = [
    { id, user_id: uid, estimate_id: eid, message: 'Own question', status: 'completed', lease_token: 'SECRET' },
    { id: 'another', user_id: 'other-user', estimate_id: eid, message: 'Private question' },
    { id: 'third', user_id: uid, estimate_id: 'other-estimate', message: 'Other estimate' },
  ]
  const history = await (await routes.requests.GET(get())).json()
  assert.equal(history.length, 1)
  assert.equal(history[0].message, 'Own question')
  assert.equal(history[0].lease_token, undefined)
  assert.equal((await routes.requests.POST(post({ id, estimate_id: eid, message: 'Different question' }))).status, 409)
  assert.equal((await routes.requests.POST(post({ id, estimate_id: eid, message: 'Own question' }))).status, 200)
  state.tables.fixer_requests = []
  assert.equal((await routes.requests.POST(post({ id, estimate_id: eid, message: 'New question' }))).status, 503)
  assert.equal(state.calls.filter(c => c.name === 'enqueue_fixer_request').length, 0)
  process.env.FIXER_BACKGROUND_ENABLED = 'true'
  state.tables.fixer_worker_health = [{ id: 'hermes', seen_at: new Date().toISOString() }]
  assert.equal((await routes.requests.POST(post({ id, estimate_id: eid, message: 'New question', user_id: 'attacker-chosen' }))).status, 202)
  assert.equal(state.calls.find(c => c.name === 'enqueue_fixer_request')?.args.p_user, uid)
  assert.equal((await routes.worker.POST(post({ action: 'claim' }, 'wrong'))).status, 401)
  const token = `fixer.${id}.${lease}`
  assert.equal((await routes.agent.POST(post({ tool: 'add_estimate_lines', params: { estimate_id: eid, lines: [] } }, token))).status, 403)
  state.tables.fixer_requests = [{ id, user_id: uid, estimate_id: eid, lease_token: lease, status: 'running', lease_until: new Date(Date.now() + 60000).toISOString(), deadline: new Date(Date.now() + 120000).toISOString() }]
  assert.equal((await routes.agent.POST(post({ tool: 'create_task' }, token))).status, 403)
  assert.equal((await routes.agent.POST(post({ tool: 'add_estimate_lines', params: { estimate_id: 'another-estimate', lines: [] } }, token))).status, 403)
  assert.equal((await routes.agent.POST(post({ tool: 'add_estimate_lines', params: { estimate_id: eid, lines: [] } }, token))).status, 400)

  // The gateway's shared service key (SMS, floating panel) must only ever propose. There
  // used to be a direct-write branch here, gated on a builder "review window" that nothing
  // opened any more — so in practice every call from this path wrote straight onto the estimate.
  process.env.HERMES_JDC_API_KEY = 'service-key-for-tests'
  process.env.HERMES_JDC_USER_ID = uid
  const histEstimate = '50000000-0000-4000-8000-000000000001'
  state.tables.estimates = [{ id: eid, lead_id: 'lead-1', title: 'Kitchen' }]
  state.tables.historical_estimate_lines = [{ id: 'hist-1', historical_estimate_id: histEstimate, row_number: 1,
    description: 'Remove kitchen cabinet', cost_code: '02.1000', division_num: 2, division_name: 'Tear-Out and Demolition',
    uom: 'EA', cost_type: 'Labor', unit_cost: 120 }]
  state.tables.estimate_lines = []
  state.tables.estimate_line_proposals = []
  const viaService = await routes.agent.POST(post({ tool: 'add_estimate_lines', params: { estimate_id: eid, lines: [
    { line_id: 'hist-1', description: 'Rip out the cabinets', quantity: 3, labor_cost: 120 },
    { description: 'Install a moon-rock backsplash', quantity: 1 },
  ] } }, 'service-key-for-tests'))
  assert.equal(viaService.status, 200, await viaService.clone().text())
  const serviceBody = await viaService.json()
  assert.equal(serviceBody.data.added, 0)
  assert.equal(serviceBody.data.proposed, 2)
  assert.equal(state.tables.estimate_lines.length, 0, 'Service-key Fixer calls never write estimate lines directly')
  assert.equal(state.tables.estimate_line_proposals.length, 2, 'Sourced and unsourced lines are both staged for review')
  const [sourcedRow, unsourcedRow] = state.tables.estimate_line_proposals
  assert.equal(sourcedRow.description, 'Remove kitchen cabinet', 'Name comes from the cited line, never the model')
  assert.equal(sourcedRow.name_status, 'sourced')
  assert.equal(unsourcedRow.name_status, 'unsourced')
  assert.notEqual(unsourcedRow.description, 'Install a moon-rock backsplash', 'A model-typed name is never stored as the line name')
  // Crew never see money (CLEANUP.md "Permission rules"): QuickBooks change requests are
  // Finance-only, and a job list without Budget view never carries the contract amount.
  assert.equal((await routes.agent.POST(post({ tool: 'list_quickbooks_change_requests', params: {} }, 'service-key-for-tests'))).status, 403)
  assert.equal((await routes.agent.POST(post({ tool: 'propose_quickbooks_change', params: {} }, 'service-key-for-tests'))).status, 403)
  const officePerms = state.tables.user_permissions
  state.tables.jobs = [{ id: 'job-1', job_number: 'J-1', name: 'Crew job', status: 'active', contract_amount: 369000, estimated_cost: 250000 }]
  state.tables.user_permissions = [{ user_id: uid, module: 'ai', can_view: true }, { user_id: uid, module: 'jobs', can_view: true }]
  const crewJobs = await routes.agent.POST(post({ tool: 'list_jobs', params: {} }, 'service-key-for-tests'))
  assert.equal(crewJobs.status, 200)
  const crewJobsText = await crewJobs.text()
  assert.match(crewJobsText, /Crew job/)
  assert.doesNotMatch(crewJobsText, /369000|250000|contract_amount|estimated_cost/, 'Crew job reads carry no money')
  state.tables.user_permissions = [...state.tables.user_permissions, { user_id: uid, module: 'budget', can_view: true }]
  assert.match(await (await routes.agent.POST(post({ tool: 'list_jobs', params: {} }, 'service-key-for-tests'))).text(), /369000/, 'Budget viewers still see the contract amount')
  state.tables.user_permissions = officePerms
  delete process.env.HERMES_JDC_API_KEY
  delete process.env.HERMES_JDC_USER_ID
  state.tables.users[0].is_active = false
  assert.equal((await routes.agent.POST(post({ tool: 'find_line_pricing', params: { item: 'Framing' } }, token))).status, 403)
  delete process.env.FIXER_BACKGROUND_ENABLED
  console.log('PASS: actual routes enforce auth, user/estimate isolation, secret filtering, idempotency, worker readiness, scoped tools, proposal-only estimate writes, no money for crew and revoked access')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
