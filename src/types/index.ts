// Purpose: Shared TypeScript interfaces that mirror the core Supabase tables for BuildOS.

export type PermissionModule =
  | "jobs"
  | "leads"
  | "contacts"
  | "vendors"
  | "budget"
  | "finance"
  | "profitability"
  | "estimates"
  | "schedule"
  | "tasks"
  | "logs"
  | "photos"
  | "documents"
  | "time_clock"
  | "admin"
  | "ai"
  | "owners"
  | "selections"
  | "meetings";

export type JobStatus =
  | "lead"
  | "presale"
  | "active"
  | "warranty"
  | "closed"
  | "archived";

export type QBSyncStatus = "not_synced" | "pending" | "synced" | "error";

export type BudgetLineStatus = "draft" | "approved" | "change_order" | "closed";

export type ActualStatus = "pending" | "approved" | "rejected" | "paid";

export type PaymentMethod = "check" | "credit_card" | "ach" | "cash" | "other";

export type ChangeOrderStatus = "draft" | "submitted" | "approved" | "rejected" | "voided";

export type ChangeOrderType = "additive" | "deductive" | "neutral";

export type ScheduleItemStatus =
  | "not_started"
  | "in_progress"
  | "blocked"
  | "completed"
  | "delayed";

export type ScheduleItemType = "phase" | "milestone";

export type OutlookSyncStatus = "not_synced" | "pending" | "synced" | "error";

export type TaskStatus = "todo" | "in_progress" | "blocked" | "done" | "archived";

export type TaskPriority = "low" | "medium" | "high" | "urgent";

export type DocumentModule =
  | "job"
  | "budget"
  | "schedule"
  | "task"
  | "daily_log"
  | "admin";

export type IntegrationService = "quickbooks" | "outlook" | "google_calendar"

export type TimeEntryApprovalStatus = "pending" | "approved" | "rejected"

export type PredecessorType = "FS" | "SS" | "FF" | "SF"

export interface SchedulePredecessor {
  id: string
  job_id: string
  item_id: string
  predecessor_id: string
  type: PredecessorType
  lag_days: number
  created_by: string
  created_at: string
  updated_at: string
  // joined from schedule_items
  predecessor?: { id: string; title: string } | null
};

