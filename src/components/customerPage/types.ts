import type { Addable } from '@/lib/customerPages/builderRail'
import type { Piece } from '@/lib/customerPages/proposalPieces'
import type { PageTab, ProposalAssetRef } from '@/lib/customerPages/view'

// What the office sees of a Customer Page (GET /api/{leads|jobs}/[id]/customer-page, officeState()).

export interface UpdatePhoto { id?: string; source: 'upload' | 'log_photo'; storage_path: string | null; log_photo_id: string | null; url: string }
export interface Item {
  id: string
  kind: 'proposal' | 'contract' | 'update' | 'change_order' | 'estimate' | 'photo' | 'file'
  shown: boolean
  ref_id: string
  label: string
  detail: string | null
  chosen: boolean
  preview: string | null
  update?: { id: string; body: string; photos: UpdatePhoto[] } | null
  /** A Proposal built from pieces (issue #19): what the builder edits. Null for old-style ones. */
  proposal?: { id: string; name: string; pieces: Piece[]; files: ProposalAssetRef[] } | null
  /** A photo or file on the page (issue #18): the office's own link to it. */
  media?: { id: string; kind: 'photo' | 'file'; name: string; mime: string | null; url: string } | null
}
export interface State {
  id: string
  job_id: string | null
  link: string
  path: string
  link_enabled: boolean
  /** Tabs the office turned off: the Client doesn't see them or anything on them. */
  hidden_tabs: PageTab[]
  /** The photo picked for the Client's Home screen (a media id); null = automatic. */
  home_media_id: string | null
  view_count: number
  last_viewed_at: string | null
  customer: { email: string; name: string }
  email_enabled: boolean
  items: Item[]
  addable: Addable
  has_job: boolean
  /** Proposals belong to a Lead: false on a Job made without one. */
  can_build_proposals?: boolean
  /** Every Estimate a Proposal can show. */
  estimates?: { id: string; label: string; status: string }[]
  emails: { id: string; to_address: string; subject: string; status: string; error: string | null; sent_at: string }[]
}
export interface EmailDraft { to: string; subject: string; body: string }
