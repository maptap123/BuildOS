import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const path = request.nextUrl.pathname

  // "Office, no delete" users (admin.can_manage without admin.can_delete) may
  // not delete anything. Blocking every API DELETE here covers the handlers that
  // only check for admin. Push unsubscribe and public token routes stay open.
  if (
    user && request.method === 'DELETE' && path.startsWith('/api/') &&
    !path.startsWith('/api/push') && !path.startsWith('/api/public/')
  ) {
    const { data: adminPerm } = await supabase
      .from('user_permissions')
      .select('can_manage, can_delete')
      .eq('user_id', user.id)
      .eq('module', 'admin')
      .maybeSingle()
    if (adminPerm?.can_manage && !adminPerm.can_delete) {
      return NextResponse.json({ error: 'Your account can’t delete things. Ask August, Lisa or Evelyn.' }, { status: 403 })
    }
  }

  const isAuthRoute   = path.startsWith('/login')
  const isApiRoute    = path.startsWith('/api/')
  const isPublicRoute =
    path.startsWith('/co/') ||
    path.startsWith('/proposals/') ||
    path.startsWith('/p/') || // customer proposal pages (token-authenticated)
    path.startsWith('/c/') || // Customer Pages: the Homeowner's one link (token-authenticated)
    path.startsWith('/appt/') ||
    path.startsWith('/selections/') ||
    path.startsWith('/auth/') ||
    path === '/sw.js' || // browsers re-fetch the service worker without a page session
    path === '/welcome'

  // API routes handle their own 401 — don't redirect them to /login
  // /co/*, /proposals/*, and /appt/* are public (token-authenticated pages: client
  // approvals, and the schedule confirmation link Fixer texts to subs) —
  // found broken 2026-08-19: /proposals/ was missing here, so every homeowner clicking
  // a proposal link got redirected to /login instead of seeing their proposal. The
  // entire estimate → proposal → accept → job path was unreachable by real clients.
  //
  // /auth/* and /welcome carry the invited user before they have a session — bouncing
  // them to /login would also drop the URL fragment Supabase's own mailer returns the
  // session in, since a fragment is never sent to the server.
  if (!user && !isAuthRoute && !isApiRoute && !isPublicRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  if (user && isAuthRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/jobs'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}
