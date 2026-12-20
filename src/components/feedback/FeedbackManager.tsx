'use client'

import { useMemo, useState, useTransition } from 'react'
import { Download, Star } from 'lucide-react'
import { format } from 'date-fns'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { SearchInput } from '@/components/ui/SearchInput'
import { Button } from '@/components/ui/Button'
import { QuestionnaireEditor } from './QuestionnaireEditor'
import { updateFeedbackStatusAction } from './actions'
import type {
  FeedbackQuestion,
  FeedbackStatus,
  FeedbackSubmission,
  HeroContent,
  SettingsContent,
  ThankyouContent,
} from './types'

const STATUS_VARIANT: Record<FeedbackStatus, 'new' | 'read' | 'gold' | 'default'> = {
  new: 'new',
  read: 'read',
  actioned: 'gold',
  archived: 'default',
}
const STATUS_FLOW: FeedbackStatus[] = ['new', 'read', 'actioned', 'archived']

/* ── Small helpers ──────────────────────────────────────────────────────── */
function Stars({ value, max = 5 }: { value: number; max?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" style={{ color: '#C9A70A' }}>
      {Array.from({ length: max }, (_, i) => (
        <Star
          key={i}
          size={14}
          fill={i < Math.round(value) ? '#C9A70A' : 'none'}
          stroke={i < Math.round(value) ? '#C9A70A' : 'rgba(255,255,255,0.25)'}
        />
      ))}
    </span>
  )
}

function StatCard({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <Card padding={false}>
      <div style={{ padding: 20 }}>
        <p className="text-nw-400" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '1px', textTransform: 'uppercase' }}>
          {label}
        </p>
        <p className="text-nw-100" style={{ fontSize: 30, fontWeight: 700, marginTop: 8, lineHeight: 1 }}>
          {value}
        </p>
        {sub && <p className="text-nw-500" style={{ fontSize: 12, marginTop: 6 }}>{sub}</p>}
      </div>
    </Card>
  )
}

/* ── Aggregates ─────────────────────────────────────────────────────────── */
function numericAnswers(submissions: FeedbackSubmission[], qId: string): number[] {
  return submissions
    .map((s) => s.answers?.[qId])
    .filter((v): v is number => typeof v === 'number')
}

function average(nums: number[]): number {
  if (nums.length === 0) return 0
  return nums.reduce((a, b) => a + b, 0) / nums.length
}

