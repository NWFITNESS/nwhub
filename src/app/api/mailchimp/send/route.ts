import { NextRequest, NextResponse } from 'next/server'

// Normalise merge tags — convert {{first_name}} style to Mailchimp *|FNAME|* style
function normaliseMergeTags(html: string): string {
  return html
    .replace(/\{\{first_name\}\}/gi, '*|FNAME|*')
    .replace(/\{\{last_name\}\}/gi,  '*|LNAME|*')
    .replace(/\{\{email\}\}/gi,      '*|EMAIL|*')
}
import { createAdminClient } from '@/lib/supabase/admin'
import { mc, resolveApiKey } from '@/lib/mailchimp'
import { requireAuth } from '@/lib/auth-guard'
import { rateLimit, peekRateLimit, getClientIp } from '@/lib/rate-limit'
import type { MailchimpSettings } from '@/lib/types'

// Mailchimp's generic "not ready to send" detail hides the real reason. Pull the
// send-checklist and surface the specific failing items so the user knows what to fix.
async function explainSendFailure(
  api_key: string,
  campaignId: string,
  fallback: string
): Promise<string> {
  try {
    const res = await mc(api_key, `/campaigns/${campaignId}/send-checklist`, { method: 'GET' })
    if (!res.ok) return fallback
    const checklist = await res.json()
    const problems = (checklist.items ?? [])
      .filter((i: { type: string }) => i.type === 'error' || i.type === 'warning')
      .map((i: { heading?: string; details?: string }) =>
        [i.heading, i.details].filter(Boolean).join(': ')
      )
      .filter(Boolean)
    return problems.length ? problems.join(' • ') : fallback
  } catch {
    return fallback
  }
}

export async function POST(req: NextRequest) {
  const unauth = await requireAuth()
  if (unauth) return unauth

  // Abuse guard for an authenticated internal admin tool: 20 successful sends/hr.
  // Peek here (no consume) so attempts Mailchimp later rejects — e.g. send-checklist
  // failures — don't burn quota; we only consume after a successful handoff below.
  const ip = getClientIp(req)
  const rlKey = `mailchimp-send:${ip}`
  if (!(await peekRateLimit(rlKey, 20, 60 * 60 * 1000))) {
    return NextResponse.json({ error: 'Too many requests — try again in a little while' }, { status: 429 })
  }
  const supabase = createAdminClient()
  const { data: settingsData } = await supabase
    .from('global_settings')
    .select('value')
    .eq('key', 'mailchimp_settings')
    .single()

  const settings = (settingsData?.value ?? {}) as Partial<MailchimpSettings>
  const api_key = resolveApiKey(settings.api_key)
  const { audience_id, from_name, reply_to } = settings

  if (!api_key || !audience_id) {
    return NextResponse.json({ error: 'Mailchimp not configured' }, { status: 400 })
  }

  const body = await req.json()
  const { subject, title, html, campaign_id: existingCampaignId, scheduled_time } = body

  let campaignId = existingCampaignId as string | undefined

  if (!campaignId) {
    const createRes = await mc(api_key, '/campaigns', {
      method: 'POST',
      body: {
        type: 'regular',
        recipients: { list_id: audience_id },
        settings: {
          subject_line: subject,
          title: title || subject,
          from_name: from_name || 'Northern Warrior',
          reply_to: reply_to || '',
        },
      },
    })
    if (!createRes.ok) {
      const err = await createRes.json().catch(() => ({}))
      return NextResponse.json({ error: err.detail ?? 'Failed to create campaign' }, { status: createRes.status })
    }
    const campaign = await createRes.json()
    campaignId = campaign.id as string

    const contentRes = await mc(api_key, `/campaigns/${campaignId}/content`, {
      method: 'PUT',
      body: { html: normaliseMergeTags(html) },
    })
    if (!contentRes.ok) {
      const err = await contentRes.json().catch(() => ({}))
      return NextResponse.json(
        { error: err.detail ?? 'Failed to set campaign content', campaign_id: campaignId },
        { status: contentRes.status }
      )
    }
  }

  if (scheduled_time) {
    const scheduleRes = await mc(api_key, `/campaigns/${campaignId}/actions/schedule`, {
      method: 'POST',
      body: { schedule_time: scheduled_time },
    })
    if (!scheduleRes.ok) {
      const err = await scheduleRes.json().catch(() => ({}))
      const detail = await explainSendFailure(api_key, campaignId, err.detail ?? 'Failed to schedule campaign')
      return NextResponse.json(
        { error: detail, campaign_id: campaignId },
        { status: scheduleRes.status }
      )
    }
  } else {
    const sendRes = await mc(api_key, `/campaigns/${campaignId}/actions/send`, { method: 'POST' })
    if (!sendRes.ok) {
      const err = await sendRes.json().catch(() => ({}))
      const detail = await explainSendFailure(api_key, campaignId, err.detail ?? 'Failed to send campaign')
      return NextResponse.json(
        { error: detail, campaign_id: campaignId },
        { status: sendRes.status }
      )
    }
  }

  // Only now that the campaign actually handed off to Mailchimp do we consume
  // quota — rejected attempts above returned early and never reach here.
  await rateLimit(rlKey, 20, 60 * 60 * 1000)
  return NextResponse.json({ success: true, campaign_id: campaignId })
}
