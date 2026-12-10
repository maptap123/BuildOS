import { test } from 'vitest'
import assert from 'node:assert/strict'
import { FIXER_TOOLS, getTool, toolNames, toolSchemas, unknownToolBody, type ToolContext } from './index'
import { accessFrom } from '@/lib/access/access'

test('tool names are unique', () => {
  const names = FIXER_TOOLS.map(t => t.name)
  assert.equal(new Set(names).size, names.length)
})

test('every tool has an object schema whose required keys all exist', () => {
  for (const tool of FIXER_TOOLS) {
    assert.equal(tool.input_schema.type, 'object', tool.name)
    assert.ok(tool.input_schema.properties && typeof tool.input_schema.properties === 'object', tool.name)
    for (const key of tool.input_schema.required ?? []) {
      assert.ok(key in tool.input_schema.properties, `${tool.name}: required "${key}" is not a property`)
    }
    assert.ok(tool.description.trim().length > 0, `${tool.name} has no description`)
    assert.ok(tool.scopes.length > 0, `${tool.name} has no scope`)
  }
})

test('the background worker gets exactly the old BACKGROUND_TOOLS set', () => {
  const expected = ['find_comparable_estimates', 'find_line_pricing', 'add_estimate_lines', 'read_estimate_lines', 'change_estimate_line']
  assert.deepEqual(toolNames('background'), expected)
  assert.deepEqual(toolSchemas('background').map(t => t.name), expected)
})

test('a Draft with Fixer request gets only its draft tools: no Estimate tools', () => {
  assert.deepEqual(toolNames('proposal_draft'), ['list_job_folder', 'add_job_file_to_draft', 'draft_proposal'])
  assert.ok(!getTool('add_job_file_to_draft')!.scopes.includes('agent'))
  assert.ok(!getTool('draft_proposal')!.scopes.includes('agent'))
})

test('navigate_to is registered for the agent', () => {
  assert.ok(getTool('navigate_to')?.scopes.includes('agent'))
})

test('navigate_to offers every in-app page in the guide, and no outside links', () => {
  const description = getTool('navigate_to')!.description
  for (const route of ['/meetings', '/chat', '/templates', '/owners', '/vendors', '/contacts', '/quickbooks-approvals', '/leads/{id}', '/jobs/{id}/budget']) {
    assert.ok(description.includes(route), `navigate_to is missing ${route}`)
  }
  for (const outside of ['/c/{token}', '/login', '[id]']) {
    assert.ok(!description.includes(outside), `navigate_to offers ${outside}`)
  }
})

test('get_buildos_guide hands Fixer the live guide: features and what\'s new', async () => {
  const tool = getTool('get_buildos_guide')
  assert.ok(tool?.scopes.includes('agent'))
  const result = await tool!.run({} as ToolContext, {})
  assert.ok('ok' in result)
  const guide = result.data as { features: { id: string; pages: string[]; fixer: string }[]; whats_new: { date: string }[] }
  const meetings = guide.features.find(f => f.id === 'meetings')
  assert.ok(meetings?.pages.includes('/meetings'))
  assert.ok(guide.whats_new.length > 0)
})

const READ_TOOLS = [
  'list_leads', 'get_lead', 'get_customer_page', 'list_proposals', 'list_contracts',
  'list_selections', 'list_templates', 'get_template', 'list_vendors', 'list_contacts', 'list_documents',
]

test('the new read tools are offered to Fixer', () => {
  for (const name of [...READ_TOOLS, 'list_shifts']) assert.ok(getTool(name)?.scopes.includes('agent'), name)
})

test('the read tools answer "permission denied" to someone without access, without reading anything', async () => {
  const untouchable = new Proxy({}, { get() { throw new Error('the database was read') } })
  const ctx = { db: untouchable, user: { id: 'u1' }, access: accessFrom('u1', []) } as unknown as ToolContext
  for (const name of READ_TOOLS) {
    const result = await getTool(name)!.run(ctx, { lead_id: 'l1', job_id: 'j1', template_id: 't1', kind: 'job' })
    assert.ok('error' in result && result.status === 403, `${name} let them in`)
  }
})

test('the Unknown tool list is the agent-scope registry', () => {
  const body = unknownToolBody('nope')
  assert.equal(body.error, 'Unknown tool: nope')
  assert.deepEqual(body.available_tools, FIXER_TOOLS.filter(t => t.scopes.includes('agent')).map(t => t.name))
  // Everything the hand-maintained list used to offer is still offered.
  for (const name of [
    'list_jobs', 'get_job', 'update_job_status',
    'list_tasks', 'create_task', 'update_task',
    'list_schedule', 'update_schedule_item',
    'list_schedule_invites', 'respond_to_schedule_invite', 'log_schedule_invite_message', 'flag_schedule_invite',
    'check_sms_sender', 'approve_sms_sender', 'list_pending_sms_senders',
    'list_budget', 'get_budget_summary', 'list_change_orders', 'create_change_order', 'list_actuals',
    'list_daily_logs', 'create_daily_log',
    'find_comparable_estimates', 'find_line_pricing', 'add_estimate_lines',
    'list_team_chats', 'read_team_chat', 'post_team_chat',
    'search_across_jobs',
    'propose_quickbooks_change', 'list_quickbooks_change_requests',
  ]) assert.ok(body.available_tools.includes(name), name)
  assert.ok(!body.available_tools.includes('read_estimate_lines'))
  assert.ok(!body.available_tools.includes('change_estimate_line'))
  assert.equal(getTool('nope'), undefined)
  assert.equal(getTool(undefined), undefined)
})
