import type { JobStatus } from '@/types'
import { jobStatusInfo } from '@/lib/jobs/status'

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const { label, chip } = jobStatusInfo(status)
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${chip}`}>
      {label}
    </span>
  )
}
