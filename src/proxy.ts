import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { COACH_COOKIE_NAME, COACH_COOKIE_MAX_AGE } from '@/lib/supabase/coach-cookie'

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  // Shared cookie handler: the admin and coach Supabase clients each refresh
  // their OWN (differently-named) session cookie, and we accumulate writes from
  // both so a single response carries every refreshed cookie — rebuilding the
  // response per setAll would otherwise drop the other client's cookies.
  const pending = new Map<string, { name: string; value: string; options: Record<string, unknown> }>()
  const sharedCookies = {
    getAll() {
      return request.cookies.getAll()
    },
    setAll(cookiesToSet: { name: string; value: string; options: Record<string, unknown> }[]) {
      cookiesToSet.forEach(({ name, value, options }) => {
        request.cookies.set(name, value)
        pending.set(name, { name, value, options })
      })
      supabaseResponse = NextResponse.next({ request })
      for (const c of pending.values()) supabaseResponse.cookies.set(c.name, c.value, c.options)
    },
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { maxAge: 60 * 60 * 24 * 30 },  // ~30-day rolling sessions
      cookies: sharedCookies,
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // Keep the independent coach session alive (refresh-token rotation) whenever one
  // exists — on any route, so it survives even while the admin app is in use.
  const hasCoachSession = request.cookies.getAll().some((c) => c.name.startsWith(COACH_COOKIE_NAME))
  if (hasCoachSession) {
    const coachSupabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookieOptions: { name: COACH_COOKIE_NAME, maxAge: COACH_COOKIE_MAX_AGE },
        cookies: sharedCookies,
      }
    )
    await coachSupabase.auth.getUser()
  }

  const { pathname } = request.nextUrl
  const isLoginPage = pathname === '/login'

  // Auth pages — no session required
  const isAuthPage =
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    pathname.startsWith('/auth/')

  // Public blog pages — no auth required
  const isPublicBlog =
    pathname === '/blog' ||
    (pathname.startsWith('/blog/') && !pathname.startsWith('/blog/manage'))

  // Coach app — self-authenticating (magic link); renders its own login when
  // logged out, so it must NOT be bounced to the admin /login page. The PWA
  // manifest is fetched by the browser while logged out, so it must stay public
  // too — otherwise it 307s to /login, the browser discards it, and falls back
  // to the admin manifest (installs the wrong app).
  const isCoachApp =
    pathname === '/coach' ||
    pathname.startsWith('/coach/') ||
    pathname === '/coach.webmanifest'

  // Vercel cron / internal routes — protected by CRON_SECRET header, no session needed
  const cronSecret = process.env.CRON_SECRET
  const isCronRequest =
    (pathname === '/api/digest/send' || pathname === '/api/inbox/process' || pathname === '/api/coach-rota/reminders/send') &&
    cronSecret &&
    request.headers.get('authorization') === `Bearer ${cronSecret}`

  // Public API routes — no auth required
  const isPublicApi =
    pathname === '/api/chat' ||
    pathname.startsWith('/api/chat/') ||
    pathname === '/api/analytics/track' ||   // public tracking beacon from public website
    pathname === '/api/email/unsubscribe' || // token-based unsubscribe, no session needed
    pathname === '/api/gcal/connect' ||      // OAuth initiation — browser redirect, no body
    pathname === '/api/gcal/callback' ||     // OAuth callback from Google — no session cookie sent back
    pathname === '/api/gmail/webhook' ||     // Google push notification (validated separately)
    pathname.startsWith('/api/webhooks/') || // external inbound webhooks (e.g. WodBoard)
    pathname === '/api/branding/schedule/process' || // cron job (uses CRON_SECRET)
    !!isCronRequest                          // internal cron routes with valid secret

  if (!user && !isLoginPage && !isAuthPage && !isPublicBlog && !isPublicApi && !isCoachApp) {
    // API consumers must receive 401 JSON — never redirect them to /login
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  if (user && isLoginPage) {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4)$).*)'],
}
