import assert from 'node:assert/strict'
import { describe, test } from 'vitest'
import { accessFrom, type PermissionRow } from '@/lib/access/access'
import { jobFieldsFrom } from './fields'

const all = { can_view: true, can_create: true, can_edit: true, can_delete: true, can_export: true, can_manage: true }
const row = (module: string, flags: Partial<typeof all>): PermissionRow => ({
  module, can_view: false, can_create: false, can_edit: false, can_delete: false, can_export: false, can_manage: false, ...flags,
})
const vce = { can_view: true, can_create: true, can_edit: true }
const office = accessFrom('lisa', [row('admin', all), row('budget', all), row('jobs', all)])
// Like Cane, Chad and Kevin (2026-12-10): may create and edit jobs, never money.
const crew = accessFrom('chad', [row('jobs', vce), row('budget', {})])

const newJob = { name: ' Bryant Bath ', client_name: 'Kim Bryant', site_address: '1 Main St', status: 'lead' }

describe('creating a job', () => {
  test('keeps the job fields, trimmed', () => {
    const r = jobFieldsFrom(office, { ...newJob, city: ' Nashville ', tags: [' Bath ', '', 'Kitchen'] }, 'create')
    assert.ok(r.ok)
    assert.equal(r.fields.name, 'Bryant Bath')
    assert.equal(r.fields.city, 'Nashville')
    assert.deepEqual(r.fields.tags, ['Bath', 'Kitchen'])
  })

  test('drops anything that is not a job field (trash, owner, QuickBooks links)', () => {
    const r = jobFieldsFrom(office, { ...newJob, deleted_at: '2026-01-01', created_by: 'x', qb_project_id: '9', id: 'y' }, 'create')
    assert.ok(r.ok)
    for (const key of ['deleted_at', 'created_by', 'qb_project_id', 'id']) assert.equal(key in r.fields, false, key)
  })

  test('crew cannot set money; office can', () => {
    const money = { contract_amount: 50000, estimated_cost: 30000 }
    const byCrew = jobFieldsFrom(crew, { ...newJob, ...money }, 'create')
    const byOffice = jobFieldsFrom(office, { ...newJob, ...money }, 'create')
    assert.ok(byCrew.ok && byOffice.ok)
    assert.equal('contract_amount' in byCrew.fields, false)
    assert.equal('estimated_cost' in byCrew.fields, false)
    assert.equal(byOffice.fields.contract_amount, 50000)
  })

  test('needs a name', () => {
    const r = jobFieldsFrom(office, { ...newJob, name: '   ' }, 'create')
    assert.deepEqual(r, { ok: false, error: 'Job name is required' })
  })

  test('may carry its own job number', () => {
    const r = jobFieldsFrom(office, { ...newJob, job_number: ' JDC-OLD-7 ' }, 'create')
    assert.ok(r.ok)
    assert.equal(r.fields.job_number, 'JDC-OLD-7')
  })
})

describe('editing a job', () => {
  test('a status must be one of the six', () => {
    assert.deepEqual(jobFieldsFrom(office, { status: 'done' }, 'edit'), { ok: false, error: 'Invalid status' })
    assert.ok(jobFieldsFrom(office, { status: 'warranty' }, 'edit').ok)
  })

  test('only the fields sent are changed', () => {
    const r = jobFieldsFrom(crew, { status: 'active' }, 'edit')
    assert.deepEqual(r, { ok: true, fields: { status: 'active' } })
  })

  test('crew money edits are dropped, leaving nothing to save', () => {
    assert.deepEqual(jobFieldsFrom(crew, { contract_amount: 1 }, 'edit'), { ok: false, error: 'No valid fields provided' })
  })

  test('the job number and closeout list follow the old rules: number fixed, checklist editable', () => {
    const r = jobFieldsFrom(office, { job_number: 'X', closeout_checklist: { punch: true } }, 'edit')
    assert.deepEqual(r, { ok: true, fields: { closeout_checklist: { punch: true } } })
  })

  test('a name can be changed but not blanked', () => {
    assert.deepEqual(jobFieldsFrom(office, { name: ' ' }, 'edit'), { ok: false, error: 'Job name is required' })
  })

  test('a body that is not an object changes nothing', () => {
    assert.deepEqual(jobFieldsFrom(office, null, 'edit'), { ok: false, error: 'No valid fields provided' })
  })
})
