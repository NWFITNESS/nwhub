import { createBrowserClient } from '@supabase/ssr'
import { COACH_COOKIE_NAME, COACH_COOKIE_MAX_AGE } from './coach-cookie'

/**
 * Browser Supabase client for the coach PWA. Scoped to its own cookie name so
 * the coach session is independent of the NWHub admin session on the same domain.
 */
export function createCoachClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookieOptions: { name: COACH_COOKIE_NAME, maxAge: COACH_COOKIE_MAX_AGE } }
  )
}
