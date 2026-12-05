import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

/**
 * Clears the ADMIN (default-cookie) session, then redirects. Used to heal a
 * stale coach session left in the admin cookie from before the coach app got its
 * own cookie namespace — scope 'local' only clears this cookie and never touches
 * the independent coach (sb-coach) session.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const next = searchParams.get('next') ?? '/login'

  const supabase = await createClient()
  await supabase.auth.signOut({ scope: 'local' })

  return NextResponse.redirect(`${origin}${next}`)
}
