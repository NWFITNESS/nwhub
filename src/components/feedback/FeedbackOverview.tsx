'use client'

import { useMemo } from 'react'
import { format } from 'date-fns'
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from 'recharts'
import { Card } from '@/components/ui/Card'
import type { FeedbackForm, FeedbackSubmission } from './types'

const GOLD = '#C9A70A'

const tooltipStyle = {
  background: '#0d1117',
  border: '1px solid rgba(201,167,10,0.2)',
  borderRadius: '12px',
  color: '#edf3fb',
  fontSize: 13,
  padding: '8px 12px',
} as const

function StatCard({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <Card padding={false}>
      <div style={{ padding: 20 }}>
        <p className="text-nw-400" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '1px', textTransform: 'uppercase' }}>{label}</p>
        <p className="text-nw-100" style={{ fontSize: 30, fontWeight: 700, marginTop: 8, lineHeight: 1 }}>{value}</p>
        {sub && <p className="text-nw-500" style={{ fontSize: 12, marginTop: 6 }}>{sub}</p>}
      </div>
    </Card>
  )
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card padding={false}>
      <div style={{ padding: 20 }}>
        <p className="text-nw-100" style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>{title}</p>
        {children}
      </div>
    </Card>
  )
}

function numeric(subs: FeedbackSubmission[], id: string): number[] {
  return subs.map((s) => s.answers?.[id]).filter((v): v is number => typeof v === 'number')
}
function avg(nums: number[]): number {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0
}

