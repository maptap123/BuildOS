// The live time_entries.labor_cost is a plain column — migration 011 declared it
// GENERATED, but the database never got that. So the API computes it whenever
// hours are set, using the same formula: OT falls back to the regular rate.
export function laborCost(
  regularHours: number,
  overtimeHours: number,
  hourlyRate: number | null | undefined,
  overtimeRate: number | null | undefined,
): number | null {
  if (hourlyRate == null) return null
  const total = regularHours * hourlyRate + overtimeHours * (overtimeRate ?? hourlyRate)
  return parseFloat(total.toFixed(2))
}

// Crew must never see pay — not even their own rate. Blanks every pay field on
// a time entry (and its joined user) for anyone who isn't an admin.
export function hidePay<T>(row: T): T {
  if (!row || typeof row !== 'object') return row
  const r = { ...(row as Record<string, unknown>) }
  for (const k of ['hourly_rate', 'overtime_rate', 'labor_cost']) if (k in r) r[k] = null
  if (r.user && typeof r.user === 'object') {
    const u = { ...(r.user as Record<string, unknown>) }
    for (const k of ['hourly_rate', 'overtime_rate']) if (k in u) u[k] = null
    r.user = u
  }
  return r as T
}
