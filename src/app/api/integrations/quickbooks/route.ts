import { requireAccess } from '@/lib/access/server'
import { NextResponse } from 'next/server'

/**
 * GET /api/integrations/quickbooks — connection status.
 *
 * QuickBooks is the source of truth: BuildOS only reads from it (job costs via
 * /api/integrations/quickbooks/costs). There is deliberately no write path.
 */

export async function GET() {
  const auth = await requireAccess('admin', 'manage')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const { data } = await admin
    .from('integration_settings')
    .select('service, is_connected, realm_id, connected_at, last_sync_at, sync_error')
    .eq('service', 'quickbooks')
    .maybeSingle()

  // No row (or table briefly unavailable) → respond gracefully as "not connected"
  if (!data) {
    return NextResponse.json({
      service: 'quickbooks',
      is_connected: false,
      realm_id: null,
      connected_at: null,
      last_sync_at: null,
      sync_error: null,
    })
  }

  return NextResponse.json(data)
}
