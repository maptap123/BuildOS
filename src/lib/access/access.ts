/**
 * Who can do what
 * ===============
 * The one place a person's permission rows are turned into answers. Server routes, pages,
 * Fixer tools and the browser all ask through here, so the rules below hold everywhere.
 *
 * - A module flag (jobs.can_view, ...) grants exactly that action.
 * - Office (admin.can_manage) passes every module check, with two exceptions:
 *   - "office, no delete" (admin.can_manage without admin.can_delete, e.g. Jason) never
 *     passes a delete check through being office; only a module's own can_delete does.
 *   - the Owners page is for the owners, not everyone in the office: it always needs its
 *     own owners row.
 *   - deleting a Meeting is for August alone: it needs its own meetings.can_delete row.
 * - Money (contract amounts, costs, pay, JDC's cost on selections) is seen by office and by
 *   anyone with budget.can_view. Crew have neither, so crew never see money. Use hideMoney
 *   on anything that leaves the server.
 *
 * Pure and safe to import in the browser. Loading rows lives in ./server.
 */
import type { PermissionModule } from '@/types'

export type Action = 'view' | 'create' | 'edit' | 'delete' | 'export' | 'manage'

export interface PermissionRow {
  module: string
  can_view: boolean | null
  can_create: boolean | null
  can_edit: boolean | null
  can_delete: boolean | null
  can_export: boolean | null
  can_manage: boolean | null
}

export interface Access {
  userId: string
  can(module: PermissionModule, action: Action): boolean
  /** Admin manage: August, Lisa, Jason, Evelyn. */
  isOffice: boolean
  seesMoney: boolean
}

const NOT_IMPLIED_BY_OFFICE: ReadonlySet<string> = new Set(['owners'])
/** Modules where office may do everything except delete. */
const DELETE_NOT_IMPLIED: ReadonlySet<string> = new Set(['meetings'])

export function accessFrom(userId: string, rows: readonly PermissionRow[]): Access {
  const byModule = new Map(rows.map(r => [r.module, r]))
  const flag = (module: string, action: Action) => byModule.get(module)?.[`can_${action}`] === true

  const isOffice = flag('admin', 'manage')
  const officeMayDelete = isOffice && flag('admin', 'delete')

  const can = (module: PermissionModule, action: Action): boolean => {
    if (flag(module, action)) return true
    if (!isOffice || NOT_IMPLIED_BY_OFFICE.has(module)) return false
    if (action === 'delete' && DELETE_NOT_IMPLIED.has(module)) return false
    return action !== 'delete' || officeMayDelete
  }

  return { userId, can, isOffice, seesMoney: can('budget', 'view') }
}

// ── Hiding money ────────────────────────────────────────────────────────────

/**
 * What counts as money on each kind of row. `drop` fields are removed, `blank` fields are
 * set to null (kept so screens can tell "hidden" from "not loaded"), `nested` fields hold
 * rows of the given kind.
 */
const MONEY_FIELDS = {
  job:       { drop: ['contract_amount', 'estimated_cost'], blank: [], nested: {} },
  shift:     { drop: [], blank: ['hourly_rate', 'overtime_rate', 'labor_cost'], nested: { user: 'person' } },
  person:    { drop: [], blank: ['hourly_rate', 'overtime_rate'], nested: {} },
  selection: { drop: [], blank: ['builder_cost'], nested: { choices: 'selection' } },
} as const satisfies Record<string, { drop: readonly string[]; blank: readonly string[]; nested: Record<string, string> }>

export type MoneyKind = keyof typeof MONEY_FIELDS

function strip(kind: MoneyKind, value: unknown): unknown {
  if (Array.isArray(value)) return value.map(v => strip(kind, v))
  if (!value || typeof value !== 'object') return value
  const spec = MONEY_FIELDS[kind]
  const r: Record<string, unknown> = { ...(value as Record<string, unknown>) }
  for (const k of spec.drop) delete r[k]
  for (const k of spec.blank) if (k in r) r[k] = null
  for (const [k, inner] of Object.entries(spec.nested) as [string, MoneyKind][]) {
    if (k in r) r[k] = strip(inner, r[k])
  }
  return r
}

/**
 * The row (or list of rows) as this person may see it: untouched for anyone who sees money,
 * otherwise with every money field of that kind removed or blanked. Never mutates its input.
 */
export function hideMoney<T>(access: Pick<Access, 'seesMoney'>, kind: MoneyKind, value: T): T {
  return access.seesMoney ? value : (strip(kind, value) as T)
}
