import { createAdminClient } from '@/lib/supabase/admin'
import { getStaffViewer } from '@/lib/proposalPages/staff'
import { COMMENT_LAYER_JS } from '@/lib/proposalPages/commentLayer'

// Serves a proposal page: the HTML Claude wrote for it, plus the comment layer.
// Team members always see it (to preview). Once the Lead has a Customer Page, a Homeowner
// opening an old /p/ link is sent to the Customer Page, which shows the proposal inside
// itself with ?embed=1 — and only while the office has it shown there.
// Leads without a Customer Page keep the old rule: published pages are public by link.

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

// Leads not yet on a live Customer Page keep the old bar: when a Contract is out for signing
// (or signed), a bar at the bottom takes the Homeowner to it from the link they already have.
async function contractBar(admin: ReturnType<typeof createAdminClient>, leadId: string): Promise<string> {
  const { data } = await admin
    .from('contracts')
    .select('status, estimate:estimate_id ( public_token, status )')
    .eq('lead_id', leadId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  const est = (data as { status: string; estimate: { public_token: string; status: string } | null } | null)
  if (!est?.estimate?.public_token) return ''
  const signed = est.status === 'signed'
  if (!signed && est.estimate.status !== 'sent') return ''
  const label = signed ? 'View your signed contract' : 'Your contract is ready to review and sign'
  const href = `/proposals/${encodeURIComponent(est.estimate.public_token)}`
  return `<a href="${href}" style="position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483000;background:#0f2a4a;color:#fff;font:600 15px system-ui,sans-serif;padding:12px 20px;border-radius:999px;box-shadow:0 6px 20px rgba(0,0,0,.25);text-decoration:none;white-space:nowrap">${label} &rarr;</a>`
}

export async function GET(request: Request, { params }: Params) {
  const { token } = await params
  const admin = createAdminClient()
  const { data: page } = await admin
    .from('proposal_pages')
    .select('id, lead_id, name, html, status, view_count')
    .eq('public_token', token)
    .maybeSingle()

  if (!page) return message(404, 'This page isn’t available.')

  const staff = await getStaffViewer()
  // The Customer Page takes over once the office has put something on it; an empty one
  // (made just by opening the Lead) leaves links that were already sent working as before.
  const { data: cp } = await admin.from('customer_pages').select('id, public_token, link_enabled').eq('lead_id', page.lead_id).maybeSingle()
  const { data: shownItems } = cp
    ? await admin.from('customer_page_items').select('proposal_page_id').eq('customer_page_id', cp.id).eq('shown', true)
    : { data: [] as { proposal_page_id: string | null }[] }
  const live = Boolean(cp && (shownItems ?? []).length)
  if (!staff) {
    if (cp && !cp.link_enabled) return message(404, 'This page isn’t available.')
    if (live) {
      const embed = new URL(request.url).searchParams.get('embed') === '1'
      const shown = (shownItems ?? []).some(i => i.proposal_page_id === page.id)
      if (!embed || !shown) return Response.redirect(new URL(`/c/${cp!.public_token}`, request.url), 302)
    } else if (page.status !== 'published') {
      return message(404, 'This page isn’t available.')
    }
  }
  if (!page.html) return message(200, 'This proposal page is still being built.')

  // Customers opening a published page count as a view; team previews don't.
  if (!staff) {
    await admin
      .from('proposal_pages')
      .update({ view_count: (page.view_count ?? 0) + 1, last_viewed_at: new Date().toISOString() })
      .eq('id', page.id)
  }

  // "<" escaped so a name can never close the script tag.
  const cfg = JSON.stringify({ token, staff: Boolean(staff), name: staff?.name ?? null }).replace(/</g, '\\u003c')
  const injected = `<script>window.__PP=${cfg}</script><script>${COMMENT_LAYER_JS}</script>` + (live ? '' : await contractBar(admin, page.lead_id))

  const html: string = page.html
  const idx = html.toLowerCase().lastIndexOf('</body>')
  const out = idx === -1 ? html + injected : html.slice(0, idx) + injected + html.slice(idx)

  return new Response(out, {
    headers: { ...HEADERS, 'Content-Security-Policy': "frame-ancestors 'self'" },
  })
}
