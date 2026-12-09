/**
 * Searching Meetings, for Fixer. Returns the matching Meetings with their summary and
 * only the Transcript lines that contain the words asked about, so an answer can cite
 * the meeting and date without reading whole hours of talk.
 */
import type { Admin } from './server'

const MAX_MEETINGS = 5
const LINES_PER_MEETING = 14
const STOP = new Set(['the', 'and', 'for', 'was', 'what', 'when', 'who', 'did', 'does', 'about', 'with', 'that', 'this', 'from', 'have', 'they', 'are', 'meeting'])

const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })

export async function searchMeetings(admin: Admin, params: { query?: unknown; job_id?: unknown; lead_id?: unknown; exclude_id?: string }) {
  const query = String(params.query ?? '').replace(/[^\w\s'-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
  const jobId = typeof params.job_id === 'string' ? params.job_id : null
  const leadId = typeof params.lead_id === 'string' ? params.lead_id : null
  if (!query && !jobId && !leadId) throw new Error('Give words to search for, a job_id or a lead_id')

  let ids: string[] | null = null
  if (jobId || leadId) {
    const { data, error } = await admin.from('meeting_links').select('meeting_id')
      .eq(jobId ? 'job_id' : 'lead_id', (jobId ?? leadId)!)
    if (error) throw new Error('Lookup failed')
    ids = (data ?? []).map(r => r.meeting_id)
    if (!ids.length) return { meetings: [], note: 'No Meetings are linked to that record.' }
  }

  const select = 'id,title,held_at,summary,transcript,is_backfill'
  let rows: { id: string; title: string | null; held_at: string; summary: string | null; transcript: string; is_backfill: boolean }[] = []
  if (query) {
    let q = admin.from('meetings').select(select).neq('status', 'recording')
      .textSearch('search', query, { type: 'websearch', config: 'english' })
      .order('held_at', { ascending: false }).limit(MAX_MEETINGS + 1)
    if (ids) q = q.in('id', ids)
    const { data, error } = await q
    if (error) throw new Error('Lookup failed')
    rows = data ?? []
    // "OR" the words when all of them together find nothing.
    if (!rows.length) {
      const words = query.split(' ').filter(w => w.length > 2 && !STOP.has(w.toLowerCase()))
      if (words.length > 1) {
        let loose = admin.from('meetings').select(select).neq('status', 'recording')
          .textSearch('search', words.join(' or '), { type: 'websearch', config: 'english' })
          .order('held_at', { ascending: false }).limit(MAX_MEETINGS + 1)
        if (ids) loose = loose.in('id', ids)
        const { data: more } = await loose
        rows = more ?? []
      }
    }
  } else {
    const { data, error } = await admin.from('meetings').select(select).neq('status', 'recording')
      .in('id', ids!).order('held_at', { ascending: false }).limit(MAX_MEETINGS + 1)
    if (error) throw new Error('Lookup failed')
    rows = data ?? []
  }
  rows = rows.filter(r => r.id !== params.exclude_id).slice(0, MAX_MEETINGS)

  const words = query.toLowerCase().split(' ').filter(w => w.length > 2 && !STOP.has(w))
  return {
    meetings: rows.map(r => {
      const lines = r.transcript.split('\n').filter(l => l.trim())
      const hits = words.length ? lines.filter(l => words.some(w => l.toLowerCase().includes(w))) : []
      return {
        meeting: r.title || 'Meeting',
        date: dateText(r.held_at),
        link: `/meetings/${r.id}`,
        summary: r.summary,
        matching_lines: (hits.length ? hits : lines).slice(0, LINES_PER_MEETING).map(l => l.slice(0, 500)),
      }
    }),
    note: 'This is what was SAID in a meeting, not a signed record. Cite the meeting name and date. A signed Contract or Change Order outranks it.',
  }
}
