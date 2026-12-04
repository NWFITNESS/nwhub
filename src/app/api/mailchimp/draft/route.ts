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
import type { MailchimpSettings } from '@/lib/types'
import { requireAuth } from '@/lib/auth-guard'

export async function POST(req: NextRequest) {
  const unauth = await requireAuth()
  if (unauth) return unauth
  const supabase = createAdminClient()
  const { data: settingsData } = await supabase
    .from('global_settings')
    .select('value')
    .eq('key', 'mailchimp_settings')
    .single()

  const settings = (settingsData?.value ?? {}) as Partial<MailchimpSettings>
  const api_key = resolveApiKey(settings.api_key)
  const audience_id = settings.audience_id ?? ''

  if (!api_key || !audience_id) {
    return NextResponse.json({ error: 'Mailchimp not configured' }, { status: 400 })
  }

  const { campaign_id, subject, title, preview_text, from_name, from_email, reply_to, html, design_json, segment_emails, segment_tags } = await req.json()
  let campaignId = campaign_id as string | undefined

  const campaignSettings = {
    subject_line: subject || 'Campaign',
    title: title || subject || 'Campaign',
    preview_text: preview_text || '',
    from_name: from_name || settings.from_name || 'Northern Warrior',
    reply_to: reply_to || from_email || settings.reply_to || settings.from_email || 'info@northernwarrior.co.uk',
  }

  // Build recipients — use tag-based segmentation if tags provided,
  // otherwise create a temporary Mailchimp static segment for the selected emails.
  // NEVER fall through to full audience unless explicitly intended.
  const segTags = Array.isArray(segment_tags) ? (segment_tags as string[]).filter(Boolean) : []
  const segmentEmails = Array.isArray(segment_emails)
    ? (segment_emails as string[]).filter(Boolean)
    : []

  let recipients: Record<string, unknown> | null = null

  // 1) Prefer real Mailchimp tags/segments — but ONLY when they actually contain
  //    members. A segment matched by name that is empty in Mailchimp triggers a
  //    "your advanced segment is empty" failure at send time, so verify the
  //    member count here and fall through to the email list when it is zero.
  if (segTags.length > 0) {
    // Look up Mailchimp tag IDs by name (Mailchimp stores tags as static segments)
    const tagIds: number[] = []
    let tagMemberTotal = 0
    const segRes = await mc(api_key, `/lists/${audience_id}/segments?type=static&count=1000`, { method: 'GET' })
    // A rejected key must not masquerade as "tag not found" — surface it clearly.
    if (!segRes.ok && (segRes.status === 401 || segRes.status === 403)) {
      const err = await segRes.json().catch(() => ({}))
      return NextResponse.json(
        { error: `Mailchimp rejected the API key${err.detail ? ` — ${err.detail}` : ' — check it in Mailchimp settings'}.` },
        { status: 502 }
      )
    }
    if (segRes.ok) {
      const segData = await segRes.json()
      for (const tagName of segTags) {
        const match = segData.segments?.find((s: { name: string; id: number; member_count?: number }) =>
          s.name.toLowerCase() === tagName.toLowerCase()
        )
        if (match) { tagIds.push(match.id); tagMemberTotal += match.member_count ?? 0 }
      }
    }

    // Only use the tag segment(s) when they're non-empty; otherwise fall through
    // to the explicit email list, which targets the same people and is synced
    // into the audience below.
    if (tagIds.length > 0 && tagMemberTotal > 0) {
      recipients = {
        list_id: audience_id,
        segment_opts: {
          match: 'any',
          conditions: tagIds.map((id) => ({
            condition_type: 'StaticSegment',
            field: 'static_segment',
            op: 'static_is',
            value: id,
          })),
        },
      }
    }
  }

  // 2) Fall back to a temporary static segment built from the explicit email list.
  //    Mailchimp only puts an email into a static segment if it is already a
  //    member of the audience, so first auto-add the selected recipients into the
  //    audience, then build the segment from them.
  if (!recipients && segmentEmails.length > 0) {
    // Pull names so merge tags (*|FNAME|*) render for newly-added members.
    const { data: subRows } = await supabase
      .from('email_subscribers')
      .select('email, first_name, last_name')
      .in('email', segmentEmails)
    const nameByEmail = new Map<string, { first_name?: string; last_name?: string }>()
    for (const r of subRows ?? []) {
      if (r.email) nameByEmail.set(r.email.toLowerCase(), { first_name: r.first_name ?? undefined, last_name: r.last_name ?? undefined })
    }

    // Batch-upsert members (Mailchimp caps batch list operations at 500 per request).
    // update_existing leaves already-present contacts intact; contacts that
    // previously unsubscribed/cleaned are rejected per-row by Mailchimp (expected,
    // compliant) and simply won't be in the resulting segment.
    for (let i = 0; i < segmentEmails.length; i += 500) {
      const chunk = segmentEmails.slice(i, i + 500)
      const members = chunk.map((email) => {
        const n = nameByEmail.get(email.toLowerCase())
        return {
          email_address: email,
          status: 'subscribed',
          ...(n && (n.first_name || n.last_name)
            ? { merge_fields: { FNAME: n.first_name ?? '', LNAME: n.last_name ?? '' } }
            : {}),
        }
      })
      await mc(api_key, `/lists/${audience_id}`, {
        method: 'POST',
        body: { members, update_existing: true },
      })
    }

    const campaignTag = `_campaign_${Date.now()}`
    const createSegRes = await mc(api_key, `/lists/${audience_id}/segments`, {
      method: 'POST',
      body: {
        name: campaignTag,
        static_segment: segmentEmails,
      },
    })

    if (!createSegRes.ok) {
      const err = await createSegRes.json().catch(() => ({}))
      return NextResponse.json({ error: `Failed to create recipient segment: ${err.detail ?? 'unknown error'}` }, { status: 500 })
    }

    const createdSeg = await createSegRes.json()
    // If none of the selected emails landed in the audience the segment is empty,
    // and the send would fail with Mailchimp's cryptic error. Surface it clearly.
    if ((createdSeg.member_count ?? 0) === 0) {
      return NextResponse.json(
        { error: `None of the ${segmentEmails.length} selected recipient(s) are reachable in Mailchimp (they may be unsubscribed, cleaned, or not in this audience). Nobody would receive this campaign.` },
        { status: 400 }
      )
    }
    recipients = {
      list_id: audience_id,
      segment_opts: {
        match: 'all',
        conditions: [{
          condition_type: 'StaticSegment',
          field: 'static_segment',
          op: 'static_is',
          value: createdSeg.id,
        }],
      },
    }
  }

  // 3) Still nothing to target. If tags were requested but neither found nor
  //    backed by an email list, surface that. Only send to the full audience when
  //    the caller explicitly selected "everyone" (no tags AND no emails).
  if (!recipients) {
    if (segTags.length > 0) {
      return NextResponse.json({ error: `Mailchimp tags not found or empty: ${segTags.join(', ')}` }, { status: 400 })
    }
    recipients = { list_id: audience_id }
  }

  if (!campaignId) {
    const createRes = await mc(api_key, '/campaigns', {
      method: 'POST',
      body: {
        type: 'regular',
        recipients,
        settings: campaignSettings,
      },
    })
    if (!createRes.ok) {
      const err = await createRes.json().catch(() => ({}))
      const fieldErrors = err.errors?.map((e: { field: string; message: string }) => `${e.field}: ${e.message}`).join(', ')
      return NextResponse.json({ error: fieldErrors || err.detail || 'Failed to create campaign draft' }, { status: createRes.status })
    }
    const campaign = await createRes.json()
    campaignId = campaign.id as string
  } else {
    const patchRes = await mc(api_key, `/campaigns/${campaignId}`, {
      method: 'PATCH',
      body: {
        recipients,
        settings: campaignSettings,
      },
    })
    if (!patchRes.ok) {
      const err = await patchRes.json().catch(() => ({}))
      return NextResponse.json({ error: err.detail ?? 'Failed to update campaign draft' }, { status: patchRes.status })
    }
  }

  if (html) {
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

  if (design_json && campaignId) {
    const { data: existingDesigns } = await supabase
      .from('global_settings')
      .select('value')
      .eq('key', 'mailchimp_designs')
      .single()
    const existingMap = (existingDesigns?.value ?? {}) as Record<string, unknown>
    await supabase.from('global_settings').upsert(
      { key: 'mailchimp_designs', value: { ...existingMap, [campaignId]: design_json }, updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    )
  }

  return NextResponse.json({ campaign_id: campaignId })
}
