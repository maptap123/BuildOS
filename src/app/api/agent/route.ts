import { createAdminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { loadAccess } from '@/lib/access/server'
import { isJobTrashed } from '@/lib/jobs/trash'
import { authenticateAgentRequest, draftRequestFromParam } from '@/lib/fixer/agentAuth'
import { getTool, unknownToolBody } from '@/lib/fixer/tools'
import { backgroundRefusal } from '@/lib/fixer/requestScope'
import type { BackgroundRequest } from '@/lib/fixer/tools/types'

// The gateway calls back into this route for every tool an estimating turn needs, and
// all of those round-trips run inside the caller's own window. Left unset it ran on the
// platform default, which is shorter than a single comp lookup.
export const maxDuration = 60

/**
 * POST /api/agent
 *
 * Fixer's tool dispatcher. Accepts a structured tool call from the AI agent and runs it
 * with full permission enforcement.
 *
 * Request body:
 *   { tool: string, params: Record<string, unknown> }
 *
 * The tools themselves (names, schemas, who may call them, permission checks) live in
 * one registry: src/lib/fixer/tools/. This route only authenticates, applies the checks
 * that hold for every tool, and runs the one asked for.
 */
export async function POST(request: Request) {
  const admin = createAdminClient()
  const authResult = await authenticateAgentRequest(request, admin)
  if ('response' in authResult) return authResult.response

  const body = await request.json()
  const { tool, params = {} } = body

  // The full Fixer working a Draft with Fixer request names it (agentAuth.draftRequestFromParam):
  // only the service key may, and the call then acts as the person who asked, on that one draft.
  let caller: { user: { id: string }; background?: BackgroundRequest } = authResult
  if (params && typeof params === 'object' && 'draft_request' in params) {
    if ('background' in authResult) return NextResponse.json({ error: 'draft_request is only for the Fixer gateway' }, { status: 403 })
    const draft = await draftRequestFromParam(admin, params.draft_request)
    if ('response' in draft) return draft.response
    delete params.draft_request
    caller = draft
  }
  const { user } = caller

  // Require AI module permission
  const access = await loadAccess(admin, user.id)
  if (!access.can('ai', 'view')) {
    return NextResponse.json({ error: 'AI module access not granted' }, { status: 403 })
  }

  const background = caller.background
  // A leased request may use only its own kind's tools (src/lib/fixer/requestScope.ts).
  const refusal = background ? backgroundRefusal(background, tool, params) : null
  if (refusal) return NextResponse.json({ error: refusal }, { status: 403 })

  if (!tool || typeof tool !== 'string') {
    return NextResponse.json({ error: 'tool name required' }, { status: 400 })
  }

  // A job in the trash is gone as far as Fixer is concerned: no tool may read or
  // change anything on it (one check covers every job-scoped tool).
  if (typeof params.job_id === 'string' && params.job_id && await isJobTrashed(admin, params.job_id)) {
    return NextResponse.json({ error: 'That job is in the trash. Restore it first (Jobs → Trash).' }, { status: 404 })
  }

  const def = getTool(tool)
  if (!def) return NextResponse.json(unknownToolBody(tool), { status: 400 })
  // Background-only tools are deliberately unavailable to session/SMS/service credentials,
  // even if that account has the module access.
  if (!background && !def.scopes.includes('agent')) {
    return NextResponse.json({ error: 'Permission denied for this operation' }, { status: 403 })
  }

  try {
    const result = await def.run({ db: admin, user: { id: user.id }, access, background }, params)
    if ('ok' in result) return NextResponse.json({ ok: true, data: result.data })
    // A refused call shows the tool's parameters, so Fixer fixes the call instead of guessing.
    const help = result.status === 400 ? { expected_params: def.input_schema } : {}
    return NextResponse.json({ error: result.error, ...result.extra, ...help }, { status: result.status })
  } catch (e) {
    const msg = getErrorMessage(e)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  try {
    return JSON.stringify(error)
  } catch {
    return 'Unknown error'
  }
}
