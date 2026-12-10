/**
 * Draft with Fixer: the database rules (issue #21)
 * ================================================
 *   npm run test:fixer:drafts
 *
 * Runs supabase/migrations/20261210180000_fixer_proposal_drafts.sql (after the queue and
 * line-edit migrations) against an in-memory Postgres: a draft request is queued for its own
 * Proposal, may reference a locked Estimate, and can never propose, edit or delete its lines.
 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createFixerTestDb } from './fixer-test-db'

const EST = '10000000-0000-4000-8000-000000000001'
const USER = '20000000-0000-4000-8000-000000000001'
const DRAFT = '30000000-0000-4000-8000-000000000001'
const TURN = '30000000-0000-4000-8000-000000000002'
const PAGE = '70000000-0000-4000-8000-000000000001'
const OLD_PAGE = '70000000-0000-4000-8000-000000000002'
const TILE = '50000000-0000-4000-8000-000000000001'

async function main() {
  const db = await createFixerTestDb()
  await db.exec(`
    alter table estimate_lines add column notes text, add column allowance text, add column client_visible boolean default true,
      add column created_at timestamptz default now(), add column updated_at timestamptz default now();
    create table allowances(id uuid primary key default gen_random_uuid(), estimate_line_id uuid references estimate_lines(id));
    create table proposal_pages(id uuid primary key, pieces jsonb, html text);
  `)
  await db.exec(await readFile('supabase/migrations/20261209170000_fixer_edits_estimate_lines.sql', 'utf8'))
  await db.exec(await readFile('supabase/migrations/20261210180000_fixer_proposal_drafts.sql', 'utf8'))
  await db.query('insert into users values ($1)', [USER])
  // A sent Estimate is locked: the Estimate Builder's Fixer can't touch it, but a draft may show it.
  await db.query('insert into estimates(id, is_locked) values ($1, true)', [EST])
  await db.query(`insert into estimate_lines(id, estimate_id, description, quantity, unit_cost, material_cost, markup_pct, sort_order)
    values ($1, $2, 'Floor tile', 32, 6, 6, 50, 1)`, [TILE, EST])
  await db.query(`insert into proposal_pages values ($1, '[]', null), ($2, null, '<html>Rosie</html>')`, [PAGE, OLD_PAGE])

  const enqueue = (id: string, page: string) =>
    db.query<{ r: Record<string, unknown> }>('select enqueue_fixer_draft($1,$2,$3,$4,$5) r', [id, USER, EST, page, 'Primary bath, curbless shower'])
  const queued = (await enqueue(DRAFT, PAGE)).rows[0].r
  assert.equal(queued.kind, 'proposal_draft')
  assert.equal(queued.proposal_page_id, PAGE)
  assert.ok(!('lease_token' in queued))
  assert.equal((await enqueue(DRAFT, PAGE)).rows[0].r.id, DRAFT, 'a retried submission is the same request')
  await assert.rejects(enqueue('30000000-0000-4000-8000-000000000003', PAGE), /duplicate key|unique/i, 'one active draft per Proposal')
  await assert.rejects(enqueue('30000000-0000-4000-8000-000000000004', OLD_PAGE), /Draft Proposal unavailable/, 'never an old-style Proposal')
  await assert.rejects(db.query(`insert into fixer_requests(id,user_id,estimate_id,message,kind) values ($1,$2,$3,'x','proposal_draft')`,
    ['30000000-0000-4000-8000-000000000005', USER, EST]), /kind_check/, 'a draft is always bound to a Proposal')

  // An Estimate Builder turn on the same Estimate isn't blocked by a draft.
  await db.query('update estimates set is_locked = false where id = $1', [EST])
  await db.query('select enqueue_fixer_request($1,$2,$3,$4)', [TURN, USER, EST, 'Price the tile'])
  assert.equal((await db.query<{ kind: string }>('select kind from fixer_requests where id = $1', [TURN])).rows[0].kind, 'estimate')

  // Lease the draft as the worker would, then try every line write the Estimate tools make.
  const LEASE = (await db.query<{ r: { lease_token: string; id: string } }>('select claim_fixer_request() r')).rows[0].r
  assert.equal(LEASE.id, DRAFT)
  await assert.rejects(db.query('select stage_fixer_lines($1,$2,$3,$4)', [DRAFT, LEASE.lease_token, 'h1',
    JSON.stringify([{ description: 'Invented line', name_status: 'sourced', quantity: 1, unit_cost: 1 }])]), /never changes the Estimate/)
  const { rows: [{ r: read }] } = await db.query<{ r: { lines: { id: string; revision: string }[] } }>(
    'select read_fixer_estimate_lines($1,$2) r', [DRAFT, LEASE.lease_token])
  await db.query("update fixer_requests set message = 'delete the tile line please' where id = $1", [DRAFT])
  await assert.rejects(db.query('select change_fixer_estimate_line($1,$2,$3,$4,$5,$6,$7,$8,$9)', [DRAFT, LEASE.lease_token,
    '60000000-0000-4000-8000-000000000001', 'delete', TILE, read.lines[0].revision, '{}', 'delete the tile line', true]), /never changes the Estimate/)
  await assert.rejects(db.query('select change_fixer_estimate_line($1,$2,$3,$4,$5,$6,$7,$8,$9)', [DRAFT, LEASE.lease_token,
    '60000000-0000-4000-8000-000000000002', 'edit', TILE, read.lines[0].revision, '{"quantity": 99}', 'delete the tile line', true]), /never changes the Estimate/)

  const lines = (await db.query<{ quantity: string }>('select quantity from estimate_lines where estimate_id = $1', [EST])).rows
  assert.deepEqual(lines.map(l => Number(l.quantity)), [32], 'the Estimate is unchanged')
  assert.equal((await db.query('select 1 from estimate_line_proposals')).rows.length, 0, 'no lines proposed')
  console.log('Draft with Fixer database rules: all passed')
}

main().catch(e => { console.error(e); process.exit(1) })