export function FeedbackOverview({
  form,
  submissions,
}: {
  form: FeedbackForm
  submissions: FeedbackSubmission[]
}) {
  const questions = form.questions?.items ?? []

  const overall = submissions.map((s) => s.overall_rating).filter((v): v is number => typeof v === 'number')
  const avgOverall = avg(overall)

  const npsQ = questions.find((q) => q.type === 'nps')
  const npsScores = npsQ ? numeric(submissions, npsQ.id) : []
  const promoters = npsScores.filter((n) => n >= 9).length
  const passives = npsScores.filter((n) => n >= 7 && n <= 8).length
  const detractors = npsScores.filter((n) => n <= 6).length
  const nps = npsScores.length ? Math.round(((promoters - detractors) / npsScores.length) * 100) : null

  const lastResponse = submissions[0]?.created_at ?? null // page passes newest-first

  // Responses over time (by day)
  const overTime = useMemo(() => {
    const byDay = new Map<string, number>()
    for (const s of submissions) {
      const key = format(new Date(s.created_at), 'yyyy-MM-dd')
      byDay.set(key, (byDay.get(key) ?? 0) + 1)
    }
    return Array.from(byDay.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([day, count]) => ({ label: format(new Date(day), 'd MMM'), value: count }))
  }, [submissions])

  // Overall rating distribution (1-5)
  const overallDist = useMemo(() => {
    const maxStars = questions.find((q) => q.type === 'star')?.maxStars ?? 5
    return Array.from({ length: maxStars }, (_, i) => i + 1).map((star) => ({
      label: `${star}★`,
      value: overall.filter((v) => v === star).length,
    }))
  }, [overall, questions])

  const ratingQuestions = questions.filter((q) => q.type === 'star' || q.type === 'nps')
  const multiQuestions = questions.filter((q) => q.type === 'multi')

  return (
    <div className="flex flex-col gap-4">
      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Responses" value={submissions.length} />
        <StatCard label="Avg overall rating" value={overall.length ? avgOverall.toFixed(1) : '—'} sub={overall.length ? `${overall.length} rated / 5` : 'No ratings yet'} />
        <StatCard label="Net Promoter Score" value={nps != null ? nps : '—'} sub={npsScores.length ? `${promoters} promoters · ${detractors} detractors` : 'No NPS data'} />
        <StatCard label="Last response" value={lastResponse ? format(new Date(lastResponse), 'd MMM') : '—'} sub={lastResponse ? format(new Date(lastResponse), 'yyyy') : undefined} />
      </div>

      {submissions.length === 0 ? (
        <Card>
          <p className="text-nw-400 text-center" style={{ padding: '40px 0' }}>
            No responses yet — charts will populate as members complete this questionnaire.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Responses over time */}
            <Panel title="Responses over time">
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={overTime} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fbGold" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={GOLD} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={GOLD} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'rgba(255,255,255,0.25)', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} width={36} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: 'rgba(255,255,255,0.08)' }} />
                  <Area type="monotone" dataKey="value" name="Responses" stroke={GOLD} strokeWidth={2.5} fill="url(#fbGold)" dot={overTime.length <= 14 ? { fill: GOLD, r: 3 } : false} />
                </AreaChart>
              </ResponsiveContainer>
            </Panel>

            {/* Overall rating distribution */}
            <Panel title="Overall rating distribution">
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={overallDist} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'rgba(255,255,255,0.25)', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} width={36} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                  <Bar dataKey="value" name="Responses" radius={[6, 6, 0, 0]}>
                    {overallDist.map((_, i) => (
                      <Cell key={i} fill={GOLD} fillOpacity={0.45 + (i / overallDist.length) * 0.55} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Panel>
          </div>

          {/* NPS breakdown */}
          {npsScores.length > 0 && (
            <Panel title="Recommendation (NPS) breakdown">
              <div className="flex items-center gap-4 mb-3">
                <span className="text-nw-100" style={{ fontSize: 28, fontWeight: 700 }}>{nps}</span>
                <span className="text-nw-400" style={{ fontSize: 13 }}>from {npsScores.length} response{npsScores.length !== 1 ? 's' : ''}</span>
              </div>
              <div className="flex h-3 w-full rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
                <div style={{ width: `${(detractors / npsScores.length) * 100}%`, background: '#ef4444' }} title={`Detractors: ${detractors}`} />
                <div style={{ width: `${(passives / npsScores.length) * 100}%`, background: '#f59e0b' }} title={`Passives: ${passives}`} />
                <div style={{ width: `${(promoters / npsScores.length) * 100}%`, background: '#22c55e' }} title={`Promoters: ${promoters}`} />
              </div>
              <div className="flex flex-wrap gap-4 mt-3" style={{ fontSize: 12 }}>
                <span className="text-nw-300"><span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5" style={{ background: '#22c55e' }} />Promoters (9–10): {promoters}</span>
                <span className="text-nw-300"><span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5" style={{ background: '#f59e0b' }} />Passives (7–8): {passives}</span>
                <span className="text-nw-300"><span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5" style={{ background: '#ef4444' }} />Detractors (0–6): {detractors}</span>
              </div>
            </Panel>
          )}

          {/* Ratings by question + multi-choice tallies */}
          {(ratingQuestions.length > 0 || multiQuestions.length > 0) && (
            <Panel title="By question">
              <div className="flex flex-col gap-5">
                {ratingQuestions.map((q) => {
                  const nums = numeric(submissions, q.id)
                  const max = q.type === 'nps' ? 10 : q.maxStars ?? 5
                  const a = avg(nums)
                  return (
                    <div key={q.id}>
                      <div className="flex items-center justify-between gap-4 mb-1.5">
                        <span className="text-nw-300" style={{ fontSize: 13 }}>{q.label}</span>
                        <span className="text-nw-100" style={{ fontSize: 13, fontWeight: 700 }}>{nums.length ? `${a.toFixed(1)} / ${max}` : '—'}</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[rgba(255,255,255,0.08)] overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${nums.length ? (a / max) * 100 : 0}%`, background: `linear-gradient(90deg, #967705, ${GOLD})` }} />
                      </div>
                    </div>
                  )
                })}
                {multiQuestions.map((q) => {
                  const counts = (q.options ?? []).map((opt) => ({
                    opt,
                    count: submissions.filter((r) => Array.isArray(r.answers?.[q.id]) && (r.answers[q.id] as string[]).includes(opt)).length,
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
            </Panel>
          )}
        </>
      )}
    </div>
  )
}
