import { hideMoney } from '@/lib/access/access'
import { redirect } from 'next/navigation'
import { currentAccess } from '@/lib/access/server'
import { TimeClockClient } from '@/components/time-clock/TimeClockClient'
import type { ComponentProps } from 'react'

export default async function TimeClockPage() {
  const auth = await currentAccess()
  if (!auth) redirect('/login')
  const { user, access, db: admin } = auth

  // Last 8 days covers today + this week in any timezone. The browser decides
  // which of these are "today" / "this week" — the server runs in UTC, where
  // midnight is 8pm Eastern. Open shifts are always included, whatever day they
  // started, so a shift left running overnight can still be closed.
  const recentFrom = new Date(Date.now() - 8 * 24 * 3600_000).toISOString()

  const [
    { data: myEntries },
    { data: jobs },
    { data: myUser },
    { data: timePerm },
  ] = await Promise.all([
    // Recent entries for this user, plus any open shift
    admin
      .from('time_entries')
      .select('*, job:jobs(id, name)')
      .eq('user_id', user.id)
      .or(`clock_in.gte.${recentFrom},clock_out.is.null`)
      .order('clock_in', { ascending: false }),

    // Every job — the picker lists active ones and finds the rest by search
    admin
      .from('jobs')
      .select('id, name, job_number, status, client_name')
      .is('deleted_at', null)
      .order('name', { ascending: true }),

    // User profile for name + rate display
    admin
      .from('users')
      .select('id, full_name, hourly_rate, overtime_rate')
      .eq('id', user.id)
      .single(),

    // time_clock module row. Read directly: a missing row means allowed (crew default),
    // which Access cannot tell apart from a row with can_view = false.
    admin
      .from('user_permissions')
      .select('can_view')
      .eq('user_id', user.id)
      .eq('module', 'time_clock')
      .single(),
  ])

  const isAdmin = access.isOffice

  // Access check: allow if admin, or if no row exists (default allow for crew),
  // or if can_view is explicitly true. Block only if row exists AND can_view = false.
  const hasAccess = isAdmin || !timePerm || timePerm.can_view !== false
  if (!hasAccess) redirect('/jobs')

  return (
    <TimeClockClient
      currentUserId={user.id}
      currentUser={myUser ? hideMoney(access, 'person', myUser) : null}
      initialEntries={hideMoney(access, 'shift', (myEntries ?? []) as ComponentProps<typeof TimeClockClient>['initialEntries'])}
      jobs={jobs ?? []}
      isAdmin={isAdmin}
    />
  )
}
