import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { createClient } from '@/lib/supabase/server'
import type { createAdminClient } from '@/lib/supabase/admin'
import { canUseBackground, UUID } from '@/lib/fixer/background'
import type { BackgroundRequest } from '@/lib/fixer/tools/types'

/**
 * Who is calling /api/agent. Three ways in:
 * - `Bearer fixer.<request id>.<lease>`: the background worker, holding a live lease on one
 *   fixer_requests row (an Estimate Builder request, or Draft with Fixer: returned as `background`).
 * - `Bearer <HERMES_JDC_API_KEY>`: the gateway's shared service key (SMS, floating panel),
 *   acting as HERMES_JDC_USER_ID.
 * - A browser session: always refused; browser research goes through the scoped queue.
 */
export async function authenticateAgentRequest(
  request: Request,
  admin: ReturnType<typeof createAdminClient>
) {
  const configuredKey = process.env.HERMES_JDC_API_KEY
  const authHeader = request.headers.get('authorization')
  const bearerToken = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1]

  if (bearerToken?.startsWith('fixer.')) {
    const [, id, lease] = bearerToken.split('.')
    const job = await leasedRequest(admin, id, lease)
    if ('response' in job) return job
    return { user: { id: job.request.user_id }, background: job.request }
  }

  if (configuredKey && bearerToken && safeTokenEqual(bearerToken, configuredKey)) {
    const fixerUserId = process.env.HERMES_JDC_USER_ID
    if (!fixerUserId) {
      return {
        response: NextResponse.json(
          { error: 'Fixer service user is not configured' },
          { status: 500 }
        ),
      }
    }

    const { data: user, error } = await admin
      .from('users')
      .select('id, email, full_name, is_active')
      .eq('id', fixerUserId)
      .single()

    if (error || !user?.is_active) {
      return {
        response: NextResponse.json(
          { error: 'Fixer service user is invalid or inactive' },
          { status: 403 }
        ),
      }
    }

    return { user }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }
  // Browser research must use the request-scoped employee queue, never broad tools.
  return { response: NextResponse.json({ error: 'Use a scoped Fixer request; direct browser tool access is disabled' }, { status: 403 }) }
}

/** A running fixer_requests row held by this lease, or why not. */
async function leasedRequest(admin: ReturnType<typeof createAdminClient>, id: string | undefined, lease: string | undefined)
  : Promise<{ response: NextResponse } | { request: BackgroundRequest }> {
  if (!UUID.test(id ?? '') || !UUID.test(lease ?? '')) {
    return { response: NextResponse.json({ error: 'Invalid request credential' }, { status: 401 }) }
  }
  const { data: job } = await admin.from('fixer_requests').select('id,user_id,estimate_id,lease_token,kind,proposal_page_id')
    .eq('id', id!).eq('lease_token', lease!).eq('status', 'running')
    .gt('lease_until', new Date().toISOString()).gt('deadline', new Date().toISOString()).maybeSingle()
  if (!job || !await canUseBackground(admin, job.user_id)) {
    return { response: NextResponse.json({ error: 'Request expired or access revoked' }, { status: 403 }) }
  }
  return { request: job }
}

/**
 * Draft with Fixer runs on the full Fixer (the gateway, with all its skills), which calls in with
 * the shared service key. The draft's own tools need to know which draft: the prompt hands Fixer
 * `draft_request: "<request id>.<lease>"`, valid only while that draft is running. A call that
 * carries it acts as the person who asked, scoped to that one draft (requestScope.ts).
 */
export async function draftRequestFromParam(admin: ReturnType<typeof createAdminClient>, value: unknown)
  : Promise<{ response: NextResponse } | { user: { id: string }; background: BackgroundRequest }> {
  if (typeof value !== 'string') return { response: NextResponse.json({ error: 'draft_request must be the value from the draft prompt' }, { status: 400 }) }
  const [id, lease] = value.trim().split('.')
  const job = await leasedRequest(admin, id, lease)
  if ('response' in job) return job
  if (job.request.kind !== 'proposal_draft') {
    return { response: NextResponse.json({ error: 'That is not a Draft with Fixer request' }, { status: 403 }) }
  }
  return { user: { id: job.request.user_id }, background: job.request }
}

function safeTokenEqual(value: string, expected: string) {
  const valueBuffer = Buffer.from(value)
  const expectedBuffer = Buffer.from(expected)
  return valueBuffer.length === expectedBuffer.length && timingSafeEqual(valueBuffer, expectedBuffer)
}
