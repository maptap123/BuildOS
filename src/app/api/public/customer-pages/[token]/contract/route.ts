import { NextResponse } from 'next/server'
import { publicCustomerPage } from '@/lib/customerPages/public'
import { handleSignRequest } from '@/lib/contracts/signRequest'

// The Homeowner signs the Contract shown on their Customer Page. No login (ADR 0001).

type Params = { params: Promise<{ token: string }> }

export async function POST(request: Request, { params }: Params) {
  const { token } = await params
  const p = await publicCustomerPage(token)
  if (!p) return NextResponse.json({ error: 'This page isn’t available.' }, { status: 404 })
  const shown = p.view.contract
  const contract = shown && p.loaded.contracts.find(c => c.id === shown.id)
  if (!contract) return NextResponse.json({ error: 'There is no contract to sign here right now.' }, { status: 404 })
  const body = await request.json().catch(() => ({}))
  const r = await handleSignRequest(p.admin, request, contract.estimate, contract, body)
  return NextResponse.json(r.body, { status: r.status })
}
