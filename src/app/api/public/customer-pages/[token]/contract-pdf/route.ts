import { publicCustomerPage } from '@/lib/customerPages/public'
import { contractFileName, contractPdfBytes } from '@/lib/contracts/server'

// The signed Contract PDF, from the Customer Page, any time.

type Params = { params: Promise<{ token: string }> }

export async function GET(_req: Request, { params }: Params) {
  const { token } = await params
  const p = await publicCustomerPage(token)
  const shown = p?.view.contract
  const contract = shown?.status === 'signed' ? p!.loaded.contracts.find(c => c.id === shown.id) : null
  if (!p || !contract) return new Response('Not found', { status: 404 })

  let bytes: Uint8Array | null = null
  if (contract.pdf_path) {
    const { data } = await p.admin.storage.from('documents').download(contract.pdf_path)
    if (data) bytes = new Uint8Array(await data.arrayBuffer())
  }
  if (!bytes) bytes = await contractPdfBytes(p.admin, contract)
  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${contractFileName(contract)}"`,
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
