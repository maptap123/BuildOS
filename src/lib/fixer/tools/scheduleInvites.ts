/**
 * Schedule invites: Fixer's SMS conversation with subs
 * ====================================================
 * Used when a sub texts the JDC number. Fixer owns that conversation; these read its
 * context and record what was said back into BuildOS.
 *
 * Every tool here is bound to the phone number that texted in. Knowing an invite_id is
 * not enough — the caller must also present the matching number. Inbound SMS text is
 * untrusted input reaching this agent, so a sub cannot talk Fixer into answering for
 * anyone but themselves.
 */
import { normalizePhone } from '@/lib/twilio/client'
import {
  confirmPageUrl,
  flagForHuman,
  formatDateRange,
  googleCalendarUrl,
  jobAddress,
  loadAssignmentById,
  logMessage,
  recordResponse,
  type AssignmentContext,
} from '@/lib/schedule/assignments'
import { fail, ok, permError, type Admin, type FixerTool, type ToolResult } from './types'

const PHONE = { type: 'string', description: 'The phone number that texted in, any format' }
const INVITE_ID = { type: 'string', description: 'invite_id from list_schedule_invites' }

export const SCHEDULE_INVITE_TOOLS: FixerTool[] = [
  {
    name: 'list_schedule_invites',
    description: 'List the open schedule invites (sent, confirmed or declined) for the phone number that texted in, newest first, each with its appointment facts and the last 10 messages of its thread. Call this first when a sub texts about a schedule. unknown_facts lists things Fixer must never state to a sub; flag those for the project manager instead.',
    input_schema: {
      type: 'object',
      properties: { phone: PHONE },
      required: ['phone'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('schedule', 'view')) return permError()
      const phone = normalizePhone(params.phone as string)
      if (!phone) return fail('A valid phone number is required', 400)

      const { data: rows } = await db
        .from('schedule_assignments')
        .select('id')
        .eq('phone', phone)
        .in('status', ['sent', 'confirmed', 'declined'])
        .order('last_outbound_at', { ascending: false, nullsFirst: false })
        .limit(5)

      const invites = []
      for (const row of rows ?? []) {
        const ctx = await loadAssignmentById(db, row.id)
        if (!ctx) continue

        const { data: msgs } = await db
          .from('schedule_assignment_messages')
          .select('direction, body, created_at')
          .eq('assignment_id', row.id)
          .order('created_at', { ascending: false })
          .limit(10)

        invites.push({
          ...inviteFacts(ctx),
          recent_messages: (msgs ?? []).reverse(),
        })
      }

      return ok({
        invites,
        count: invites.length,
        unknown_facts: [
          'arrival time of day', 'gate or lockbox codes', 'who else is on site',
          'pay, invoicing, or terms', 'who supplies materials', 'parking',
        ],
      })
    },
  },
  {
    name: 'respond_to_schedule_invite',
    description: 'Record the sub\'s answer to a schedule invite: confirmed or declined. Only for the invite sent to from_phone. The project manager is notified. After a confirmation, text the sub calendar_page_url or google_calendar_url from the result.',
    input_schema: {
      type: 'object',
      properties: {
        invite_id: INVITE_ID,
        from_phone: PHONE,
        answer: { type: 'string', enum: ['confirmed', 'declined'] },
        note: { type: 'string', description: 'Anything the sub added, in a sentence' },
      },
      required: ['invite_id', 'from_phone', 'answer'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('schedule', 'edit')) return permError()
      const answer = params.answer === 'confirmed' || params.answer === 'declined'
        ? params.answer
        : null
      if (!answer) return fail('answer must be "confirmed" or "declined"', 400)

      const ctx = await loadInviteForPhone(db, params.invite_id, params.from_phone)
      if (!ctx) return inviteAuthError()
      if (ctx.assignment.status === 'cancelled') return fail('This phase is no longer scheduled', 409)

      const note = typeof params.note === 'string' ? params.note.trim() || null : null
      const updated = await recordResponse(db, ctx, answer, { note, source: 'sms' })

      return ok({
        message: `Recorded ${updated.assignment.contact_name} as ${answer}. The project manager has been notified.`,
        // Text these to the sub after a confirmation.
        calendar_page_url: confirmPageUrl(updated.assignment.token),
        google_calendar_url: googleCalendarUrl(updated),
        ...inviteFacts(updated),
      })
    },
  },
  {
    name: 'log_schedule_invite_message',
    description: 'Add one SMS to the invite\'s thread so the office sees the conversation: the sub\'s text (inbound) or Fixer\'s reply (outbound). Only for the invite sent to from_phone.',
    input_schema: {
      type: 'object',
      properties: {
        invite_id: INVITE_ID,
        from_phone: PHONE,
        direction: { type: 'string', enum: ['inbound', 'outbound'] },
        body: { type: 'string', description: 'The message text' },
      },
      required: ['invite_id', 'from_phone', 'direction', 'body'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('schedule', 'edit')) return permError()
      const direction = params.direction === 'inbound' || params.direction === 'outbound'
        ? params.direction
        : null
      const body = typeof params.body === 'string' ? params.body.trim() : ''
      if (!direction || !body) return fail('direction ("inbound" or "outbound") and body are required', 400)

      const ctx = await loadInviteForPhone(db, params.invite_id, params.from_phone)
      if (!ctx) return inviteAuthError()

      await logMessage(db, {
        assignmentId: ctx.assignment.id,
        direction,
        body,
        fromNumber: direction === 'inbound' ? ctx.assignment.phone : null,
        toNumber: direction === 'outbound' ? ctx.assignment.phone : null,
        // Anything Fixer says on this channel is the agent talking, not BuildOS.
        aiGenerated: direction === 'outbound',
      })

      const now = new Date().toISOString()
      await db
        .from('schedule_assignments')
        .update(direction === 'inbound' ? { last_inbound_at: now } : { last_outbound_at: now })
        .eq('id', ctx.assignment.id)

      return ok({ message: 'Added to the thread the office sees' })
    },
  },
  {
    name: 'flag_schedule_invite',
    description: 'Hand the invite to the project manager when the sub asks something Fixer cannot answer (anything in unknown_facts, a reschedule, a problem). The PM is notified. Only for the invite sent to from_phone.',
    input_schema: {
      type: 'object',
      properties: {
        invite_id: INVITE_ID,
        from_phone: PHONE,
        reason: { type: 'string', description: 'What the sub needs, in a sentence' },
      },
      required: ['invite_id', 'from_phone', 'reason'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('schedule', 'edit')) return permError()
      const reason = typeof params.reason === 'string' ? params.reason.trim() : ''
      if (!reason) return fail('reason required', 400)

      const ctx = await loadInviteForPhone(db, params.invite_id, params.from_phone)
      if (!ctx) return inviteAuthError()

      await flagForHuman(db, ctx, reason)
      return ok({
        message: `Flagged for the project manager, who has been notified. Tell ${ctx.assignment.contact_name} someone will follow up.`,
      })
    },
  },
]

