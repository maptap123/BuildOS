import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { CHANGE_ORDER_SELECT, handleChangeOrderRequest, type ChangeOrderRow } from '@/lib/changeOrders/server'

// Public route for a Change Order's own link (/co/<token>), authenticated by client_token.
// Signing works exactly as on the Customer Page: consent, typed name, drawn signature.

type Params = { params: Promise<{ token: string }> }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: Request, { params }: Params) {
  const { token } = await params
  if (!UUID.test(token)) return NextResponse.json({ error: 'Change order not found' }, { status: 404 })
  const admin = createAdminClient()
  const { data } = await admin.from('change_orders').select(CHANGE_ORDER_SELECT).eq('client_token', token).maybeSingle()
  if (!data) return NextResponse.json({ error: 'Change order not found' }, { status: 404 })
  const body = await request.json().catch(() => ({}))
  const r = await handleChangeOrderRequest(admin, request, data as unknown as ChangeOrderRow, body)
  return NextResponse.json(r.body, { status: r.status })
}
