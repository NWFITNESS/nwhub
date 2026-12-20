import { createAdminClient } from '@/lib/supabase/admin'
import { PageHeader } from '@/components/layout/PageHeader'
import { FeedbackHub } from '@/components/feedback/FeedbackHub'
import type { FeedbackForm, FeedbackSubmission } from '@/components/feedback/types'

export const dynamic = 'force-dynamic'

export default async function FeedbackPage() {
  const admin = createAdminClient()

  const [{ data: forms }, { data: subs }] = await Promise.all([
    admin.from('feedback_forms').select('*').order('created_at', { ascending: true }),
    admin.from('feedback_submissions').select('*').order('created_at', { ascending: false }),
  ])

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Feedback"
        title="Feedback"
        titleGold="Hub"
        description="Create questionnaires, publish them to the website, and review the responses."
      />
      <FeedbackHub
        forms={(forms ?? []) as FeedbackForm[]}
        submissions={(subs ?? []) as FeedbackSubmission[]}
      />
    </div>
  )
}
