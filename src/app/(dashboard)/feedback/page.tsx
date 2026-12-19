import { createAdminClient } from '@/lib/supabase/admin'
import { PageHeader } from '@/components/layout/PageHeader'
import { FeedbackManager } from '@/components/feedback/FeedbackManager'
import type { FeedbackQuestion, FeedbackSubmission } from '@/components/feedback/types'

const SLUG = 'feedback-2026-2027'

export const dynamic = 'force-dynamic'

export default async function FeedbackPage() {
  const admin = createAdminClient()

  const [{ data: subs }, { data: contentRows }] = await Promise.all([
    admin
      .from('feedback_submissions')
      .select('*')
      .eq('page_slug', SLUG)
      .order('created_at', { ascending: false }),
    admin
      .from('page_content')
      .select('section_key, content')
      .eq('page_slug', SLUG),
  ])

  const submissions = (subs ?? []) as FeedbackSubmission[]

  const content = Object.fromEntries(
    (contentRows ?? []).map((r) => [r.section_key, r.content as Record<string, unknown>])
  )
  const hero = (content.hero ?? {}) as { heading?: string; kicker?: string; subtext?: string }
  const settings = (content.settings ?? {}) as { open?: boolean; closedMessage?: string }
  const thankyou = (content.thankyou ?? {}) as { heading?: string; body?: string }
  const questions = ((content.questions ?? {}) as { items?: FeedbackQuestion[] }).items ?? []

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Feedback"
        title="2026 / 2027"
        titleGold="Feedback"
        description={`${submissions.length} response${submissions.length !== 1 ? 's' : ''}`}
      />
      <FeedbackManager
        submissions={submissions}
        questions={questions}
        hero={hero}
        settings={settings}
        thankyou={thankyou}
      />
    </div>
  )
}
