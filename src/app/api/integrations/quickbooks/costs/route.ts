import { createAdminClient } from '@/lib/supabase/admin'
import { requireAccess } from '@/lib/access/server'
import { syncQuickBooksCosts } from '@/lib/quickbooks/costSync'
import { syncQuickBooksBilling } from '@/lib/quickbooks/billingSync'
import { NextResponse } from 'next/server'

// A full pull is a few dozen QB calls plus a few thousand upserts.
export const maxDuration = 300

/**
 * GET  /api/integrations/quickbooks/costs — Vercel cron (see vercel.json), daily.
 * POST /api/integrations/quickbooks/costs — manual "pull costs now", budget editors only.
 *
 * Pulls job costs (bills, checks/card expenses, vendor credits) into `actuals`
 * and client billing (invoices, payments, credit memos) into `job_billing`.
 * See src/lib/quickbooks/costSync.ts and billingSync.ts.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return run()
}

export async function POST() {
  const auth = await requireAccess('budget', 'edit')
  if ('error' in auth) return auth.error

  return run()
}

async function run() {
  const admin = createAdminClient()
  try {
    const costs = await syncQuickBooksCosts(admin)
    const billing = await syncQuickBooksBilling(admin)
    return NextResponse.json({ ok: true, costs, billing })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    await admin.from('integration_settings').update({ sync_error: `QuickBooks pull: ${message}` }).eq('service', 'quickbooks')
    const notConnected = message.includes('not connected')
    return NextResponse.json({ error: message, setup_required: notConnected || undefined }, { status: notConnected ? 422 : 500 })
  }
}
