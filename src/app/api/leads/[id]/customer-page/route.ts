import { NextResponse } from 'next/server'
import { officeUser } from '@/lib/customerPages/auth'
import { ensureCustomerPage, loadCustomerPage, officeState } from '@/lib/customerPages/server'

// The Lead's Customer Page as the office sees it (made the first time it is opened).

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: Request, { params }: Params) {
  const g = await officeUser('can_view')
  if ('error' in g) return g.error
  const { id } = await params
  const { data: lead } = await g.admin.from('leads').select('id').eq('id', id).maybeSingle()
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
  try {
    const page = await ensureCustomerPage(g.admin, id, g.user.id)
    return NextResponse.json(await officeState(g.admin, await loadCustomerPage(g.admin, page)))
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Failed to load the Customer Page' }, { status: 500 })
  }
}
