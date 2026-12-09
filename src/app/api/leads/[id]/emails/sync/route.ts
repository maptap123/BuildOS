import { requireAccess } from '@/lib/access/server'
import { syncLeadEmails } from '@/lib/leads/emailSync'
import { NextResponse } from 'next/server'

export const maxDuration = 60

type Params = { params: Promise<{ id: string }> }

// The lead page calls this on open; skip a re-search inside this window unless forced.
const THROTTLE_MS = 2 * 60 * 1000

/** Pulls this lead's client emails from the team's Outlook mailboxes onto the timeline. */
export async function POST(request: Request, { params }: Params) {
  const { id } = await params
  const auth = await requireAccess('leads', 'view')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const { data: lead } = await admin
    .from('leads')
    .select('id, client_email, created_at, emails_synced_at')
    .eq('id', id)
    .single()
  if (!lead) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const force = new URL(request.url).searchParams.get('force') === '1'
  if (!force && lead.emails_synced_at && Date.now() - Date.parse(lead.emails_synced_at) < THROTTLE_MS) {
    return NextResponse.json({ added: [], skipped: true })
  }

  const result = await syncLeadEmails(admin, lead)
  return NextResponse.json(result)
}
