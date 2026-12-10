/**
 * Draft with Fixer (issue #21)
 * ============================
 * In the Customer Page builder the office drops in photos, renders and plans, picks an Estimate
 * and writes a few sentences. BuildOS makes a hidden, empty Proposal, uploads the files to it and
 * queues a 'proposal_draft' request; the background worker hands Fixer only this tool. Fixer
 * writes the words and arranges the pieces; the office edits the draft and shows it.
 *
 * Enforced here, not in the prompt:
 * - only the request's own draft Proposal, and only while the Client can't see it;
 * - the Estimate piece is always the one the office picked, by id (fixerDraft.draftPieces);
 *   nothing here writes an Estimate or its lines, and the database refuses line writes from a
 *   draft request (20261210180000_fixer_proposal_drafts.sql);
 * - only the files the office gave the draft;
 * - saved through applyAction's save_proposal, the Proposal editor's own save.
 */
import { ActionError, applyAction, ensureCustomerPage, loadCustomerPage } from '@/lib/customerPages/server'
import { draftPieces } from '@/lib/customerPages/fixerDraft'
import { folderRoot, listFolder } from '@/lib/customerPages/media'
import { FolderImportError, importFolderFile } from '@/lib/proposalPages/importFolderFile'
import { fail, ok, permError, type FixerTool, type ToolContext } from './types'

const DRAFT_REQUEST = {
  type: 'string',
  description: 'The draft_request value from the Draft with Fixer prompt. Needed on every draft tool call.',
} as const

/** The Lead (and its Job, if any) whose folder a call means: the draft's own, or the one named. */
async function folderOwner(ctx: ToolContext, params: Record<string, unknown>): Promise<{ lead_id: string | null; job_id: string | null } | null> {
  const { db, background } = ctx
  if (background?.kind === 'proposal_draft' && background.proposal_page_id) {
    const { data } = await db.from('proposal_pages').select('lead_id').eq('id', background.proposal_page_id).maybeSingle()
    if (!data?.lead_id) return null
    const page = await ensureCustomerPage(db, data.lead_id, ctx.user.id)
    return { lead_id: page.lead_id, job_id: page.job_id }
  }
  const leadId = typeof params.lead_id === 'string' && params.lead_id ? params.lead_id : null
  const jobId = typeof params.job_id === 'string' && params.job_id ? params.job_id : null
  if (!leadId && !jobId) return null
  if (jobId) {
    const { data } = await db.from('jobs').select('id, lead_id').eq('id', jobId).maybeSingle()
    return data ? { job_id: data.id, lead_id: leadId ?? data.lead_id ?? null } : null
  }
  const { data: job } = await db.from('jobs').select('id').eq('lead_id', leadId!).is('deleted_at', null).limit(1).maybeSingle()
  return { lead_id: leadId, job_id: job?.id ?? null }
}