export interface User {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  company_name: string | null;
  avatar_url: string | null;
  is_active: boolean;
  last_sign_in_at: string | null;
  hourly_rate: number | null;
  overtime_rate: number | null;
  qb_employee_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface TimeEntry {
  id: string;
  job_id: string;
  user_id: string;
  clock_in: string;
  clock_out: string | null;
  regular_hours: number;
  overtime_hours: number;
  break_minutes: number;
  cost_code: string | null;
  hourly_rate: number | null;
  overtime_rate: number | null;
  labor_cost: number | null;
  notes: string | null;
  tags: string[];
  approval_status: TimeEntryApprovalStatus;
  approved_by: string | null;
  approved_at: string | null;
  qb_time_activity_id: string | null;
  qb_synced: boolean;
  // GPS / location (added in migration 027)
  clock_in_latitude: number | null;
  clock_in_longitude: number | null;
  clock_in_accuracy_meters: number | null;
  clock_out_latitude: number | null;
  clock_out_longitude: number | null;
  clock_out_accuracy_meters: number | null;
  location_status: 'captured' | 'denied' | 'unavailable' | 'skipped' | null;
  device_info: Record<string, unknown> | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  // joined
  user?: Pick<User, 'id' | 'full_name' | 'avatar_url' | 'hourly_rate'> | null;
  job?: Pick<Job, 'id' | 'name'> | null;
}

export interface UserPermission {
  id: string;
  user_id: string;
  module: PermissionModule;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_export: boolean;
  can_manage: boolean;
  created_at: string;
  updated_at: string;
}

export interface Job {
  id: string;
  job_number: string;
  name: string;
  description: string | null;
  client_name: string;
  client_email: string | null;
  client_phone: string | null;
  site_address: string;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  status: JobStatus;
  lead_id: string | null;
  start_date: string | null;
  target_completion_date: string | null;
  actual_completion_date: string | null;
  contract_amount: number | null;
  estimated_cost: number | null;
  project_manager_id: string | null;
  superintendent_id: string | null;
  tags: string[];
  // Closeout & warranty
  warranty_start_date: string | null;
  warranty_end_date: string | null;
  closeout_checklist: Record<string, boolean>;
  // QuickBooks integration
  qb_customer_id: string | null;
  qb_project_id: string | null;
  qb_sync_status: QBSyncStatus;
  qb_last_synced_at: string | null;
  qb_sync_error: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface BudgetLine {
  id: string;
  job_id: string;
  cost_code: string;
  category: string;
  description: string;
  status: BudgetLineStatus;
  phase: string | null;
  original_budget: number;
  revised_budget: number;
  committed_cost: number;
  forecast_cost: number | null;
  notes: string | null;
  qb_item_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface Actual {
  id: string;
  job_id: string;
  budget_line_id: string | null;
  vendor_name: string | null;
  invoice_number: string | null;
  description: string;
  amount: number;
  status: ActualStatus;
  incurred_date: string;
  approved_by: string | null;
  approved_at: string | null;
  document_id: string | null;
  // QuickBooks sync
  qb_bill_id: string | null;
  qb_vendor_id: string | null;
  qb_synced: boolean;
  /** QuickBooks item, e.g. "16 Elec-Light SI:Subcontract" — its leading number is the trade. */
  qb_item_name?: string | null;
  po_number: string | null;
  payment_method: PaymentMethod | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ChangeOrder {
  id: string;
  job_id: string;
  co_number: string;
  title: string;
  description: string | null;
  status: ChangeOrderStatus;
  type: ChangeOrderType;
  amount: number;
  reason: string | null;
  submitted_date: string | null;
  approved_date: string | null;
  approved_by: string | null;
  budget_line_id: string | null;
  qb_estimate_id: string | null;
  client_token: string | null;
  client_approved_at: string | null;
  client_rejected_at: string | null;
  client_name: string | null;
  /** Set once the Homeowner signs it online; a signed Change Order can't be changed. */
  signed_at?: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ScheduleItem {
  id: string;
  job_id: string;
  title: string;
  description: string | null;
  status: ScheduleItemStatus;
  type: ScheduleItemType;
  start_date: string;
  end_date: string;
  all_day: boolean;
  assigned_user_id: string | null;
  predecessor_id: string | null;
  sort_order: number;
  percent_complete: number;
  trade: string | null;
  color: string | null;
  cost_code: string | null;
  // Outlook sync
  outlook_event_id: string | null;
  outlook_calendar_id: string | null;
  outlook_sync_status: OutlookSyncStatus;
  outlook_last_synced_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

// ─── Schedule crew assignments (Fixer SMS confirmation loop) ──────────────────

export type ScheduleAssignmentStatus = 'pending' | 'sent' | 'confirmed' | 'declined' | 'cancelled';
export type ScheduleAssigneeType = 'vendor' | 'user' | 'contact';

export interface ScheduleAssignmentMessage {
  id: string;
  assignment_id: string;
  direction: 'inbound' | 'outbound';
  body: string;
  intent: string | null;
  ai_generated: boolean;
  created_at: string;
}

export interface ScheduleAssignment {
  id: string;
  schedule_item_id: string;
  job_id: string;
  assignee_type: ScheduleAssigneeType;
  vendor_id: string | null;
  user_id: string | null;
  contact_id: string | null;
  contact_name: string;
  phone: string | null;
  status: ScheduleAssignmentStatus;
  token: string;
  invited_at: string | null;
  responded_at: string | null;
  response_note: string | null;
  reminder_count: number;
  last_outbound_at: string | null;
  last_inbound_at: string | null;
  needs_attention: boolean;
  created_at: string;
  updated_at: string;
  messages?: ScheduleAssignmentMessage[];
}

/** Per-phase roll-up of crew confirmations, for the schedule views. */
export interface ScheduleCrewSummary {
  total: number;
  confirmed: number;
  declined: number;
  awaiting: number;
  needs_attention: boolean;
  names: string[];
}

export interface Task {
  id: string;
  /** Null for a to-do that belongs to no job (most come from Meetings). */
  job_id: string | null;
  meeting_id?: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigned_to: string | null;
  due_date: string | null;
  estimated_hours: number | null;
  actual_hours: number | null;
  schedule_item_id: string | null;
  tags: string[];
  completed_at: string | null;
  completed_by: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface TaskComment {
  id: string;
  task_id: string;
  job_id: string;
  body: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  // joined
  author?: { full_name: string | null; email: string } | null;
}

export interface DailyLog {
  id: string;
  job_id: string;
  bt_log_id?: string | null;
  log_date: string;
  logged_at: string | null;
  author_name: string | null;
  weather_summary: string | null;
  temperature_high: number | null;
  temperature_low: number | null;
  manpower_count: number | null;
  work_performed: string | null;
  cost_code: string | null;
  delays: string | null;
  safety_notes: string | null;
  inspection_notes: string | null;
  ai_summary: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface LogPhoto {
  id: string;
  log_id: string | null;
  job_id: string;
  bt_photo_id?: string | null;
  bt_log_id?: string | null;
  file_name: string | null;
  storage_path: string | null;
  caption: string | null;
  taken_at: string | null;
  created_at: string;
  url: string | null; // populated by API from Supabase Storage
}

export interface Document {
  id: string;
  job_id: string | null;
  module: DocumentModule;
  related_record_id: string | null;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  storage_bucket: string;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
  bt_file_id?: string | null;
  folder?: string | null;
  jobs?: { name: string } | null;
}

export interface Contact {
  id: string
  job_id: string | null
  full_name: string
  email: string | null
  phone: string | null
  address: string | null
  city: string | null
  state: string | null
  postal_code: string | null
  is_primary: boolean
  notes: string | null
  created_by: string
  created_at: string
  updated_at: string
  jobs?: { name: string } | null
}

export interface IntegrationSetting {
  id: string;
  service: IntegrationService;
  is_connected: boolean;
  realm_id: string | null;
  settings_json: Record<string, unknown>;
  connected_by: string | null;
  connected_at: string | null;
  last_sync_at: string | null;
  sync_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgendaTask {
  id: string;
  job_id: string;
  job_name: string;
  title: string;
  priority: TaskPriority;
  due_date: string;
  status: TaskStatus;
}

export interface AgendaScheduleItem {
  id: string;
  job_id: string;
  job_name: string;
  title: string;
  start_date: string;
  end_date: string;
  status: ScheduleItemStatus;
}

export interface AgendaLogEntry {
  id: string;
  job_id: string;
  job_name: string;
  log_date: string;
  bt_log_id?: string | null;
  author_name: string | null;
  work_performed: string | null;
  weather_summary?: string | null;
  manpower_count?: number | null;
  photos?: Pick<LogPhoto, 'id' | 'file_name' | 'caption' | 'url'>[];
}

export interface AgendaPayload {
  past_due: AgendaTask[];
  due_today: AgendaTask[];
  this_week: AgendaScheduleItem[];
  team_activity: AgendaLogEntry[];
  missing_perms: Array<'tasks' | 'schedule' | 'logs'>;
}

export type POStatus = 'draft' | 'sent' | 'received' | 'closed' | 'cancelled'

export interface PurchaseOrder {
  id: string
  job_id: string
  budget_line_id: string | null
  vendor_name: string
  po_number: string | null
  description: string
  amount: number
  status: POStatus
  issued_date: string | null
  expected_date: string | null
  notes: string | null
  created_by: string
  created_at: string
  updated_at: string
  budget_lines?: { cost_code: string; description: string } | null
}

export type BillingMilestoneStatus = 'pending' | 'invoiced' | 'paid'

export interface BillingMilestone {
  id: string
  job_id: string
  title: string
  description: string | null
  amount: number
  status: BillingMilestoneStatus
  due_date: string | null
  invoiced_date: string | null
  paid_date: string | null
  invoice_number: string | null
  notes: string | null
  sort_order: number
  created_by: string | null
  created_at: string
  updated_at: string
}

/** Client billing mirrored read-only from QuickBooks (job_billing, migration 055). */
export type JobBillingType = 'Invoice' | 'Payment' | 'CreditMemo' | 'SalesReceipt' | 'RefundReceipt'

export interface JobBillingRecord {
  id: string
  job_id: string
  qb_txn_type: JobBillingType
  qb_txn_id: string
  doc_number: string | null
  txn_date: string
  due_date: string | null
  amount: number                 // always positive
  balance: number | null         // Invoice: open. CreditMemo: unused credit. Payment: deposit not yet applied.
  description: string | null
  linked_invoice_ids: string[] | null
}

export type LeadStatus = 'new' | 'contacted' | 'proposal' | 'won' | 'lost'
export type LeadSource = 'referral' | 'website' | 'cold_call' | 'repeat' | 'other'

export interface Lead {
  id: string
  title: string
  client_name: string | null
  client_email: string | null
  client_phone: string | null
  source: LeadSource | null
  status: LeadStatus
  estimated_value: number | null
  /** Computed from the lead's estimate on read, not a column. Wins over estimated_value. */
  proposal_total?: number | null
  notes: string | null
  address: string | null
  assigned_to: string | null
  converted_job_id: string | null
  /** SharePoint/OneDrive folder for this lead; carried to the job on conversion. */
  sharepoint_folder_url?: string | null
  sharepoint_folder_path?: string | null
  sharepoint_drive_item_id?: string | null
  /** Null for leads that came in through the website quote form. */
  created_by: string | null
  created_at: string
  updated_at: string
}

export type LeadActivityKind = 'note' | 'call' | 'text' | 'email' | 'meeting' | 'status'

export interface LeadActivity {
  id: string
  lead_id: string
  kind: LeadActivityKind
  note: string
  created_by: string
  created_at: string
  /** Set on emails synced from Outlook; null on hand-logged entries. */
  email_message_id?: string | null
  email_direction?: 'sent' | 'received' | null
  email_subject?: string | null
  email_from?: string | null
  email_to?: string | null
}

export interface LeadAttachment {
  id: string
  file_name: string
  storage_path: string
  mime_type: string | null
  size_bytes: number | null
  uploaded_by: string | null
  created_at: string
  /** Signed, expires after an hour. */
  url: string | null
}

// ─────────────────────────────────────────────
// ESTIMATE BUILDER
// ─────────────────────────────────────────────

export type EstimateStatus = 'draft' | 'sent' | 'approved' | 'rejected' | 'voided'

export interface CostCatalogItem {
  id: string
  cost_code: string
  division_num: string
  division_name: string
  phase: string | null
  title: string
  description: string | null
  uom: string
  unit_cost: number
  labor_cost: number
  material_cost: number
  cost_type: string | null
  taxable: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Estimate {
  id: string
  lead_id: string | null
  job_id: string | null
  job_name: string
  job_type: string
  markup_pct: number
  status: EstimateStatus
  scope_text: string | null
  scope_confirmed: boolean
  internal_notes: string | null
  title: string | null
  version: number
  notes: string | null
  public_token: string | null
  client_approved_at: string | null
  client_rejected_at: string | null
  client_name: string | null
  client_signature: string | null
  client_response_note: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  // Proposal visibility settings
  show_line_details: boolean
  show_cost_breakdown: boolean
  /** BuilderTrend-parity client-visibility config; null falls back to the two flags above. */
  proposal_display: import('@/lib/estimates/proposalDisplay').ProposalDisplay | null
  proposal_header_text: string | null
  proposal_footer_text: string | null
  // Lock
  is_locked: boolean
  locked_at: string | null
  locked_by: string | null
}

export interface EstimateLine {
  id: string
  estimate_id: string
  lead_id: string
  cost_item_id: string | null
  description: string
  phase: string | null
  cost_code: string | null
  uom: string
  quantity: number
  /** Always labor + material + sub when any of them is set. */
  unit_cost: number
  /** Null on a line priced as one number, with no breakdown. */
  labor_cost: number | null
  material_cost: number | null
  sub_cost: number | null
  markup_pct: number
  sort_order: number
  notes: string | null
  /** Shown to the client like notes. Remembered per cost code: a new line with the
   *  same code starts with the last allowance entered for it (migration 058). */
  allowance: string | null
  created_at: string
  updated_at: string
  // Proposal visibility
  client_visible: boolean
  internal_note: string | null
  // Where the line came from. Written since migration 041 by the catalog, assemblies
  // and Fixer; 'ai_comp' and 'ai_market' are the ones Fixer priced.
  source: EstimateLineSource | null
  comp_job_id: string | null
  /** Name of the past estimate it was priced from. Stored because 84 of the 188
   *  historical estimates have no job link, so comp_job_id alone loses the attribution. */
  comp_label: string | null
  /** The historical_estimate_lines row this line's name and price were copied from. */
  source_line_id: string | null
  ai_rationale: string | null
}

export type EstimateLineSource = 'manual' | 'catalog' | 'assembly' | 'ai_comp' | 'ai_market'

/**
 * A line Fixer priced that is waiting on the estimator. Staged rather than written
 * while the Estimate Builder's Fixer panel is open — see migration 042.
 */
export interface EstimateLineProposal {
  id: string
  estimate_id: string
  /** One turn's worth of lines; the review list approves or discards by batch. */
  batch_id: string
  description: string
  phase: string | null
  cost_code: string | null
  uom: string
  quantity: number
  unit_cost: number
  labor_cost: number | null
  material_cost: number | null
  sub_cost: number | null
  markup_pct: number
  sort_order: number
  source: 'ai_comp' | 'ai_market' | null
  /**
   * 'sourced'   — the name was copied from a real past line or cost code.
   * 'unsourced' — Fixer matched nothing, so it was left blank for a person to name.
   *               JDC's 12,234 past lines use only 699 distinct names; a paraphrase
   *               reads as a different item, so the model is never allowed to author one.
   */
  name_status: 'sourced' | 'unsourced'
  /** What Fixer would have called an unsourced line. A hint only, never the name. */
  suggested_description: string | null
  source_line_id: string | null
  cost_item_id: string | null
  comp_job_id: string | null
  comp_estimate_id: string | null
  /** Name of the past job this price came from, denormalised for the review list. */
  comp_label: string | null
  ai_rationale: string | null
  status: 'pending' | 'applied' | 'discarded'
  applied_line_id: string | null
  decided_by: string | null
  decided_at: string | null
  created_at: string
}

export type VendorType = 'subcontractor' | 'supplier' | 'equipment' | 'other'

export interface Vendor {
  id: string
  name: string
  contact_name: string | null
  email: string | null
  phone: string | null
  address: string | null
  city: string | null
  state: string | null
  zip: string | null
  vendor_type: VendorType
  trade: string | null
  license_number: string | null
  insurance_expiry: string | null
  notes: string | null
  is_active: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export type WorkOrderStatus = 'draft' | 'sent' | 'accepted' | 'in_progress' | 'completed' | 'cancelled'

export interface WorkOrder {
  id: string
  job_id: string
  vendor_id: string | null
  budget_line_id: string | null
  wo_number: string
  title: string
  description: string | null
  scope_of_work: string | null
  amount: number
  status: WorkOrderStatus
  issued_date: string | null
  start_date: string | null
  completion_date: string | null
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  vendors?: Pick<Vendor, 'id' | 'name' | 'trade' | 'vendor_type'> | null
  budget_lines?: Pick<BudgetLine, 'id' | 'cost_code' | 'description'> | null
}

export type NotificationType =
  | 'proposal_accepted'
  | 'proposal_declined'
  | 'co_signed'
  | 'co_rejected'
  | 'lead_created'
  | 'task_assigned'
  | 'task_blocked'
  | 'log_missing'
  | 'proposal_page_comment'

export interface Notification {
  id: string
  user_id: string
  type: NotificationType
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}

// ── Selections (migration 059) ───────────────────────────────────────────────

export type SelectionStatus = 'pending' | 'selected' | 'ordered' | 'installed'

export interface Allowance {
  id: string
  job_id: string
  title: string
  cost_code: string | null
  amount: number
  source: 'estimate' | 'manual'
  estimate_line_id: string | null
  allowance_text: string | null
  needs_review: boolean
  created_at: string
  updated_at: string
}

/** An allowance with its spend worked out from the selected choices drawing on it. */
export interface AllowanceSummary extends Allowance {
  spent: number
  remaining: number
  selection_count: number
}

export interface SelectionChoice {
  id: string
  selection_id: string
  title: string
  details: string | null
  product_url: string | null
  vendor_id: string | null
  client_price: number
  builder_cost: number | null
  is_selected: boolean
  selected_by: string | null
  selected_at: string | null
  created_at: string
  vendor?: { id: string; name: string } | null
  selected_by_user?: { full_name: string | null } | null
}

export interface Selection {
  id: string
  job_id: string
  allowance_id: string | null
  title: string
  cost_code: string | null
  location: string | null
  status: SelectionStatus
  instructions: string | null
  deadline: string | null
  sort_order: number
  created_at: string
  updated_at: string
  choices: SelectionChoice[]
}

/** An estimate line, as the new-selection prompt needs it. */
export interface SelectionEstimateLine {
  id: string
  description: string
  cost_code: string | null
  allowance_id: string | null
}

export interface SelectionsBoard {
  estimate: { id: string; title: string | null; version: number | null; status: string } | null
  allowances: AllowanceSummary[]
  selections: Selection[]
  estimateLines: SelectionEstimateLine[]
  changeOrders: SelectionChangeOrder[]
  vendors: { id: string; name: string }[]
}

/** A change order drafted for an allowance overage. */
export interface SelectionChangeOrder {
  id: string
  co_number: string
  title: string
  status: ChangeOrderStatus
  amount: number
  client_token: string | null
  allowance_id: string
}
