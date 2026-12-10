// What the office sees of a Customer Page (GET /api/{leads|jobs}/[id]/customer-page, officeState()).

export interface UpdatePhoto { id?: string; source: 'upload' | 'log_photo'; storage_path: string | null; log_photo_id: string | null; url: string }
export interface Item {
  id: string
  kind: 'proposal' | 'contract' | 'update' | 'change_order' | 'estimate'
  shown: boolean
  ref_id: string
  label: string
  detail: string | null
  chosen: boolean
  preview: string | null
  update?: { id: string; body: string; photos: UpdatePhoto[] } | null
}
export interface State {
  id: string
  job_id: string | null
  link: string
  path: string
  link_enabled: boolean
  view_count: number
  last_viewed_at: string | null
  customer: { email: string; name: string }
  email_enabled: boolean
  items: Item[]
  addable: {
    proposals: { id: string; name: string; ready: boolean }[]
    contracts: { id: string; label: string; status: string }[]
    change_orders: { id: string; label: string; status: string }[]
    estimates?: { id: string; label: string; status: string }[]
  }
  has_job: boolean
  emails: { id: string; to_address: string; subject: string; status: string; error: string | null; sent_at: string }[]
}
export interface EmailDraft { to: string; subject: string; body: string }