/**
 * Loads a schedule invite only if the given phone number is the one it was sent
 * to. This is the authorization boundary for the invite tools: the sub's own
 * text is what reaches the agent, so possession of an invite_id must never be
 * enough on its own to answer for someone else.
 */
async function loadInviteForPhone(
  db: Admin,
  inviteId: unknown,
  fromPhone: unknown
): Promise<AssignmentContext | null> {
  if (typeof inviteId !== 'string' || !inviteId) return null
  const phone = normalizePhone(fromPhone as string)
  if (!phone) return null

  const ctx = await loadAssignmentById(db, inviteId)
  if (!ctx || ctx.assignment.phone !== phone) return null
  return ctx
}

function inviteAuthError(): ToolResult {
  return fail('No schedule invite matches that invite_id and phone number.', 403)
}

/** The appointment facts Fixer is allowed to state to a sub. */
function inviteFacts(ctx: AssignmentContext) {
  return {
    invite_id: ctx.assignment.id,
    contact_name: ctx.assignment.contact_name,
    status: ctx.assignment.status,
    work: ctx.item.title,
    trade: ctx.item.trade,
    dates: formatDateRange(ctx.item.start_date, ctx.item.end_date),
    start_date: ctx.item.start_date,
    end_date: ctx.item.end_date,
    job: `${ctx.job.job_number} - ${ctx.job.name}`,
    site_address: jobAddress(ctx.job),
    scope_notes: ctx.item.description,
  }
}
