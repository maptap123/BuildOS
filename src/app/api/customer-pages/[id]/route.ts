import { NextResponse } from 'next/server'
import { officeUser, pageById } from '@/lib/customerPages/auth'
import { hasModulePermOrAdmin } from '@/lib/permissions/server'
import {
  ActionError, actionNeedsContractPerm, applyAction, loadCustomerPage, officeState, parseAction,
} from '@/lib/customerPages/server'

// Every office change to a Customer Page: show, hide, remove, add, choose, Updates, link.
// Answers with the new state and, when it makes sense, a ready-made "Email the customer?" draft.

type Params = { params: Promise<{ id: string }> }

export async function POST(request: Request, { params }: Params) {
  const g = await officeUser('can_edit')
  if ('error' in g) return g.error
  const { id } = await params
  const page = await pageById(g.admin, id)
  if (!page) return NextResponse.json({ error: 'Customer Page not found' }, { status: 404 })

  const action = parseAction(await request.json().catch(() => null))
  if (!action) return NextResponse.json({ error: 'Unknown action' }, { status: 400 })

  const loaded = await loadCustomerPage(g.admin, page)
  if (actionNeedsContractPerm(loaded, action) && !(await hasModulePermOrAdmin(g.admin, g.user.id, 'budget', 'can_edit'))) {
    return NextResponse.json({ error: 'Only people who can edit estimates can change the contract.' }, { status: 403 })
  }
  try {
    const email = await applyAction(g.admin, loaded, g.user.id, action)
    const fresh = await pageById(g.admin, id)
    return NextResponse.json({ state: await officeState(g.admin, await loadCustomerPage(g.admin, fresh!)), email })
  } catch (e) {
    const status = e instanceof ActionError ? e.status : 500
    return NextResponse.json({ error: e instanceof Error ? e.message : 'That change could not be made.' }, { status })
  }
}
