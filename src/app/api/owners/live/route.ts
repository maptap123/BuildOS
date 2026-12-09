import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import { loadLiveCrew } from '@/lib/owners/data'

export const dynamic = 'force-dynamic'

// Who is on the clock right now — polled by the Owners View every 30s.
export async function GET() {
  // Owners is its own module and is deliberately not implied by office.
  const auth = await requireAccess('owners', 'view')
  if ('error' in auth) return auth.error
  try {
    return NextResponse.json({ shifts: await loadLiveCrew(), at: new Date().toISOString() })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Failed to load crew' }, { status: 500 })
  }
}
