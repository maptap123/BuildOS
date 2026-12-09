/**
 * Fixer editing existing estimate lines on an explicit instruction
 * ================================================================
 *   npm run test:fixer:line-edits
 *
 * Runs supabase/migrations/20261209170000_fixer_edits_estimate_lines.sql against an
 * in-memory Postgres and checks every rule it enforces.
 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createFixerTestDb } from './fixer-test-db'

const EST = '10000000-0000-4000-8000-000000000001'
const USER = '20000000-0000-4000-8000-000000000001'
const REQ = '30000000-0000-4000-8000-000000000001'
const LEASE = '40000000-0000-4000-8000-000000000001'
const TILE = '50000000-0000-4000-8000-000000000001'
const PAINT = '50000000-0000-4000-8000-000000000002'
const op = (n: number) => `60000000-0000-4000-8000-${String(n).padStart(12, '0')}`

async function main() {
  const db = await createFixerTestDb()
  await db.exec(`
    alter table estimate_lines add column notes text, add column allowance text, add column client_visible boolean default true,
      add column created_at timestamptz default now(), add column updated_at timestamptz default now();
    create table allowances(id uuid primary key default gen_random_uuid(), estimate_line_id uuid references estimate_lines(id));
  `)
  await db.exec(await readFile('supabase/migrations/20261209170000_fixer_edits_estimate_lines.sql', 'utf8'))
  await db.query('insert into users values ($1)', [USER])
  await db.query('insert into estimates(id) values ($1)', [EST])
  await db.query(`insert into estimate_lines(id, estimate_id, description, quantity, unit_cost, material_cost, markup_pct, sort_order)
    values ($1, $3, 'Floor tile', 32, 6, 6, 50, 1), ($2, $3, 'Paint walls', 1, 900, 900, 50, 2)`, [TILE, PAINT, EST])
  await db.query(`insert into fixer_requests(id, user_id, estimate_id, message, status, lease_token, lease_until, deadline)
    values ($1, $2, $3, 'Please change the tile quantity to 40 and delete the paint line.', 'running', $4, now() + interval '5 min', now() + interval '10 min')`,
    [REQ, USER, EST, LEASE])

  const read = async () => (await db.query<{ r: { lines: { id: string; revision: string; quantity: string }[] } }>(
    'select read_fixer_estimate_lines($1, $2) r', [REQ, LEASE])).rows[0].r
  const change = (n: number, operation: string, line: string, revision: string, patch: object, quote: string, explicit = true) =>
    db.query<{ r: Record<string, unknown> }>('select change_fixer_estimate_line($1,$2,$3,$4,$5,$6,$7,$8,$9) r',
      [REQ, LEASE, op(n), operation, line, revision, JSON.stringify(patch), quote, explicit]).then(x => x.rows[0].r)
  const refused = async (p: Promise<unknown>, why: RegExp) => { await assert.rejects(p, why) }

  let lines = (await read()).lines
  assert.equal(lines.length, 2)
  const tile = lines.find(l => l.id === TILE)!
  const quote = 'change the tile quantity to 40'

  await refused(change(1, 'edit', TILE, tile.revision, { quantity: 40 }, 'make tile 99 please'), /not in the user's message/)
  await refused(change(2, 'edit', TILE, tile.revision, { quantity: 40 }, quote, false), /explicit/)
  await refused(change(3, 'edit', TILE, tile.revision, { unit_cost: 1 }, quote), /only quantity, markup_pct, notes or allowance/)
  await refused(change(4, 'edit', TILE, tile.revision, { description: 'Gold tile' }, quote), /only quantity/)
  await refused(change(5, 'edit', TILE, tile.revision, { quantity: -1 }, quote), /out of range/)
  await refused(change(6, 'edit', TILE, 'f'.repeat(32), { quantity: 40 }, quote), /read it again/)

  const edited = await change(7, 'edit', TILE, tile.revision, { quantity: 40 }, quote)
  assert.equal(edited.applied, true)
  assert.equal(Number((edited.after as { quantity: string }).quantity), 40)
  const again = await change(7, 'edit', TILE, tile.revision, { quantity: 40 }, quote)
  assert.equal(again.repeat, true, 'a retried call is not applied twice')
  await refused(change(8, 'edit', TILE, tile.revision, { quantity: 41 }, quote), /read it again/)

  lines = (await read()).lines
  assert.equal(Number(lines.find(l => l.id === TILE)!.quantity), 40)
  const row = (await db.query<{ unit_cost: string; description: string }>('select unit_cost, description from estimate_lines where id=$1', [TILE])).rows[0]
  assert.equal(Number(row.unit_cost), 6, 'price untouched')
  assert.equal(row.description, 'Floor tile', 'name untouched')

  const paint = lines.find(l => l.id === PAINT)!
  await db.query('insert into allowances(estimate_line_id) values ($1)', [PAINT])
  await refused(change(9, 'delete', PAINT, paint.revision, {}, 'delete the paint line'), /Selections allowance/)
  await db.query('delete from allowances')
  await refused(change(10, 'delete', PAINT, paint.revision, { quantity: 1 }, 'delete the paint line'), /empty patch/)
  assert.equal((await change(11, 'delete', PAINT, paint.revision, {}, 'delete the paint line')).applied, true)
  assert.equal((await read()).lines.length, 1)

  const log = (await db.query<{ operation: string; before: { quantity: string }; instruction_quote: string }>(
    'select operation, before, instruction_quote from fixer_line_changes order by created_at, operation desc')).rows
  assert.deepEqual(log.map(l => l.operation).sort(), ['delete', 'edit'])
  assert.equal(Number(log.find(l => l.operation === 'edit')!.before.quantity), 32, 'log keeps the line as it was')

  await db.query('update estimates set is_locked = true where id = $1', [EST])
  const t2 = (await read()).lines[0]
  await refused(change(12, 'edit', TILE, t2.revision, { notes: 'x' }, quote), /locked/)
  await db.query('update estimates set is_locked = false where id = $1', [EST])

  await db.query(`update fixer_requests set status = 'completed' where id = $1`, [REQ])
  await refused(read(), /lease no longer valid/)
  await refused(change(13, 'edit', TILE, t2.revision, { notes: 'x' }, quote), /lease no longer valid/)

  console.log('PASS: Fixer line edits: explicit quote, allowed fields only, stale revision, idempotent retry, allowance and lock guards, audit log, lease')
}
main().catch(e => { console.error(e); process.exit(1) })
