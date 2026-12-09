import type { Json } from '@/types/database'
import { fail, ok, type FixerTool } from './types'

/**
 * Sends the person to a page in the app. Stores the destination as
 * hermes_user_context.preferences.pending_nav; lib/hermes/agent.ts picks it up and
 * clears it after the reply.
 */
export const NAVIGATION_TOOLS: FixerTool[] = [
  {
    name: 'navigate_to',
    description: 'Navigate the user to a specific page in the JDC app. Use this when the user says "show me", "take me to", "go to", or "open" a section. First look up the job ID if needed, then call this. Valid routes: /jobs, /jobs/{job_id}, /jobs/{job_id}/budget, /jobs/{job_id}/schedule, /jobs/{job_id}/tasks, /jobs/{job_id}/logs, /jobs/{job_id}/estimates, /finance, /leads, /time-clock',
    input_schema: {
      type: 'object',
      properties: {
        url:   { type: 'string', description: 'The app route to navigate to.' },
        label: { type: 'string', description: 'Short description of the destination shown to the user, e.g. "daily logs for Ryan Porch"' },
      },
      required: ['url'],
    },
    scopes: ['agent'],
    async run({ db, user }, params) {
      const url = String(params.url ?? '').trim()
      const label = String(params.label ?? '').trim() || undefined
      if (!url) return fail('url required', 400)
      const { data: ctx } = await db
        .from('hermes_user_context')
        .select('preferences')
        .eq('user_id', user.id)
        .single()
      const existing = (ctx?.preferences as Record<string, unknown>) ?? {}
      await db.from('hermes_user_context').upsert({
        user_id: user.id,
        preferences: { ...existing, pending_nav: { url, label } } as NonNullable<Json>,
        updated_at: new Date().toISOString(),
      })
      return ok({ navigating: true, url, label })
    },
  },
]
