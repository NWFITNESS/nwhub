import { mc, emailHash } from '@/lib/mailchimp'

export interface SubscriberForSync {
  email: string
  first_name?: string | null
  last_name?: string | null
  tags?: string[] | null
}

export interface MailchimpSyncResult {
  synced: number
  failed: number
}

/**
 * Upsert subscribers into a Mailchimp audience (idempotent PUT per member) and
 * apply their tags. Processes in chunks of 10. Never throws — returns counts so
 * callers can fold the result into their own stats without aborting on failure.
 *
 * Uses `status_if_new` only (no forced `status`): new contacts are added as
 * subscribed, but anyone who previously unsubscribed/cleaned is left untouched —
 * we never silently resubscribe an opt-out.
 */
export async function syncSubscribersToMailchimp(
  apiKey: string,
  audienceId: string,
  subs: SubscriberForSync[],
): Promise<MailchimpSyncResult> {
  const result: MailchimpSyncResult = { synced: 0, failed: 0 }

  for (let i = 0; i < subs.length; i += 10) {
    const chunk = subs.slice(i, i + 10)
    const settled = await Promise.allSettled(
      chunk.map((sub) => {
        // Convert tags to Mailchimp tags format
        const mcTags = (sub.tags ?? []).map((t) => ({ name: t, status: 'active' }))

        return mc(apiKey, `/lists/${audienceId}/members/${emailHash(sub.email)}`, {
          method: 'PUT',
          body: {
            email_address: sub.email,
            status_if_new: 'subscribed',
            merge_fields: {
              FNAME: sub.first_name ?? '',
              LNAME: sub.last_name ?? '',
            },
          },
        }).then(async (r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`)
          // Tags are a separate Mailchimp endpoint
          if (mcTags.length) {
            await mc(apiKey, `/lists/${audienceId}/members/${emailHash(sub.email)}/tags`, {
              method: 'POST',
              body: { tags: mcTags },
            })
          }
          return r
        })
      })
    )
    for (const r of settled) {
      if (r.status === 'fulfilled') result.synced++
      else result.failed++
    }
  }

  return result
}
