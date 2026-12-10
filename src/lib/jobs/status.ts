/**
 * A Job's status: the one list every screen and route uses (labels, chip colors, checks).
 * Screens choose which of these to offer, but never keep their own copy of the list.
 */
import type { JobStatus } from '@/types'

export interface JobStatusInfo {
  value: JobStatus
  label: string
  /** Tailwind classes for the status chip. */
  chip: string
}

/** In the order a job moves through them. */
export const JOB_STATUSES: readonly JobStatusInfo[] = [
  { value: 'lead',     label: 'Lead',     chip: 'bg-gray-100 text-gray-600' },
  { value: 'presale',  label: 'Presale',  chip: 'bg-blue-100 text-blue-700' },
  { value: 'active',   label: 'Active',   chip: 'bg-emerald-100 text-emerald-700' },
  { value: 'warranty', label: 'Warranty', chip: 'bg-amber-100 text-amber-700' },
  { value: 'closed',   label: 'Closed',   chip: 'bg-gray-200 text-gray-500' },
  { value: 'archived', label: 'Archived', chip: 'bg-orange-100 text-orange-600' },
]

const BY_VALUE = new Map(JOB_STATUSES.map(s => [s.value as string, s]))

export function isJobStatus(value: unknown): value is JobStatus {
  return typeof value === 'string' && BY_VALUE.has(value)
}

/** The status's details; an unknown value shows as Lead rather than breaking the screen. */
export function jobStatusInfo(status: string): JobStatusInfo {
  return BY_VALUE.get(status) ?? JOB_STATUSES[0]
}

export function jobStatusLabel(status: string): string {
  return jobStatusInfo(status).label
}

/** The details of `values`, in the order given (a screen may put its most-used first). */
export function jobStatusesOf(values: readonly JobStatus[]): JobStatusInfo[] {
  return values.map(v => jobStatusInfo(v))
}
