import { createAdminClient } from '@/lib/supabase/admin'
import { getStaffViewer } from '@/lib/proposalPages/staff'
import { COMMENT_LAYER_JS } from '@/lib/proposalPages/commentLayer'

// Serves a proposal page: the HTML Claude wrote for it, plus the comment layer.
// Published pages are public by (unguessable) link; unpublished ones only render for
// logged-in team members, so August can preview before sending.

type Params = { params: Promise<{ token: string }> }

const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
}

function message(status: number, text: string) {
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${text}</title>` +
      `<body style="font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;color:#14213d;background:#f8f7f4"><p style="font-size:18px;text-align:center;padding:24px">${text}</p>`,
    { status, headers: HEADERS },
  )
}

export async function GET(request: Request, { params }: Params) {
  const { token } = await params
  const admin = createAdminClient()
  const { data: page } = await admin
    .from('proposal_pages')
    .select('id, name, html, status, view_count')
    .eq('public_token', token)
    .maybeSingle()

  if (!page) return message(404, 'This page isn’t available.')

  const staff = await getStaffViewer()
  if (page.status !== 'published' && !staff) return message(404, 'This page isn’t available.')
  if (!page.html) return message(200, 'This proposal page is still being built.')

  // Customers opening a published page count as a view; team previews don't.
  if (!staff && page.status === 'published') {
    await admin
      .from('proposal_pages')
      .update({ view_count: (page.view_count ?? 0) + 1, last_viewed_at: new Date().toISOString() })
      .eq('id', page.id)
  }

  // "<" escaped so a name can never close the script tag.
  const cfg = JSON.stringify({ token, staff: Boolean(staff), name: staff?.name ?? null }).replace(/</g, '\\u003c')
  const injected = `<script>window.__PP=${cfg}</script><script>${COMMENT_LAYER_JS}</script>`

  const html: string = page.html
  const idx = html.toLowerCase().lastIndexOf('</body>')
  const out = idx === -1 ? html + injected : html.slice(0, idx) + injected + html.slice(idx)

  void request
  return new Response(out, {
    headers: { ...HEADERS, 'Content-Security-Policy': "frame-ancestors 'self'" },
  })
}