export function FeedbackManager({
  submissions,
  questions,
  hero,
  settings,
  thankyou,
}: {
  submissions: FeedbackSubmission[]
  questions: FeedbackQuestion[]
  hero: HeroContent
  settings: SettingsContent
  thankyou: ThankyouContent
}) {
  const [tab, setTab] = useState<'responses' | 'questionnaire'>('responses')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<FeedbackSubmission | null>(null)
  const [rows, setRows] = useState(submissions)
  const [pending, startTransition] = useTransition()

  const questionById = useMemo(
    () => Object.fromEntries(questions.map((q) => [q.id, q])),
    [questions]
  )

  /* Stats */
  const overallRatings = rows.map((r) => r.overall_rating).filter((v): v is number => typeof v === 'number')
  const avgOverall = average(overallRatings)
  const npsQuestion = questions.find((q) => q.type === 'nps')
  const npsScores = npsQuestion ? numericAnswers(rows, npsQuestion.id) : []
  const nps =
    npsScores.length > 0
      ? Math.round(
          ((npsScores.filter((n) => n >= 9).length - npsScores.filter((n) => n <= 6).length) /
            npsScores.length) *
            100
        )
      : null

  const ratingQuestions = questions.filter((q) => q.type === 'star' || q.type === 'nps')
  const multiQuestions = questions.filter((q) => q.type === 'multi')

  const filtered = rows.filter((r) => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      (r.name ?? '').toLowerCase().includes(q) ||
      (r.email ?? '').toLowerCase().includes(q) ||
      JSON.stringify(r.answers).toLowerCase().includes(q)
    )
  })

  function changeStatus(sub: FeedbackSubmission) {
    const next = STATUS_FLOW[(STATUS_FLOW.indexOf(sub.status) + 1) % STATUS_FLOW.length]
    setRows((prev) => prev.map((r) => (r.id === sub.id ? { ...r, status: next } : r)))
    if (selected?.id === sub.id) setSelected({ ...sub, status: next })
    startTransition(() => {
      updateFeedbackStatusAction(sub.id, next).catch(() => {})
    })
  }

  function exportCsv() {
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`
    // Build column defs: meta columns, then per question an answer column (+ a comment column where enabled)
    const cols: { header: string; get: (r: FeedbackSubmission) => string }[] = [
      { header: 'Date', get: (r) => format(new Date(r.created_at), 'yyyy-MM-dd HH:mm') },
      { header: 'Name', get: (r) => r.name ?? 'Anonymous' },
      { header: 'Email', get: (r) => r.email ?? '' },
      { header: 'Overall', get: (r) => (r.overall_rating != null ? String(r.overall_rating) : '') },
      { header: 'Status', get: (r) => r.status },
    ]
    for (const q of questions) {
      cols.push({
        header: q.label,
        get: (r) => {
          const a = r.answers?.[q.id]
          if (Array.isArray(a)) return a.join('; ')
          return a != null ? String(a) : ''
        },
      })
      if (q.allowComment) {
        cols.push({
          header: `${q.label} (comment)`,
          get: (r) => {
            const c = r.answers?.[`${q.id}__comment`]
            return typeof c === 'string' ? c : ''
          },
        })
      }
    }
    const lines = [cols.map((c) => escape(c.header)).join(',')]
    for (const r of rows) {
      lines.push(cols.map((c) => escape(String(c.get(r)))).join(','))
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'feedback-2026-2027.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  function renderAnswer(q: FeedbackQuestion, value: number | string | string[] | undefined) {
    if (value === undefined || value === null || value === '') {
      return <span className="text-nw-500">— no answer</span>
    }
    if (q.type === 'star' && typeof value === 'number') return <Stars value={value} max={q.maxStars ?? 5} />
    if (q.type === 'nps' && typeof value === 'number') {
      return <span className="text-nw-100" style={{ fontWeight: 600 }}>{value} / 10</span>
    }
    if (Array.isArray(value)) {
      return (
        <div className="flex flex-wrap gap-1.5">
          {value.map((v) => (
            <span
              key={v}
              className="rounded-full px-2.5 py-0.5"
              style={{ fontSize: 12, background: 'rgba(212,160,23,0.14)', color: '#d4b24a', border: '1px solid rgba(212,160,23,0.25)' }}
            >
              {v}
            </span>
          ))}
        </div>
      )
    }
    return <span className="text-nw-200" style={{ whiteSpace: 'pre-wrap' }}>{String(value)}</span>
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Tabs */}
      <div className="flex items-center gap-1 rounded-xl border border-[rgba(255,255,255,0.08)] bg-nw-800 w-fit" style={{ padding: 4 }}>
        {(['responses', 'questionnaire'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-lg transition-colors ${tab === t ? 'bg-[rgba(212,160,23,0.16)] text-gold-300' : 'text-nw-400 hover:text-nw-100'}`}
            style={{ padding: '7px 16px', fontSize: 13, fontWeight: 600 }}
          >
            {t === 'responses' ? 'Responses' : 'Edit questionnaire'}
          </button>
        ))}
      </div>

      {tab === 'questionnaire' ? (
        <QuestionnaireEditor
          initialHero={hero}
          initialSettings={settings}
          initialThankyou={thankyou}
          initialQuestions={questions}
        />
      ) : (
        <>
          {/* Stat cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard label="Responses" value={rows.length} />
            <StatCard
              label="Avg overall rating"
              value={overallRatings.length ? avgOverall.toFixed(1) : '—'}
              sub={overallRatings.length ? `${overallRatings.length} rated out of 5` : 'No ratings yet'}
            />
            <StatCard
              label="Net Promoter Score"
              value={nps != null ? nps : '—'}
              sub={npsScores.length ? `from ${npsScores.length} responses` : 'No NPS data yet'}
            />
          </div>

          {/* Insights */}
          {rows.length > 0 && (ratingQuestions.length > 0 || multiQuestions.length > 0) && (
            <Card padding={false}>
              <div style={{ padding: 20 }} className="flex flex-col gap-5">
                <p className="text-nw-100" style={{ fontSize: 15, fontWeight: 700 }}>Insights by question</p>

                {ratingQuestions.map((q) => {
                  const nums = numericAnswers(rows, q.id)
                  const max = q.type === 'nps' ? 10 : q.maxStars ?? 5
                  const avg = average(nums)
                  return (
                    <div key={q.id}>
                      <div className="flex items-center justify-between gap-4 mb-1.5">
                        <span className="text-nw-300" style={{ fontSize: 13 }}>{q.label}</span>
                        <span className="text-nw-100" style={{ fontSize: 13, fontWeight: 700 }}>
                          {nums.length ? `${avg.toFixed(1)} / ${max}` : '—'}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[rgba(255,255,255,0.08)] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${nums.length ? (avg / max) * 100 : 0}%`, background: 'linear-gradient(90deg, #967705, #C9A70A)' }}
                        />
                      </div>
                    </div>
                  )
                })}

                {multiQuestions.map((q) => {
                  const counts = (q.options ?? []).map((opt) => ({
                    opt,
                    count: rows.filter((r) => Array.isArray(r.answers?.[q.id]) && (r.answers[q.id] as string[]).includes(opt)).length,
                  }))
                  const maxCount = Math.max(1, ...counts.map((c) => c.count))
                  return (
                    <div key={q.id}>
                      <p className="text-nw-300 mb-2" style={{ fontSize: 13 }}>{q.label}</p>
                      <div className="flex flex-col gap-1.5">
                        {counts.map(({ opt, count }) => (
                          <div key={opt} className="flex items-center gap-3">
                            <span className="text-nw-400 shrink-0" style={{ fontSize: 12, width: 160 }}>{opt}</span>
                            <div className="h-2 flex-1 rounded-full bg-[rgba(255,255,255,0.08)] overflow-hidden">
                              <div className="h-full rounded-full" style={{ width: `${(count / maxCount) * 100}%`, background: 'rgba(212,160,23,0.5)' }} />
                            </div>
                            <span className="text-nw-300 shrink-0 text-right" style={{ fontSize: 12, width: 28 }}>{count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}

          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
              placeholder="Search name, email or answers…"
              className="flex-1 min-w-[200px]"
            />
            <Button variant="secondary" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
              <Download size={14} /> Export CSV
            </Button>
          </div>

          {/* Responses */}
          {rows.length === 0 ? (
            <Card>
              <p className="text-nw-400 text-center" style={{ padding: '40px 0' }}>
                No feedback submitted yet. Responses will appear here as members complete the questionnaire.
              </p>
            </Card>
          ) : (
            <>
              {/* Mobile cards */}
              <div className="md:hidden flex flex-col gap-2">
                {filtered.map((r) => (
                  <div
                    key={r.id}
                    onClick={() => setSelected(r)}
                    className="rounded-2xl border border-[rgba(255,255,255,0.11)] bg-nw-750 cursor-pointer"
                    style={{ padding: 16 }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-nw-100" style={{ fontSize: 14, fontWeight: 600 }}>{r.name ?? 'Anonymous'}</p>
                        {r.email && <p className="text-nw-400" style={{ fontSize: 12, marginTop: 2 }}>{r.email}</p>}
                      </div>
                      <Badge variant={STATUS_VARIANT[r.status]}>{r.status}</Badge>
                    </div>
                    <div className="flex items-center justify-between mt-3">
                      {r.overall_rating != null ? <Stars value={r.overall_rating} /> : <span className="text-nw-500" style={{ fontSize: 12 }}>No rating</span>}
                      <span className="text-nw-500" style={{ fontSize: 11 }}>{format(new Date(r.created_at), 'dd MMM yyyy')}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-[rgba(255,255,255,0.11)]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-nw-900">
                      {['From', 'Overall', 'Submitted', 'Status', ''].map((h) => (
                        <th key={h} className="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-[1.2px] text-nw-500">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((r) => (
                      <tr
                        key={r.id}
                        onClick={() => setSelected(r)}
                        className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.02] transition-colors cursor-pointer"
                      >
                        <td className="px-5 py-3.5">
                          <p className="text-nw-100" style={{ fontWeight: 600 }}>{r.name ?? 'Anonymous'}</p>
                          {r.email && <p className="text-nw-400" style={{ fontSize: 12 }}>{r.email}</p>}
                        </td>
                        <td className="px-5 py-3.5">{r.overall_rating != null ? <Stars value={r.overall_rating} /> : <span className="text-nw-500">—</span>}</td>
                        <td className="px-5 py-3.5 text-nw-400" style={{ fontSize: 13 }}>{format(new Date(r.created_at), 'dd MMM yyyy, HH:mm')}</td>
                        <td className="px-5 py-3.5">
                          <button onClick={(e) => { e.stopPropagation(); changeStatus(r) }} title="Click to advance status" className="cursor-pointer">
                            <Badge variant={STATUS_VARIANT[r.status]}>{r.status}</Badge>
                          </button>
                        </td>
                        <td className="px-5 py-3.5 text-right text-nw-500" style={{ fontSize: 12 }}>View →</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}

      {/* Detail modal */}
      <Modal open={!!selected} onClose={() => setSelected(null)} title="Feedback response" width="xl">
        {selected && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <p className="text-nw-100" style={{ fontSize: 16, fontWeight: 700 }}>{selected.name ?? 'Anonymous'}</p>
                <p className="text-nw-400" style={{ fontSize: 13 }}>
                  {selected.email ?? 'No email provided'} · {format(new Date(selected.created_at), 'PPpp')}
                </p>
              </div>
              <button onClick={() => changeStatus(selected)} disabled={pending} className="cursor-pointer" title="Click to advance status">
                <Badge variant={STATUS_VARIANT[selected.status]}>{selected.status}</Badge>
              </button>
            </div>

            <div className="flex flex-col gap-4">
              {questions.map((q) => {
                const comment = selected.answers?.[`${q.id}__comment`]
                return (
                  <div key={q.id}>
                    <p className="text-nw-400" style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>{q.label}</p>
                    {renderAnswer(q, selected.answers?.[q.id])}
                    {typeof comment === 'string' && comment.trim() && (
                      <p className="text-nw-300 mt-1.5" style={{ fontSize: 13, fontStyle: 'italic', whiteSpace: 'pre-wrap', borderLeft: '2px solid rgba(212,160,23,0.4)', paddingLeft: 10 }}>
                        {comment}
                      </p>
                    )}
                  </div>
                )
              })}
              {/* Any answers whose question no longer exists in the config */}
              {Object.keys(selected.answers ?? {})
                .filter((id) => !questionById[id] && !id.endsWith('__comment'))
                .map((id) => (
                  <div key={id}>
                    <p className="text-nw-500" style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>{id} (removed question)</p>
                    <span className="text-nw-300" style={{ whiteSpace: 'pre-wrap' }}>
                      {Array.isArray(selected.answers[id]) ? (selected.answers[id] as string[]).join(', ') : String(selected.answers[id])}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
