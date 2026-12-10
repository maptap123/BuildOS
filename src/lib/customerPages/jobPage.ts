import type { SupabaseClient } from '@supabase/supabase-js'
import { ensureCustomerPage, type CustomerPageRow } from './server'

// Every Job has a Customer Page (GLOSSARY.md). A Job made from a Lead keeps the Lead's page
// and link; a Job created without a Lead gets its own, with no lead_id.

type Admin = SupabaseClient

/** The Lead a Job came from, if any: the Job's own lead_id, or a Lead converted into it. */
export async function leadForJob(admin: Admin, jobId: string): Promise<string | null> {
  const { data: job } = await admin.from('jobs').select('id, lead_id').eq('id', jobId).maybeSingle()
  if (job?.lead_id) return job.lead_id as string
  const { data: lead } = await admin.from('leads').select('id').eq('converted_job_id', jobId).limit(1).maybeSingle()
  return (lead?.id as string | undefined) ?? null
}

/** The Job's Customer Page, made the first time the office opens it. */
export async function ensureJobCustomerPage(admin: Admin, jobId: string, userId: string | null): Promise<CustomerPageRow> {
  const leadId = await leadForJob(admin, jobId)
  if (leadId) return ensureCustomerPage(admin, leadId, userId)

  const { data: existing } = await admin.from('customer_pages').select('*')
    .eq('job_id', jobId).is('lead_id', null).limit(1).maybeSingle()
  if (existing) return existing as CustomerPageRow
  const { data, error } = await admin.from('customer_pages')
    .insert({ job_id: jobId, lead_id: null, created_by: userId }).select('*').single()
  if (error) {
    // Two people opening it at once: the unique index lets only one page in, so use that one.
    const { data: raced } = await admin.from('customer_pages').select('*')
      .eq('job_id', jobId).is('lead_id', null).limit(1).maybeSingle()
    if (raced) return raced as CustomerPageRow
    throw new Error(error.message)
  }
  return data as CustomerPageRow
}
