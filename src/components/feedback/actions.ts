'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { revalidatePath } from 'next/cache'

const SLUG = 'feedback-2026-2027'
const VALID_STATUS = ['new', 'read', 'actioned', 'archived'] as const
type FeedbackStatus = (typeof VALID_STATUS)[number]

/**
 * Ask the public website (northernwarrior-v2) to revalidate its ISR page for the
 * feedback slug so questionnaire edits appear instantly. Fire-and-forget — a
 * failed/unconfigured revalidation must never block the save (5-min ISR covers it).
 * Mirrors revalidateWebsite() in content/[...slug]/actions.ts.
 */
async function revalidateWebsite(slug: string) {
  const base = process.env.WEBSITE_URL
  const secret = process.env.REVALIDATE_SECRET
  if (!base || !secret) return
  try {
    await fetch(`${base.replace(/\/$/, '')}/api/revalidate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, slug }),
      cache: 'no-store',
    })
  } catch {
    // Network error reaching the site — the page still updates within 5 min.
  }
}

/** Update the triage status of a single feedback submission. */
export async function updateFeedbackStatusAction(id: string, status: FeedbackStatus) {
  if (!VALID_STATUS.includes(status)) throw new Error('Invalid status')
  const admin = createAdminClient()
  const { error } = await admin
    .from('feedback_submissions')
    .update({ status })
    .eq('id', id)
  if (error) throw error
  revalidatePath('/feedback')
}

/**
 * Save the questionnaire definition (hero / settings / questions / thankyou)
 * straight to live content, then revalidate the public site. Upserts into
 * page_content exactly like the main CMS editor (saveAndPublishAction).
 */
export async function saveFeedbackQuestionnaireAction(
  sections: Record<string, Record<string, unknown>>
) {
  const admin = createAdminClient()
  await Promise.all(
    Object.entries(sections).map(([section_key, content]) =>
      admin.from('page_content').upsert(
        {
          page_slug: SLUG,
          section_key,
          content,
          draft_content: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'page_slug,section_key' }
      )
    )
  )
  revalidatePath('/feedback')
  await revalidateWebsite(SLUG)
}
