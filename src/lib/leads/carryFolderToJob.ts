import type { createAdminClient } from '@/lib/supabase/admin'
import { resolveFolderByUrl } from '@/lib/integrations/microsoft/sharepointReadOnlyClient'
import { linkFolderToJob } from '@/lib/integrations/microsoft/folderPicker'

type Admin = ReturnType<typeof createAdminClient>

/**
 * When a lead becomes a job, the lead's folder becomes the job's folder.
 * Best effort: conversion must never fail because of SharePoint. Skips if the job
 * already has a folder, or the folder is already linked to a different job
 * (one job per folder). Returns a short note about what happened.
 */
export async function carryLeadFolderToJob(admin: Admin, leadId: string, jobId: string): Promise<string | null> {
  try {
    const [{ data: lead }, { data: job }] = await Promise.all([
      admin.from('leads').select('sharepoint_folder_url').eq('id', leadId).single(),
      admin.from('jobs').select('sharepoint_folder_url').eq('id', jobId).single(),
    ])
    if (!lead?.sharepoint_folder_url || !job || job.sharepoint_folder_url) return null

    const item = await resolveFolderByUrl(lead.sharepoint_folder_url)
    const { data: taken } = await admin.from('job_external_links').select('job_id')
      .eq('provider', 'sharepoint').eq('status', 'linked').eq('external_id', item.id).neq('job_id', jobId).limit(1)
    if (taken?.length) return 'Lead folder is already linked to another job; link a folder on the job manually.'

    await linkFolderToJob(admin, jobId, item, 'admin')
    return 'Lead folder linked to the new job.'
  } catch (e) {
    return `Could not carry the lead folder to the job: ${e instanceof Error ? e.message : 'unknown error'}`
  }
}
