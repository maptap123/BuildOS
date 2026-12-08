import { createAdminClient } from '@/lib/supabase/admin'
import { CHANGE_ORDER_SELECT, changeOrderAccess, changeOrderFileName, signedChangeOrderPdf, type ChangeOrderRow } from '@/lib/changeOrders/server'

// A signed Change Order's PDF from its own link (/co/<token>).

type Params = { params: Promise<{ token: string }> }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(_req: Request, { params }: Params) {
  const { token } = await params
  if (!UUID.test(token)) return new Response('Not found', { status: 404 })
  const admin = createAdminClient()
  const { data } = await admin.from('change_orders').select(CHANGE_ORDER_SELECT).eq('client_token', token).maybeSingle()
  const co = data as unknown as ChangeOrderRow | null
  if (!co?.signed_at || !(await changeOrderAccess(admin, co.id)).open) return new Response('Not found', { status: 404 })
  const bytes = await signedChangeOrderPdf(admin, co)
  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${changeOrderFileName(co)}"`,
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
