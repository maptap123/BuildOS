import { NextResponse } from 'next/server'
import { officeUser } from '@/lib/customerPages/auth'
import { ensureJobCustomerPage } from '@/lib/customerPages/jobPage'
import { loadCustomerPage, officeState } from '@/lib/customerPages/server'

// The Job's Customer Page as the office sees it: its Lead's page when it came from one,
// else its own (made the first time it is opened).

type Params = { params: Promise<{ id: string }> }

export async function GET(_req: Request, { params }: Params) {
  const g = await officeUser('can_view')
  if ('error' in g) return g.error
  const { id } = await params
  const { data: job } = await g.admin.from('jobs').select('id').eq('id', id).maybeSingle()
  if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 })
  try {
    const page = await ensureJobCustomerPage(g.admin, id, g.user.id)
    return NextResponse.json(await officeState(g.admin, await loadCustomerPage(g.admin, page)))
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Failed to load the Customer Page' }, { status: 500 })
  }
}
