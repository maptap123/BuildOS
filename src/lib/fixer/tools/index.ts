/**
 * Fixer's tools: the one registry
 * ===============================
 * Every tool Fixer can call is defined once here: its name, the schema the model sees,
 * which callers may use it, and what it does. /api/agent dispatches through getTool, and
 * the estimate worker is handed toolSchemas('background') (or toolSchemas('proposal_draft') on a
 * Draft with Fixer request). Adding a tool means adding it
 * to one of the area files below — nothing else.
 */
import type { FixerTool, ToolScope } from './types'
import { JOB_TOOLS } from './jobs'
import { TASK_TOOLS } from './tasks'
import { SCHEDULE_TOOLS } from './schedule'
import { SCHEDULE_INVITE_TOOLS } from './scheduleInvites'
import { SMS_TOOLS } from './sms'
import { BUDGET_TOOLS } from './budget'
import { DAILY_LOG_TOOLS } from './dailyLogs'
import { ESTIMATING_TOOLS } from './estimating'
import { TEAM_CHAT_TOOLS } from './teamChat'
import { SEARCH_TOOLS } from './search'
import { QUICKBOOKS_TOOLS } from './quickbooks'
import { NAVIGATION_TOOLS } from './navigation'
import { GUIDE_TOOLS } from './guide'
import { LEAD_TOOLS } from './leads'
import { CUSTOMER_PAGE_TOOLS } from './customerPage'
import { RECORD_TOOLS } from './records'
import { PROPOSAL_DRAFT_TOOLS } from './proposalDraft'

export type { FixerTool, ToolContext, ToolResult, ToolScope, BackgroundRequest } from './types'

export const FIXER_TOOLS: readonly FixerTool[] = [
  ...JOB_TOOLS,
  ...TASK_TOOLS,
  ...SCHEDULE_TOOLS,
  ...SCHEDULE_INVITE_TOOLS,
  ...SMS_TOOLS,
  ...BUDGET_TOOLS,
  ...DAILY_LOG_TOOLS,
  ...ESTIMATING_TOOLS,
  ...TEAM_CHAT_TOOLS,
  ...SEARCH_TOOLS,
  ...QUICKBOOKS_TOOLS,
  ...NAVIGATION_TOOLS,
  ...LEAD_TOOLS,
  ...CUSTOMER_PAGE_TOOLS,
  ...RECORD_TOOLS,
  ...PROPOSAL_DRAFT_TOOLS,
  ...GUIDE_TOOLS,
]

const BY_NAME = new Map<string, FixerTool>()
for (const tool of FIXER_TOOLS) {
  if (BY_NAME.has(tool.name)) throw new Error(`Duplicate Fixer tool name: ${tool.name}`)
  BY_NAME.set(tool.name, tool)
}

export function getTool(name: unknown): FixerTool | undefined {
  return typeof name === 'string' ? BY_NAME.get(name) : undefined
}

/** Names of the tools a caller with this scope may use, in registry order. */
export function toolNames(scope: ToolScope): string[] {
  return FIXER_TOOLS.filter(t => t.scopes.includes(scope)).map(t => t.name)
}

/** Anthropic-format schemas (name, description, input_schema) for one scope. */
export function toolSchemas(scope: ToolScope) {
  return FIXER_TOOLS
    .filter(t => t.scopes.includes(scope))
    .map(t => ({ name: t.name, description: t.description, input_schema: t.input_schema }))
}

/** The 400 body /api/agent sends for a tool name it does not know. */
export function unknownToolBody(name: unknown) {
  return { error: `Unknown tool: ${name}`, available_tools: toolNames('agent') }
}
