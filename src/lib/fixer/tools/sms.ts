/**
 * Who may text Fixer
 * ==================
 * Replaces a fixed allowlist. Unknown numbers are let in but held to the schedule-invite
 * tools until August approves them; an approval sticks so he is asked once per number,
 * never again. Call check_sms_sender on every inbound text before doing anything else.
 */
import { normalizePhone } from '@/lib/twilio/client'
import { loadAccess } from '@/lib/access/server'
import { fail, ok, permError, type Admin, type FixerTool } from './types'

export const SMS_TOOLS: FixerTool[] = [
  {
    name: 'check_sms_sender',
    description: 'Call on EVERY inbound text before doing anything else. Says who the number is and how much Fixer may do for them. tier: crew (a BuildOS user: act with their own permissions), allowed (approved by an admin: full access), invite (has an open schedule invite: schedule-invite tools only), unknown (no access: when ask_owner is true, text approval_prompt to August and wait), blocked (ignore them).',
    input_schema: {
      type: 'object',
      properties: {
        phone: { type: 'string', description: 'The number that texted in, any format' },
        message: { type: 'string', description: 'The text they sent, so the approval prompt can quote it' },
      },
      required: ['phone'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('ai', 'view')) return permError()
      const phone = normalizePhone(params.phone as string)
      if (!phone) return fail('A valid phone number is required', 400)

      const message = typeof params.message === 'string' ? params.message.trim() : ''
      const { data: existing } = await db
        .from('sms_senders')
        .select('*')
        .eq('phone', phone)
        .maybeSingle()

      // A block is absolute — it outranks even an open invite.
      if (existing?.status === 'blocked') {
        await touchSender(db, phone, message)
        return ok({ tier: 'blocked', phone, access: 'none', ask_owner: false })
      }

      // 1. One of the crew: Fixer acts with that person's own permissions.
      const { data: crew } = await db
        .from('users')
        .select('id, full_name, email')
        .eq('phone', phone)
        .eq('is_active', true)
        .maybeSingle()

      if (crew) {
        await db.from('sms_senders').upsert(
          {
            phone,
            status: 'allowed',
            label: crew.full_name || crew.email,
            resolved_user_id: crew.id,
            last_seen_at: new Date().toISOString(),
          },
          { onConflict: 'phone' }
        )
        return ok({
          tier: 'crew', phone, access: 'full', ask_owner: false,
          user: { id: crew.id, full_name: crew.full_name || crew.email },
        })
      }

      // 2. Already approved by August.
      if (existing?.status === 'allowed') {
        await touchSender(db, phone, message)
        return ok({ tier: 'allowed', phone, access: 'full', label: existing.label, ask_owner: false })
      }

      // 3. Has an open schedule invite — the confirmation conversation only.
      const { data: invites } = await db
        .from('schedule_assignments')
        .select('id, contact_name')
        .eq('phone', phone)
        .in('status', ['sent', 'confirmed', 'declined'])
        .limit(5)

      if (invites && invites.length > 0) {
        await touchSender(db, phone, message, invites[0].contact_name)
        return ok({
          tier: 'invite', phone, access: 'schedule_invite_only',
          label: invites[0].contact_name, open_invites: invites.length, ask_owner: false,
        })
      }

      // 4. Nobody we know. Hold them and ask.
      const guess = await guessSenderName(db, phone)
      await touchSender(db, phone, message, guess)

      return ok({
        tier: 'unknown', phone, access: 'none', label: guess, ask_owner: true,
        approval_prompt:
          `New number texting JDC: ${phone}${guess ? ` (looks like ${guess})` : ''}. ` +
          `They said: "${message.slice(0, 120)}". Reply ALLOW to let them talk to me from now on, or BLOCK to ignore them.`,
      })
    },
  },
  {
    name: 'approve_sms_sender',
    description: 'Record an admin\'s ALLOW or BLOCK reply for a number that texted in. decided_by_phone is the number the reply came from; it must belong to an active BuildOS office admin. The decision sticks: that number is never asked about again.',
    input_schema: {
      type: 'object',
      properties: {
        phone: { type: 'string', description: 'The number being approved or blocked' },
        decided_by_phone: { type: 'string', description: 'The number the ALLOW/BLOCK reply came from' },
        allow: { type: 'boolean', description: 'true for ALLOW, false for BLOCK' },
        note: { type: 'string', description: 'Anything the admin added' },
      },
      required: ['phone', 'decided_by_phone', 'allow'],
    },
    scopes: ['agent'],
    async run({ db, access }, params) {
      if (!access.can('ai', 'view')) return permError()
      const phone = normalizePhone(params.phone as string)
      const deciderPhone = normalizePhone(params.decided_by_phone as string)
      if (!phone || !deciderPhone) return fail('phone and decided_by_phone are required', 400)
      if (typeof params.allow !== 'boolean') return fail('allow must be true or false', 400)

      // Only someone who can administer BuildOS may open the gate, and only
      // from their own number — the decision arrives as an SMS, so the phone
      // is the whole proof of who sent it.
      const { data: decider } = await db
        .from('users')
        .select('id, full_name')
        .eq('phone', deciderPhone)
        .eq('is_active', true)
        .maybeSingle()

      const canDecide = decider ? (await loadAccess(db, decider.id)).isOffice : false

      if (!decider || !canDecide) {
        return fail('That number is not allowed to approve senders. It must belong to a BuildOS admin.', 403)
      }

      const { data: updated, error } = await db
        .from('sms_senders')
        .update({
          status: params.allow ? 'allowed' : 'blocked',
          approved_by: decider.id,
          approved_at: new Date().toISOString(),
          decided_note: typeof params.note === 'string' ? params.note.trim() || null : null,
        })
        .eq('phone', phone)
        .select('phone, status, label')
        .maybeSingle()

      if (error) throw error
      if (!updated) return fail('That number has not texted in.', 404)

      return ok({
        ...updated,
        message: params.allow
          ? `${updated.label ?? phone} can talk to Fixer from now on. You won't be asked again.`
          : `${updated.label ?? phone} is blocked and will be ignored.`,
      })
    },
  },
  {
    name: 'list_pending_sms_senders',
    description: 'List up to 25 numbers that texted in and are still waiting on an ALLOW/BLOCK decision, most recent first. has_open_invite means a sub already being handled through a schedule invite.',
    input_schema: { type: 'object', properties: {} },
    scopes: ['agent'],
    async run({ db, access }) {
      if (!access.can('ai', 'view')) return permError()
      const { data } = await db
        .from('sms_senders')
        .select('phone, label, first_message, first_seen_at, last_seen_at, message_count')
        .eq('status', 'pending')
        .order('last_seen_at', { ascending: false })
        .limit(25)

      // A sub with an open invite is already being handled — say so, rather
      // than presenting them as somebody waiting on a decision.
      const phones = (data ?? []).map(row => row.phone)
      const { data: invited } = phones.length
        ? await db
            .from('schedule_assignments')
            .select('phone')
            .in('phone', phones)
            .in('status', ['sent', 'confirmed', 'declined'])
        : { data: [] }
      const invitedPhones = new Set((invited ?? []).map(row => row.phone))

      return ok({
        pending: (data ?? []).map(row => ({
          ...row,
          has_open_invite: invitedPhones.has(row.phone),
        })),
        count: data?.length ?? 0,
      })
    },
  },
]

