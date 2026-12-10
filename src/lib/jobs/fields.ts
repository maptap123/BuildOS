/**
 * What may be written to a Job, and by whom: the one rule for creating and editing jobs.
 *
 * - Only the job's own fields pass; anything else (trash state, owner, QuickBooks links,
 *   ids) is dropped. QuickBooks links are saved only by the project-setup route.
 * - Money (contract amount, estimated cost) passes only for people who may edit the
 *   budget. Crew never set money; their money fields are dropped, not refused.
 * - A status must be one of the six; a name can't be blank.
 */
import type { Access } from '@/lib/access/access'
import type { TablesUpdate } from '@/types/database'
import { isJobStatus } from './status'

export type JobFields = TablesUpdate<'jobs'>
export type JobFieldsResult = { ok: true; fields: JobFields } | { ok: false; error: string }

const TEXT = [
  'name', 'description', 'site_address', 'city', 'state', 'postal_code',
  'client_name', 'client_email', 'client_phone',
] as const
const AS_GIVEN = [
  'status',
  'start_date', 'target_completion_date', 'actual_completion_date',
  'warranty_start_date', 'warranty_end_date',
  'project_manager_id', 'superintendent_id', 'closeout_checklist',
] as const
const MONEY = ['contract_amount', 'estimated_cost'] as const

export function jobFieldsFrom(access: Pick<Access, 'can'>, body: unknown, mode: 'create' | 'edit'): JobFieldsResult {
  const input: Record<string, unknown> = body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : {}
  const fields: Record<string, unknown> = {}

  for (const key of TEXT) {
    if (key in input) fields[key] = typeof input[key] === 'string' ? (input[key] as string).trim() : input[key]
  }
  for (const key of AS_GIVEN) {
    if (key in input) fields[key] = input[key]
  }
  if (access.can('budget', 'edit')) {
    for (const key of MONEY) if (key in input) fields[key] = input[key]
  }
  if ('tags' in input) {
    fields.tags = Array.isArray(input.tags) ? input.tags.map(t => String(t).trim()).filter(Boolean) : []
  }
  if (mode === 'create' && typeof input.job_number === 'string' && input.job_number.trim()) {
    fields.job_number = input.job_number.trim()
  }

  if ('status' in fields && !isJobStatus(fields.status)) return { ok: false, error: 'Invalid status' }
  if ((mode === 'create' || 'name' in fields) && !(typeof fields.name === 'string' && fields.name)) {
    return { ok: false, error: 'Job name is required' }
  }
  if (Object.keys(fields).length === 0) return { ok: false, error: 'No valid fields provided' }
  return { ok: true, fields: fields as JobFields }
}
