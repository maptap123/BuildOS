import assert from 'node:assert/strict'
import { describe, test } from 'vitest'
import { accessFrom, hideMoney, type PermissionRow } from './access'

// Permission rows shaped like the real team's (2026-12-09).
const all = { can_view: true, can_create: true, can_edit: true, can_delete: true, can_export: true, can_manage: true }
const row = (module: string, flags: Partial<typeof all>): PermissionRow => ({
  module, can_view: false, can_create: false, can_edit: false, can_delete: false, can_export: false, can_manage: false, ...flags,
})
const vce = { can_view: true, can_create: true, can_edit: true }

const august = accessFrom('august', [row('admin', all), row('budget', all), row('owners', all), row('jobs', all)])
// Jason: "office, no delete": admin manage without admin delete.
const jason = accessFrom('jason', [row('admin', { ...vce, can_manage: true }), row('budget', vce), row('jobs', vce)])
// An office admin who happens to have no budget row at all.
const officeNoBudgetRow = accessFrom('o', [row('admin', all)])
// Crew: jobs and time clock, budget row present but empty, selections manage (like Chad).
const crew = accessFrom('chad', [row('jobs', vce), row('time_clock', { can_view: true, can_create: true }), row('budget', {}), row('selections', { ...vce, can_manage: true })])
const nobody = accessFrom('cole', [])

describe('can', () => {
  test('a module flag grants exactly that action', () => {
    assert.equal(crew.can('jobs', 'view'), true)
    assert.equal(crew.can('jobs', 'delete'), false)
    assert.equal(crew.can('leads', 'view'), false)
  })

  test('office passes every module check, even without a row for it', () => {
    assert.equal(officeNoBudgetRow.can('budget', 'view'), true)
    assert.equal(officeNoBudgetRow.can('leads', 'edit'), true)
  })

  test('office-no-delete passes everything except deleting', () => {
    assert.equal(jason.can('leads', 'edit'), true)
    assert.equal(jason.can('jobs', 'delete'), false)
    assert.equal(jason.can('leads', 'delete'), false)
    assert.equal(august.can('leads', 'delete'), true)
  })

  test('Meetings: office sees them, crew never; only a meetings.can_delete row deletes', () => {
    const augustWithRow = accessFrom('august', [row('admin', all), row('meetings', all)])
    assert.equal(officeNoBudgetRow.can('meetings', 'view'), true)
    assert.equal(jason.can('meetings', 'view'), true)
    assert.equal(crew.can('meetings', 'view'), false)
    // Office with full admin delete still can't delete a Meeting without its own row.
    assert.equal(officeNoBudgetRow.can('meetings', 'delete'), false)
    assert.equal(augustWithRow.can('meetings', 'delete'), true)
  })

  test('the Owners page is never implied by office: it needs its own row', () => {
    assert.equal(officeNoBudgetRow.can('owners', 'view'), false)
    assert.equal(august.can('owners', 'view'), true)
  })

  test('someone with no rows can do nothing', () => {
    assert.equal(nobody.can('jobs', 'view'), false)
    assert.equal(nobody.isOffice, false)
    assert.equal(nobody.seesMoney, false)
  })
})

describe('who counts as office and who sees money', () => {
  test('office is admin manage', () => {
    assert.equal(august.isOffice, true)
    assert.equal(jason.isOffice, true)
    assert.equal(crew.isOffice, false)
  })

  test('office sees money, crew never, whatever else crew can manage', () => {
    assert.equal(august.seesMoney, true)
    assert.equal(jason.seesMoney, true)
    assert.equal(officeNoBudgetRow.seesMoney, true)
    assert.equal(crew.seesMoney, false)
  })
})

describe('hideMoney', () => {
  const job = { id: 'j1', name: 'Kehoe', contract_amount: 50_000, estimated_cost: 30_000 }

  test('office gets the row untouched', () => {
    assert.deepEqual(hideMoney(august, 'job', job), job)
  })

  test('crew get a job without its contract amount or cost', () => {
    const seen = hideMoney(crew, 'job', job) as Record<string, unknown>
    assert.deepEqual(seen, { id: 'j1', name: 'Kehoe' })
    assert.equal(job.contract_amount, 50_000, 'the original row is not changed')
  })

  test('crew never see pay on a shift, their own included', () => {
    const shift = { id: 's1', hours: 8, hourly_rate: 30, overtime_rate: 45, labor_cost: 240, user: { id: 'chad', full_name: 'Chad', hourly_rate: 30 } }
    assert.deepEqual(hideMoney(crew, 'shift', shift), {
      id: 's1', hours: 8, hourly_rate: null, overtime_rate: null, labor_cost: null, user: { id: 'chad', full_name: 'Chad', hourly_rate: null },
    })
  })

  test('crew see a selection choice price but not JDC cost, nested choices too', () => {
    const selection = { id: 'sel', choices: [{ id: 'c1', price: 900, builder_cost: 600 }] }
    assert.deepEqual(hideMoney(crew, 'selection', selection), { id: 'sel', choices: [{ id: 'c1', price: 900, builder_cost: null }] })
    assert.deepEqual(hideMoney(crew, 'selection', { id: 'c2', builder_cost: 5 }), { id: 'c2', builder_cost: null })
  })

  test('lists are hidden row by row, and empty values pass through', () => {
    assert.deepEqual(hideMoney(crew, 'job', [job]), [{ id: 'j1', name: 'Kehoe' }])
    assert.equal(hideMoney(crew, 'job', null), null)
  })
})
