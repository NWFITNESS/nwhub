// The coach PWA uses its OWN Supabase session cookie, distinct from the NWHub
// admin session, so both apps can be signed in independently on the same domain.
// Being logged into one never signs you out of — or redirects you into — the other.
export const COACH_COOKIE_NAME = 'sb-coach'

// ~30-day rolling sessions, matching the admin app.
export const COACH_COOKIE_MAX_AGE = 60 * 60 * 24 * 30
