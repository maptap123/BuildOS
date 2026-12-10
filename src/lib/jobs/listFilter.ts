/** Pure pieces of the job list filters (desktop job panel and phone job picker). */

export function matchesJobSearch(
  job: { name: string; client_name: string | null; job_number: string },
  text: string,
): boolean {
  const q = text.trim().toLowerCase()
  if (!q) return true
  return [job.name, job.client_name ?? '', job.job_number].some(v => v.toLowerCase().includes(q))
}

export function sameMembers<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every(x => b.includes(x))
}

export function toggled<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter(x => x !== item) : [...list, item]
}
