// The change_orders columns for lists and office screens: everything except the Homeowner's
// drawn signatures and the frozen wording, which are large and only needed for the signed PDF.
// Never select('*') on change_orders where the rows go to Fixer (an outside AI model).
export const CHANGE_ORDER_LIST_COLUMNS = 'id, job_id, co_number, title, description, status, type, amount, reason, submitted_date, approved_date, approved_by, budget_line_id, qb_estimate_id, client_token, client_approved_at, client_rejected_at, client_name, allowance_id, signed_at, pdf_path, document_id, emailed_at, email_error, created_by, created_at, updated_at'
