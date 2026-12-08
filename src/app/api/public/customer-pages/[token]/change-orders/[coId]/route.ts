import { NextResponse } from 'next/server'
import { publicCustomerPage } from '@/lib/customerPages/public'
import { handleChangeOrderRequest } from '@/lib/changeOrders/server'

// The Homeowner signs or declines a Change Order shown on their Customer Page. No login (ADR 0001).

type Params = { params: Promise<{ token: string; coId: string }> }

export async function POST(request: Request, { params }: Params) {
  const { token, coId } = await params
  const p = await publicCustomerPage(token)
  if (!p) return NextResponse.json({ error: 'This page isn’t available.' }, { status: 404 })
  const shown = p.view.changeOrders.some(c => c.id === coId)
  const co = shown ? p.loaded.changeOrders.find(c => c.id === coId) : null
  if (!co) return NextResponse.json({ error: 'There is no change order to sign here right now.' }, { status: 404 })
  const body = await request.json().catch(() => ({}))
  const r = await handleChangeOrderRequest(p.admin, request, co, body)
  return NextResponse.json(r.body, { status: r.status })
}