/** Records that a number texted in, without changing whether it's allowed. */
async function touchSender(
  db: Admin,
  phone: string,
  message: string,
  label?: string | null
): Promise<void> {
  const { data: existing } = await db
    .from('sms_senders')
    .select('id, message_count, first_message, label')
    .eq('phone', phone)
    .maybeSingle()

  if (existing) {
    await db
      .from('sms_senders')
      .update({
        last_seen_at: new Date().toISOString(),
        message_count: existing.message_count + 1,
        label: existing.label ?? label ?? null,
      })
      .eq('id', existing.id)
    return
  }

  await db.from('sms_senders').insert({
    phone,
    status: 'pending',
    label: label ?? null,
    first_message: message || null,
  })
}

/**
 * Best-effort name for an unrecognised number, so the approval question says
 * "looks like Bob's Plumbing" instead of just a bare number. Matched on the
 * last 7 digits because stored numbers are hand-entered in mixed formats.
 */
async function guessSenderName(db: Admin, phone: string): Promise<string | null> {
  const tail = phone.replace(/\D/g, '').slice(-7)
  if (tail.length < 7) return null

  const { data: vendor } = await db
    .from('vendors')
    .select('name, contact_name')
    .ilike('phone', `%${tail}%`)
    .limit(1)
    .maybeSingle()
  if (vendor) return vendor.contact_name || vendor.name

  const { data: contact } = await db
    .from('contacts')
    .select('full_name')
    .ilike('phone', `%${tail}%`)
    .limit(1)
    .maybeSingle()
  return contact?.full_name ?? null
}
