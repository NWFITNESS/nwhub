import { createAdminClient } from '@/lib/supabase/admin'
import { VotesClient, type Vote } from './VotesClient'

export const dynamic = 'force-dynamic'

export default async function MemberOfTheYearPage() {
  const admin = createAdminClient()
  const { data } = await admin
    .from('member_of_the_year_votes')
    .select('id, nominee_name, reasoning, award_year, created_at')
    .order('created_at', { ascending: false })

  return <VotesClient votes={(data ?? []) as Vote[]} />
}
