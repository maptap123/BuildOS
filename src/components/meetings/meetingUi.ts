export type MeetingStatus = 'recording' | 'transcribing' | 'processing' | 'ready' | 'failed'

export const STATUS_TEXT: Record<MeetingStatus, string> = {
  recording: 'Recording',
  transcribing: 'Turning audio into text',
  processing: 'Fixer is reading it',
  ready: 'Ready',
  failed: 'Needs attention',
}

export function statusClass(status: MeetingStatus) {
  return status === 'ready' ? 'bg-emerald-50 text-emerald-700'
    : status === 'failed' ? 'bg-red-50 text-red-700'
    : 'bg-amber-50 text-amber-700'
}

export const meetingDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

export const cardStyle = { border: '1px solid #e2ddd6', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }
