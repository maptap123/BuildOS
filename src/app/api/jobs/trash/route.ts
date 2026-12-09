import { NextResponse } from 'next/server'
import { requireAccess } from '@/lib/access/server'
import { listTrashedJobs } from '@/lib/jobs/trashList'

// GET /api/jobs/trash — jobs in the trash (people with job delete rights only).
export async function GET() {
  const auth = await requireAccess('jobs', 'delete')
  if ('error' in auth) return auth.error
  const { db: admin } = auth

  try {
    return NextResponse.json(await listTrashedJobs(admin), { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Failed' }, { status: 500 })
  }
}