export const PROPOSAL_DRAFT_TOOLS: FixerTool[] = [
  {
    name: 'list_job_folder',
    description: 'List the files and subfolders in a Lead\'s or Job\'s SharePoint folder (the job folder): plans, renders, photos, contracts. '
      + 'On a Draft with Fixer request pass draft_request (the draft\'s own Lead/Job); otherwise pass lead_id or job_id. '
      + 'Pass folder_id (a subfolder id from an earlier listing) to open a subfolder. Read-only.',
    input_schema: {
      type: 'object',
      properties: {
        draft_request: DRAFT_REQUEST,
        lead_id: { type: 'string' },
        job_id: { type: 'string' },
        folder_id: { type: 'string', description: 'A subfolder id from an earlier listing; leave out for the top of the folder' },
      },
    },
    scopes: ['agent', 'proposal_draft'],
    async run(ctx, params) {
      if (!ctx.access.can('leads', 'view') && !ctx.access.can('jobs', 'view')) return permError()
      const owner = await folderOwner(ctx, params)
      if (!owner) return fail('Pass lead_id or job_id (or draft_request on a draft).', 400)
      try {
        const folder = await listFolder(ctx.db, owner, typeof params.folder_id === 'string' && params.folder_id ? params.folder_id : null)
        if (!folder.linked) return ok({ linked: false, message: 'No job folder is linked to this Lead or Job yet.' })
        return ok({ linked: true, folder_id: folder.folderId, files: folder.files })
      } catch (e) {
        return fail(e instanceof Error ? e.message : 'Could not open the folder', 502)
      }
    },
  },
  {
    name: 'add_job_file_to_draft',
    description: 'Copy one file from the job folder (an id from list_job_folder) into this Draft with Fixer Proposal, so a piece can use it: '
      + 'photos and renders for a gallery, PDFs of plans for floor_plans, a video for video. Returns the new file\'s asset_id (and a url to look at it). '
      + 'Nothing reaches the Client until the office shows the draft. Pass draft_request.',
    input_schema: {
      type: 'object',
      properties: {
        draft_request: DRAFT_REQUEST,
        item_id: { type: 'string', description: 'The file id from list_job_folder' },
      },
      required: ['item_id'],
    },
    scopes: ['proposal_draft'],
    async run(ctx, params) {
      const { db, background } = ctx
      if (background?.kind !== 'proposal_draft' || !background.proposal_page_id) {
        return fail('add_job_file_to_draft works only inside a Draft with Fixer request (pass draft_request).', 403)
      }
      if (!ctx.access.can('leads', 'edit')) return permError()
      const itemId = typeof params.item_id === 'string' ? params.item_id.trim() : ''
      if (!itemId) return fail('item_id required (from list_job_folder)', 400)
      const owner = await folderOwner(ctx, params)
      if (!owner) return fail('The draft Proposal is gone. The office may have removed it.', 404)
      const page = await ensureCustomerPage(db, owner.lead_id!, ctx.user.id)
      const item = (await loadCustomerPage(db, page)).items.find(i => i.proposal_page_id === background.proposal_page_id)
      if (item?.shown) return fail('The office has already shown this Proposal to the Client, so Fixer can no longer change it.', 409)
      const root = await folderRoot(db, owner)
      if (!root) return fail('No job folder is linked to this Lead or Job yet.', 404)
      try {
        const asset = await importFolderFile(db, { root, proposalId: background.proposal_page_id, leadId: owner.lead_id, itemId, documents: 'public' })
        return ok({ asset_id: asset.id, file_name: asset.file_name, mime_type: asset.mime_type, url: asset.url, already_added: !!asset.skipped })
      } catch (e) {
        if (e instanceof FolderImportError) return fail(e.message, e.status)
        return fail(e instanceof Error ? e.message : 'Could not copy that file', 502)
      }
    },
  },
  {
    name: 'draft_proposal',
    description: 'Save the draft Proposal for this Draft with Fixer request. Call it once with every piece, in the order the Client reads them; calling again replaces the draft. '
      + 'Pieces: {type:"intro", title, text} (title and a few warm, plain sentences about the project), {type:"gallery", title, asset_ids} (photos and renders), '
      + '{type:"video", title, asset_id}, {type:"floor_plans", title, asset_ids} (plans and PDFs), {type:"estimate"} (the Estimate the office picked; never name another), '
      + '{type:"included", included:[...], not_included:[...]} (short lines, drawn only from the Estimate and the office\'s words), {type:"notes", title, text}. '
      + 'Use only the draft\'s own file ids (the ones in the prompt, plus any you added with add_job_file_to_draft), each where it fits. Never invent prices, line items, quantities or promises. The draft stays hidden from the Client until someone in the office shows it.',
    input_schema: {
      type: 'object',
      properties: {
        draft_request: DRAFT_REQUEST,
        name: { type: 'string', description: 'What the Client sees as the Proposal\'s name, e.g. "Option 1 · Primary bath"' },
        pieces: { type: 'array', items: { type: 'object' }, description: 'The pieces, in order' },
      },
      required: ['pieces'],
    },
    scopes: ['proposal_draft'],
    async run({ db, user, access, background }, params) {
      if (!background || background.kind !== 'proposal_draft' || !background.proposal_page_id) {
        return fail('draft_proposal works only inside a Draft with Fixer request.', 403)
      }
      // Putting an Estimate on a Client's page needs both, as in the builder.
      if (!access.can('leads', 'edit') || !access.can('budget', 'edit')) return permError()
      const proposalId = background.proposal_page_id

      const { data: proposal, error } = await db.from('proposal_pages').select('id, lead_id').eq('id', proposalId).maybeSingle()
      if (error) throw error
      if (!proposal?.lead_id) return fail('The draft Proposal is gone. The office may have removed it.', 404)
      const page = await ensureCustomerPage(db, proposal.lead_id, user.id)
      const loaded = await loadCustomerPage(db, page)
      const item = loaded.items.find(i => i.proposal_page_id === proposalId)
      if (!item) return fail('The draft Proposal is no longer on the Customer Page.', 404)
      if (item.shown) return fail('The office has already shown this Proposal to the Client, so Fixer can no longer change it.', 409)

      const pieces = draftPieces(params.pieces, {
        estimateId: background.estimate_id,
        assetIds: loaded.proposalAssets.filter(a => a.page_id === proposalId).map(a => a.id),
      })
      if ('error' in pieces) return fail(pieces.error, 400)
      const name = typeof params.name === 'string' ? params.name.trim().slice(0, 120) : ''

      try {
        await applyAction(db, loaded, user.id, { action: 'save_proposal', proposal_page_id: proposalId, pieces, ...(name ? { name } : {}) })
      } catch (e) {
        if (e instanceof ActionError) return fail(e.message, e.status)
        throw e
      }
      return ok({ saved: true, proposal_page_id: proposalId, pieces: pieces.length, hidden: true, estimate_changed: false })
    },
  },
]
