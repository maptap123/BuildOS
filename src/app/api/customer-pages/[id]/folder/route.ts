import { NextResponse } from 'next/server'
import { officeUser, pageById } from '@/lib/customerPages/auth'
import { listFolder } from '@/lib/customerPages/media'

// The Job's folder (or the Lead's, before there is a Job), for the builder's "Add a file" picker.
// ?folder=<id> opens a subfolder, only if it sits inside the linked folder. Nothing here reaches
// the Client: a file goes on the page only when the office picks it (add_file).

type Params = { params: Promise<{ id: string }> }

export async function GET(req: Request, { params }: Params) {
  const g = await officeUser('can_edit')
  if ('error' in g) return g.error
  const { id } = await params
  const page = await pageById(g.admin, id)
  if (!page) return NextResponse.json({ error: 'Customer Page not found' }, { status: 404 })
  try {
    return NextResponse.json(await listFolder(g.admin, page, new URL(req.url).searchParams.get('folder')))
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Could not open the folder' }, { status: 502 })
  }
}
