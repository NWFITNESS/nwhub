'use client'

import { useState, useTransition } from 'react'
import { ChevronUp, ChevronDown, Trash2, Plus, Check } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { saveFeedbackFormAction } from './actions'
import type { FeedbackForm, FeedbackQuestion, FeedbackQuestionType, HeroContent, ThankyouContent } from './types'

const TYPE_OPTIONS: { value: FeedbackQuestionType; label: string }[] = [
  { value: 'star', label: 'Star rating (1–5)' },
  { value: 'nps', label: 'NPS scale (0–10)' },
  { value: 'single', label: 'Single choice' },
  { value: 'multi', label: 'Multiple choice' },
  { value: 'text', label: 'Short text' },
  { value: 'textarea', label: 'Long text' },
]

const inputCls =
  'w-full rounded-lg border border-[rgba(255,255,255,0.09)] bg-nw-800 text-[13px] text-nw-100 placeholder:text-nw-500 outline-none transition-colors focus:border-[rgba(212,160,23,0.45)] focus:bg-nw-750'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-nw-500" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.8px', textTransform: 'uppercase', marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  )
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!on)} className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${on ? 'bg-[#967705]' : 'bg-white/15'}`}>
      <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : 'translate-x-0.5'}`} />
    </button>
  )
}

function newId() {
  const rnd = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)
  return `q_${rnd}`
}

