'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { revalidatePath } from 'next/cache'
import type { FeedbackForm, FeedbackQuestion } from './types'

const VALID_STATUS = ['new', 'read', 'actioned', 'archived'] as const
type SubmissionStatus = (typeof VALID_STATUS)[number]

/**
 * Ask the public website (northernwarrior-v2) to revalidate a feedback form's
 * ISR page so edits/status changes appear instantly. Fire-and-forget.
 */
async function revalidateWebsite(slug: string) {
  const base = process.env.WEBSITE_URL
  const secret = process.env.REVALIDATE_SECRET
  if (!base || !secret) return
  try {
    await fetch(`${base.replace(/\/$/, '')}/api/revalidate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, paths: [`/feedback/${slug}`] }),
      cache: 'no-store',
    })
  } catch {
    // Network error reaching the site — the page still updates within 5 min.
  }
}

function slugify(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

/** Create a new (closed/draft) feedback form and return it. */
export async function createFeedbackFormAction(input: { title: string; slug?: string }): Promise<FeedbackForm> {
  const admin = createAdminClient()
  const title = input.title.trim() || 'Untitled feedback'
  const slug = slugify(input.slug?.trim() || title) || `feedback-${Date.now()}`

  const { data, error } = await admin
    .from('feedback_forms')
    .insert({
      slug,
      title,
      status: 'closed',
      hero: { kicker: 'Feedback', heading: title, subtext: '' },
      settings: { closedMessage: 'This feedback form is currently closed. Thanks for your interest!' },
      questions: { items: [] },
      thankyou: { heading: 'Thank you!', body: 'Your feedback has been received and will be read by the team.' },
    })
    .select('*')
    .single()

  if (error) {
    if (error.code === '23505') throw new Error('A feedback form with that URL slug already exists.')
    throw error
  }
  revalidatePath('/feedback')
  return data as FeedbackForm
}

/** Save a form's definition (title, copy, questions). Publishes to the website. */
export async function saveFeedbackFormAction(
  id: string,
  patch: {
    title?: string
    hero?: Record<string, unknown>
    settings?: Record<string, unknown>
    questions?: { items: FeedbackQuestion[] }
    thankyou?: Record<string, unknown>
  }
) {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('feedback_forms')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('slug')
    .single()
  if (error) throw error
  revalidatePath('/feedback')
  if (data?.slug) await revalidateWebsite(data.slug)
}

/** Toggle a form open/closed (the on/off switch). Publishes to the website. */
export async function setFeedbackFormStatusAction(id: string, status: 'open' | 'closed') {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('feedback_forms')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('slug')
    .single()
  if (error) throw error
  revalidatePath('/feedback')
  if (data?.slug) await revalidateWebsite(data.slug)
}

/** Delete a form. Its responses are kept for the record. */
export async function deleteFeedbackFormAction(id: string) {
  const admin = createAdminClient()
  const { data } = await admin.from('feedback_forms').select('slug').eq('id', id).single()
  const { error } = await admin.from('feedback_forms').delete().eq('id', id)
  if (error) throw error
  revalidatePath('/feedback')
  if (data?.slug) await revalidateWebsite(data.slug)
}

/** Update the triage status of a single submission. */
export async function updateFeedbackStatusAction(id: string, status: SubmissionStatus) {
  if (!VALID_STATUS.includes(status)) throw new Error('Invalid status')
  const admin = createAdminClient()
  const { error } = await admin.from('feedback_submissions').update({ status }).eq('id', id)
  if (error) throw error
  revalidatePath('/feedback')
}
