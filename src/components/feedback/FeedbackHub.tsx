'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2, ExternalLink, Copy, Check } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Modal, ConfirmModal } from '@/components/ui/Modal'
import { FeedbackOverview } from './FeedbackOverview'
import { FeedbackResponses } from './FeedbackResponses'
import { QuestionnaireEditor } from './QuestionnaireEditor'
import {
  createFeedbackFormAction,
  setFeedbackFormStatusAction,
  deleteFeedbackFormAction,
} from './actions'
import type { FeedbackForm, FeedbackSubmission } from './types'

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.northernwarrior.co.uk').replace(/\/$/, '')

type SubTab = 'overview' | 'responses' | 'edit'

function StatusToggle({ on, busy, onChange }: { on: boolean; busy: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-60 ${on ? 'bg-[#22c55e]' : 'bg-white/15'}`}
      title={on ? 'Live — click to close' : 'Closed — click to open'}
    >
      <span className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-1'}`} style={{ height: 18, width: 18 }} />
    </button>
  )
}

export function FeedbackHub({
  forms,
  submissions,
}: {
  forms: FeedbackForm[]
  submissions: FeedbackSubmission[]
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [selectedId, setSelectedId] = useState<string | null>(forms[0]?.id ?? null)
  const [subTab, setSubTab] = useState<SubTab>('overview')

  const [createOpen, setCreateOpen] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [createErr, setCreateErr] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<FeedbackForm | null>(null)
  const [copied, setCopied] = useState(false)

  const selected = forms.find((f) => f.id === selectedId) ?? forms[0] ?? null
  const countFor = (slug: string) => submissions.filter((s) => s.page_slug === slug).length

  function createForm() {
    setCreateErr('')
    startTransition(async () => {
      try {
        const created = await createFeedbackFormAction({ title: newTitle })
        setCreateOpen(false)
        setNewTitle('')
        setSelectedId(created.id)
        setSubTab('edit')
        router.refresh()
      } catch (e) {
        setCreateErr(e instanceof Error ? e.message : 'Failed to create')
      }
    })
  }

  function toggleStatus(form: FeedbackForm, open: boolean) {
    startTransition(async () => {
      await setFeedbackFormStatusAction(form.id, open ? 'open' : 'closed').catch(() => {})
      router.refresh()
    })
  }

  function confirmDelete() {
    if (!deleteTarget) return
    const id = deleteTarget.id
    startTransition(async () => {
      await deleteFeedbackFormAction(id).catch(() => {})
      setDeleteTarget(null)
      if (selectedId === id) setSelectedId(forms.find((f) => f.id !== id)?.id ?? null)
      router.refresh()
    })
  }

  function copyUrl(slug: string) {
    navigator.clipboard?.writeText(`${SITE_URL}/feedback/${slug}`).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }).catch(() => {})
  }

  // Empty state
  if (forms.length === 0) {
    return (
      <>
        <Card>
          <div className="flex flex-col items-center gap-4 text-center" style={{ padding: '48px 0' }}>
            <p className="text-nw-300" style={{ fontSize: 15 }}>No feedback forms yet.</p>
            <p className="text-nw-500" style={{ fontSize: 13, maxWidth: 420 }}>
              Create a questionnaire here, build its questions, then toggle it on to publish it to the website.
            </p>
            <Button variant="primary" size="md" onClick={() => setCreateOpen(true)}><Plus size={15} /> Create feedback form</Button>
          </div>
        </Card>
        <CreateModal />
      </>
    )
  }

  function CreateModal() {
    return (
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New feedback form" width="md">
        <div className="flex flex-col gap-4">
          <div>
            <label className="block text-nw-500" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.8px', textTransform: 'uppercase', marginBottom: 6 }}>Title</label>
            <input
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && newTitle.trim()) createForm() }}
              placeholder="e.g. 2027 Mid-Year Check-in"
              className="w-full rounded-lg border border-[rgba(255,255,255,0.09)] bg-nw-800 text-[14px] text-nw-100 placeholder:text-nw-500 outline-none focus:border-[rgba(212,160,23,0.45)]"
              style={{ padding: '10px 12px' }}
            />
            {newTitle.trim() && (
              <p className="text-nw-500" style={{ fontSize: 12, marginTop: 8 }}>
                Public URL: {SITE_URL}/feedback/{newTitle.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)}
              </p>
            )}
          </div>
          {createErr && <p className="text-red-400" style={{ fontSize: 13 }}>{createErr}</p>}
          <div className="flex justify-end gap-3 pt-2 border-t border-white/10">
            <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={createForm} loading={pending} disabled={!newTitle.trim()}>Create &amp; edit</Button>
          </div>
        </div>
      </Modal>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Form tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {forms.map((f) => {
          const active = f.id === selected?.id
          return (
            <button
              key={f.id}
              onClick={() => { setSelectedId(f.id); setSubTab('overview') }}
              className={`flex items-center gap-2 rounded-xl border transition-colors ${active ? 'border-[rgba(212,160,23,0.4)] bg-[rgba(212,160,23,0.12)]' : 'border-[rgba(255,255,255,0.08)] bg-nw-800 hover:bg-nw-750'}`}
              style={{ padding: '8px 14px' }}
            >
              <span className="inline-block w-2 h-2 rounded-full" style={{ background: f.status === 'open' ? '#22c55e' : 'rgba(255,255,255,0.25)' }} />
              <span className={active ? 'text-gold-300' : 'text-nw-200'} style={{ fontSize: 13, fontWeight: 600 }}>{f.title}</span>
              <span className="text-nw-500" style={{ fontSize: 12 }}>{countFor(f.slug)}</span>
            </button>
          )
        })}
        <Button variant="secondary" size="sm" onClick={() => setCreateOpen(true)}><Plus size={14} /> New feedback</Button>
      </div>

      {selected && (
        <>
          {/* Selected form header */}
          <Card padding={false}>
            <div style={{ padding: 18 }} className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <StatusToggle on={selected.status === 'open'} busy={pending} onChange={(v) => toggleStatus(selected, v)} />
                <div className="min-w-0">
                  <p className="text-nw-100 truncate" style={{ fontSize: 16, fontWeight: 700 }}>{selected.title}</p>
                  <p className="truncate" style={{ fontSize: 12, color: selected.status === 'open' ? '#22c55e' : 'rgba(255,255,255,0.4)' }}>
                    {selected.status === 'open' ? 'Live on the website' : 'Closed — not accepting responses'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => copyUrl(selected.slug)} className="flex items-center gap-1.5 rounded-lg border border-[rgba(255,255,255,0.1)] text-nw-300 hover:text-nw-100 hover:border-[rgba(255,255,255,0.2)] transition-colors" style={{ padding: '7px 12px', fontSize: 13 }}>
                  {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy link'}
                </button>
                <a href={`${SITE_URL}/feedback/${selected.slug}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 rounded-lg border border-[rgba(255,255,255,0.1)] text-nw-300 hover:text-nw-100 hover:border-[rgba(255,255,255,0.2)] transition-colors" style={{ padding: '7px 12px', fontSize: 13 }}>
                  <ExternalLink size={14} /> View
                </a>
                <button onClick={() => setDeleteTarget(selected)} className="flex items-center gap-1.5 rounded-lg border border-[rgba(239,68,68,0.25)] text-red-400 hover:bg-red-500/10 transition-colors" style={{ padding: '7px 12px', fontSize: 13 }}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          </Card>

          {/* Sub-tabs */}
          <div className="flex items-center gap-1 rounded-xl border border-[rgba(255,255,255,0.08)] bg-nw-800 w-fit" style={{ padding: 4 }}>
            {(['overview', 'responses', 'edit'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setSubTab(t)}
                className={`rounded-lg transition-colors ${subTab === t ? 'bg-[rgba(212,160,23,0.16)] text-gold-300' : 'text-nw-400 hover:text-nw-100'}`}
                style={{ padding: '7px 16px', fontSize: 13, fontWeight: 600 }}
              >
                {t === 'overview' ? 'Overview' : t === 'responses' ? `Responses (${countFor(selected.slug)})` : 'Edit questionnaire'}
              </button>
            ))}
          </div>

          {/* Panel — key forces remount on form switch so internal state resets */}
          {subTab === 'overview' && (
            <FeedbackOverview key={`ov-${selected.id}`} form={selected} submissions={submissions.filter((s) => s.page_slug === selected.slug)} />
          )}
          {subTab === 'responses' && (
            <FeedbackResponses key={`re-${selected.id}`} form={selected} submissions={submissions.filter((s) => s.page_slug === selected.slug)} />
          )}
          {subTab === 'edit' && <QuestionnaireEditor key={`ed-${selected.id}`} form={selected} />}
        </>
      )}

      <CreateModal />
      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete feedback form"
        message={`Delete "${deleteTarget?.title}"? The questionnaire is removed from the website. Existing responses are kept but will no longer be linked to a form.`}
        confirmLabel="Delete form"
        loading={pending}
      />
    </div>
  )
}
