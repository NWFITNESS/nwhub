import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { COACH_COOKIE_NAME, COACH_COOKIE_MAX_AGE } from './coach-cookie'

/**
 * Server Supabase client for the coach PWA. Reads/writes the coach-scoped cookie
 * (see coach-cookie.ts) so the coach session stays independent of the admin one.
 */
export async function createCoachServerClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { name: COACH_COOKIE_NAME, maxAge: COACH_COOKIE_MAX_AGE },
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Called from a Server Component — safe to ignore
          }
        },
      },
    }
  )
}
