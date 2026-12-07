import { createAdminClient } from '@/lib/supabase/admin'
import { contractFileName, contractPdfBytes, getContract, loadEstimate } from '@/lib/contracts/server'

// The signed Contract PDF, for the Homeowner, by the Customer Page link. No login.

type Params = { params: Promise<{ token: string }> }

export async function GET(_req: Request, { params }: Params) {
  const { token } = await params
  const admin = createAdminClient()
  const est = await loadEstimate(admin, { token })
  const contract = est ? await getContract(admin, est.id) : null
  if (!contract || contract.status !== 'signed') return new Response('Not found', { status: 404 })

  let bytes: Uint8Array | null = null
  if (contract.pdf_path) {
    const { data } = await admin.storage.from('documents').download(contract.pdf_path)
    if (data) bytes = new Uint8Array(await data.arrayBuffer())
  }
  // If filing failed at signing time, the PDF is rebuilt from the frozen snapshot.
  if (!bytes) bytes = await contractPdfBytes(admin, contract)

  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${contractFileName(contract)}"`,
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
