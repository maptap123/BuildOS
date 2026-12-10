import type { createAdminClient } from '@/lib/supabase/admin'
import type { Access } from '@/lib/access/access'
import type { Tables } from '@/types/database'

/** Service-role client: bypasses row security, so every tool checks ctx.access itself. */
export type Admin = ReturnType<typeof createAdminClient>

/** The worker's leased request, matched on id + lease at auth. kind/proposal_page_id: issue #21. */
export type BackgroundRequest = Pick<Tables<'fixer_requests'>, 'id' | 'user_id' | 'estimate_id' | 'lease_token'>
  & Partial<Pick<Tables<'fixer_requests'>, 'kind' | 'proposal_page_id'>>

export interface ToolContext {
  db: Admin
  user: { id: string }
  access: Access
  /** Set only when the call comes from the background worker (an Estimate Builder or Draft with Fixer request). */
  background?: BackgroundRequest
}

export type ToolResult =
  | { ok: true; data: unknown }
  | { error: string; status: number; extra?: Record<string, unknown> }

export type ToolScope = 'agent' | 'background' | 'proposal_draft'

export interface FixerTool {
  name: string
  description: string
  input_schema: { type: 'object'; properties: Record<string, unknown>; required?: string[]; additionalProperties?: boolean }
  /** Which callers may use it: 'agent' = /api/agent (gateway, SMS, service), 'background' = the estimate worker,
   *  'proposal_draft' = the worker on a Draft with Fixer request (issue #21) */
  scopes: readonly ToolScope[]
  run(ctx: ToolContext, params: Record<string, unknown>): Promise<ToolResult>
}

export function ok(data: unknown): ToolResult {
  return { ok: true, data }
}

export function fail(error: string, status: number, extra?: Record<string, unknown>): ToolResult {
  return extra ? { error, status, extra } : { error, status }
}

export function permError(): ToolResult {
  return fail('Permission denied for this operation', 403)
}

export function notFoundError(resource: string): ToolResult {
  return fail(`${resource} not found`, 404)
}

export function trimOrNull(value: unknown) {
  if (typeof value !== 'string') return value ?? null
  const trimmed = value.trim()
  return trimmed || null
}