export function QuestionnaireEditor({ form }: { form: FeedbackForm }) {
  const router = useRouter()
  const [title, setTitle] = useState(form.title)
  const [hero, setHero] = useState<HeroContent>(form.hero ?? {})
  const [closedMessage, setClosedMessage] = useState(form.settings?.closedMessage ?? '')
  const [thankyou, setThankyou] = useState<ThankyouContent>(form.thankyou ?? {})
  const [questions, setQuestions] = useState<FeedbackQuestion[]>(form.questions?.items ?? [])
  const [pending, startTransition] = useTransition()
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const dirty = () => setSaved(false)

  function patchQuestion(i: number, patch: Partial<FeedbackQuestion>) {
    setQuestions((prev) => prev.map((q, idx) => (idx === i ? { ...q, ...patch } : q)))
    dirty()
  }
  function move(i: number, dir: -1 | 1) {
    setQuestions((prev) => {
      const next = [...prev]
      const j = i + dir
      if (j < 0 || j >= next.length) return prev
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
    dirty()
  }
  function remove(i: number) {
    setQuestions((prev) => prev.filter((_, idx) => idx !== i))
    dirty()
  }
  function add() {
    setQuestions((prev) => [...prev, { id: newId(), type: 'star', label: 'New question', required: false, maxStars: 5 }])
    dirty()
  }

  function save() {
    setError('')
    startTransition(async () => {
      try {
        await saveFeedbackFormAction(form.id, {
          title: title.trim() || 'Untitled feedback',
          hero: { ...hero } as Record<string, unknown>,
          settings: { closedMessage },
          questions: { items: questions },
          thankyou: { ...thankyou } as Record<string, unknown>,
        })
        setSaved(true)
        router.refresh()
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to save')
      }
    })
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Page copy */}
      <Card padding={false}>
        <div style={{ padding: 20 }} className="flex flex-col gap-4">
          <p className="text-nw-100" style={{ fontSize: 15, fontWeight: 700 }}>Page copy</p>
          <Field label="Internal title (NWHub only)">
            <input className={inputCls} style={{ padding: '9px 12px' }} value={title} onChange={(e) => { setTitle(e.target.value); dirty() }} />
          </Field>
          <Field label="Kicker">
            <input className={inputCls} style={{ padding: '9px 12px' }} value={hero.kicker ?? ''} onChange={(e) => { setHero((h) => ({ ...h, kicker: e.target.value })); dirty() }} />
          </Field>
          <Field label="Heading">
            <input className={inputCls} style={{ padding: '9px 12px' }} value={hero.heading ?? ''} onChange={(e) => { setHero((h) => ({ ...h, heading: e.target.value })); dirty() }} />
          </Field>
          <Field label="Intro subtext">
            <textarea className={inputCls + ' resize-none'} style={{ padding: '9px 12px' }} rows={3} value={hero.subtext ?? ''} onChange={(e) => { setHero((h) => ({ ...h, subtext: e.target.value })); dirty() }} />
          </Field>
          <Field label="Closed message (shown on the site when this form is toggled off)">
            <textarea className={inputCls + ' resize-none'} style={{ padding: '9px 12px' }} rows={2} value={closedMessage} onChange={(e) => { setClosedMessage(e.target.value); dirty() }} />
          </Field>
        </div>
      </Card>

      {/* Questions */}
      <div className="flex flex-col gap-3">
        {questions.map((q, i) => (
          <Card key={q.id} padding={false}>
            <div style={{ padding: 20 }} className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-nw-500" style={{ fontSize: 12, fontWeight: 700 }}>Q{i + 1}</span>
                <div className="flex items-center gap-1">
                  <button onClick={() => move(i, -1)} disabled={i === 0} className="p-1.5 rounded-md text-nw-400 hover:text-nw-100 hover:bg-white/[0.06] disabled:opacity-30 transition-colors" aria-label="Move up"><ChevronUp size={15} /></button>
                  <button onClick={() => move(i, 1)} disabled={i === questions.length - 1} className="p-1.5 rounded-md text-nw-400 hover:text-nw-100 hover:bg-white/[0.06] disabled:opacity-30 transition-colors" aria-label="Move down"><ChevronDown size={15} /></button>
                  <button onClick={() => remove(i)} className="p-1.5 rounded-md text-nw-400 hover:text-red-400 hover:bg-red-500/10 transition-colors" aria-label="Delete question"><Trash2 size={15} /></button>
                </div>
              </div>

              <Field label="Question">
                <input className={inputCls} style={{ padding: '9px 12px' }} value={q.label} onChange={(e) => patchQuestion(i, { label: e.target.value })} />
              </Field>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Type">
                  <select className={inputCls} style={{ padding: '9px 12px' }} value={q.type} onChange={(e) => patchQuestion(i, { type: e.target.value as FeedbackQuestionType })}>
                    {TYPE_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </Field>
                <Field label="Help text (optional)">
                  <input className={inputCls} style={{ padding: '9px 12px' }} value={q.help ?? ''} onChange={(e) => patchQuestion(i, { help: e.target.value })} />
                </Field>
              </div>

              {(q.type === 'single' || q.type === 'multi') && (
                <Field label="Options (one per line)">
                  <textarea className={inputCls + ' resize-none'} style={{ padding: '9px 12px' }} rows={4} value={(q.options ?? []).join('\n')} onChange={(e) => patchQuestion(i, { options: e.target.value.split('\n').map((o) => o.trim()).filter(Boolean) })} />
                </Field>
              )}

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <div className="flex items-center gap-2">
                  <Toggle on={!!q.required} onChange={(v) => patchQuestion(i, { required: v })} />
                  <span className="text-nw-300" style={{ fontSize: 13 }}>Required</span>
                </div>
                {q.type !== 'text' && q.type !== 'textarea' && (
                  <div className="flex items-center gap-2">
                    <Toggle on={!!q.allowComment} onChange={(v) => patchQuestion(i, { allowComment: v })} />
                    <span className="text-nw-300" style={{ fontSize: 13 }}>Allow optional comment</span>
                  </div>
                )}
              </div>
            </div>
          </Card>
        ))}

        <button onClick={add} className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[rgba(255,255,255,0.14)] text-nw-400 hover:text-nw-100 hover:border-[rgba(212,160,23,0.4)] transition-colors" style={{ padding: 14, fontSize: 13, fontWeight: 600 }}>
          <Plus size={16} /> Add question
        </button>
      </div>

      {/* Thank-you copy */}
      <Card padding={false}>
        <div style={{ padding: 20 }} className="flex flex-col gap-4">
          <p className="text-nw-100" style={{ fontSize: 15, fontWeight: 700 }}>Thank-you screen</p>
          <Field label="Heading">
            <input className={inputCls} style={{ padding: '9px 12px' }} value={thankyou.heading ?? ''} onChange={(e) => { setThankyou((t) => ({ ...t, heading: e.target.value })); dirty() }} />
          </Field>
          <Field label="Body">
            <textarea className={inputCls + ' resize-none'} style={{ padding: '9px 12px' }} rows={3} value={thankyou.body ?? ''} onChange={(e) => { setThankyou((t) => ({ ...t, body: e.target.value })); dirty() }} />
          </Field>
        </div>
      </Card>

      {/* Save bar */}
      <div className="flex items-center justify-end gap-3 sticky bottom-0 bg-nw-900/80 backdrop-blur rounded-xl" style={{ padding: 12 }}>
        {error && <span className="text-red-400" style={{ fontSize: 13 }}>{error}</span>}
        {saved && !pending && (
          <span className="flex items-center gap-1.5 text-[#22c55e]" style={{ fontSize: 13 }}><Check size={15} /> Saved &amp; published</span>
        )}
        <Button variant="primary" size="md" onClick={save} loading={pending}>Save &amp; publish</Button>
      </div>
    </div>
  )
}
