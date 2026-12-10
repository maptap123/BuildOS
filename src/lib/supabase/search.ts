/**
 * Text search across several columns as a PostgREST `.or()` filter.
 *
 * Characters that mean something to the filter (commas, brackets, quotes, backslashes)
 * or that would act as wildcards (% _ *) are treated as "anything here", so typed text
 * can never break the query or widen it unexpectedly.
 */
export function ilikeAny(columns: readonly string[], text: string): string | null {
  const pattern = text.trim().replace(/\s*[%_*,()"\\]+\s*/g, '%').replace(/%+/g, '%').replace(/^%|%$/g, '')
  if (!pattern) return null
  return columns.map(c => `${c}.ilike.%${pattern}%`).join(',')
}
