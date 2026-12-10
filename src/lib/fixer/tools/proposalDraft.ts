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
import { fail, ok, permError, type FixerTool } from './types'

export const PROPOSAL_DRAFT_TOOLS: FixerTool[] = [
  {
    name: 'draft_proposal',
    description: 'Save the draft Proposal for this Draft with Fixer request. Call it once with every piece, in the order the Client reads them; calling again replaces the draft. '
      + 'Pieces: {type:"intro", title, text} (title and a few warm, plain sentences about the project), {type:"gallery", title, asset_ids} (photos and renders), '
      + '{type:"video", title, asset_id}, {type:"floor_plans", title, asset_ids} (plans and PDFs), {type:"estimate"} (the Estimate the office picked; never name another), '
      + '{type:"included", included:[...], not_included:[...]} (short lines, drawn only from the Estimate and the office\'s words), {type:"notes", title, text}. '
      + 'Use only the file ids you were given, each where it fits. Never invent prices, line items, quantities or promises. The draft stays hidden from the Client until someone in the office shows it.',
    input_schema: {
      type: 'object',
      properties: {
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
