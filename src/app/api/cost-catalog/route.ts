import { requireAccess } from '@/lib/access/server'
import { NextResponse } from 'next/server'
import { ilikeAny } from '@/lib/supabase/search'

export async function GET(request: Request) {
  const auth = await requireAccess('budget', 'view')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  const { searchParams } = new URL(request.url)
  const q        = searchParams.get('q')?.trim()
  const division = searchParams.get('division')?.trim()
  const phase    = searchParams.get('phase')?.trim()
  const limit    = Math.min(parseInt(searchParams.get('limit') ?? '50', 10), 200)

  // The filter dropdown's options. The DISTINCT runs in the database because PostgREST
  // caps any response at 1000 rows and the catalog is bigger than that — deriving the
  // list from a page of items is what limited the dropdown to divisions 01 and 02.
  if (searchParams.get('facet') === 'divisions') {
    const { data, error } = await admin.rpc('cost_catalog_divisions')
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data ?? [])
  }
  let query = admin
    .from('cost_catalog')
    .select('id, cost_code, division_num, division_name, phase, title, uom, unit_cost, labor_cost, material_cost, sub_cost, cost_type')
    .eq('is_active', true)
    .order('division_num')
    .order('cost_code')
    .limit(limit)

  if (division) query = query.eq('division_num', division)
  if (phase)    query = query.eq('phase', phase)
  if (q) {
    // Searching only the title meant a cost code found nothing — typing "01.0020"
    // returned an empty list even though that item exists. ilikeAny makes typed text safe.
    const searchFilter = ilikeAny(['title', 'cost_code'], q)
    if (searchFilter) query = query.or(searchFilter)
  }

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}
