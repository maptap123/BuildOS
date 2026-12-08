import { publicCustomerPage } from '@/lib/customerPages/public'
import { changeOrderFileName, signedChangeOrderPdf } from '@/lib/changeOrders/server'

// A signed Change Order's PDF, from the Customer Page, any time.

type Params = { params: Promise<{ token: string; coId: string }> }

export async function GET(_req: Request, { params }: Params) {
  const { token, coId } = await params
  const p = await publicCustomerPage(token)
  const shown = p?.view.changeOrders.find(c => c.id === coId && c.status === 'signed')
  const co = shown ? p!.loaded.changeOrders.find(c => c.id === coId) : null
  if (!p || !co) return new Response('Not found', { status: 404 })
  const bytes = await signedChangeOrderPdf(p.admin, co)
  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${changeOrderFileName(co)}"`,
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
