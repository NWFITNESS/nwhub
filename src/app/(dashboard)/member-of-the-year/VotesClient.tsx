'use client'

import { useMemo, useState } from 'react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Th, Td } from '@/components/ui/Table'

export interface Vote {
  id: string
  nominee_name: string
  reasoning: string
  award_year: number
  created_at: string
}

export function VotesClient({ votes }: { votes: Vote[] }) {
  const years = useMemo(
    () => Array.from(new Set(votes.map((v) => v.award_year))).sort((a, b) => b - a),
    [votes],
  )
  const [year, setYear] = useState<number>(years[0] ?? new Date().getFullYear())

  const forYear = useMemo(
    () => votes.filter((v) => v.award_year === year),
    [votes, year],
  )

  // Leaderboard: votes tallied per nominee (case-insensitive match on name).
  const leaderboard = useMemo(() => {
    const map = new Map<string, { name: string; count: number }>()
    for (const v of forYear) {
      const key = v.nominee_name.trim().toLowerCase()
      const existing = map.get(key)
      if (existing) existing.count += 1
      else map.set(key, { name: v.nominee_name.trim(), count: 1 })
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count)
  }, [forYear])

  function fmtDate(iso: string) {
    const d = new Date(iso)
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  }

  function exportCsv() {
    const esc = (s: string) => `"${String(s).replace(/"/g, '""')}"`
    const header = ['Nominee', 'Reasoning', 'Submitted']
    const lines = forYear.map((v) =>
      [esc(v.nominee_name), esc(v.reasoning), esc(fmtDate(v.created_at))].join(','),
    )
    const csv = [header.join(','), ...lines].join('\n')
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `member-of-the-year-${year}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Awards"
        title="Member of the"
        titleGold="Year"
        description={`${forYear.length} vote${forYear.length === 1 ? '' : 's'} for ${year}`}
        actions={
          <div className="flex items-center gap-2">
            {years.length > 1 && (
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="rounded-lg border border-[rgba(255,255,255,0.1)] bg-nw-800 text-sm text-nw-200"
                style={{ padding: '9px 12px' }}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}
            <Button variant="gold" size="md" onClick={exportCsv} disabled={forYear.length === 0}>
              Export CSV
            </Button>
          </div>
        }
      />

      {/* Leaderboard */}
      <div className="overflow-hidden rounded-2xl border border-[rgba(255,255,255,0.08)] bg-nw-750">
        <div
          className="border-b border-[rgba(255,255,255,0.08)]"
          style={{ padding: '14px 20px' }}
        >
          <span className="text-[11px] font-bold uppercase tracking-[1.2px] text-nw-400">
            Leaderboard
          </span>
        </div>
        {leaderboard.length === 0 ? (
          <p className="text-center text-nw-400" style={{ padding: '40px 20px' }}>
            No votes in yet.
          </p>
        ) : (
          <div className="flex flex-col">
            {leaderboard.map((row, i) => (
              <div
                key={row.name}
                className="flex items-center justify-between border-b border-[rgba(255,255,255,0.05)] last:border-0"
                style={{ padding: '12px 20px' }}
              >
                <div className="flex items-center gap-3">
                  <span
                    className="inline-flex items-center justify-center rounded-full text-xs font-bold"
                    style={{
                      width: 24,
                      height: 24,
                      background: i === 0 ? 'rgba(212,160,23,0.18)' : 'rgba(255,255,255,0.06)',
                      color: i === 0 ? '#d4a017' : '#8296b4',
                    }}
                  >
                    {i + 1}
                  </span>
                  <span className="text-sm font-medium text-nw-100">{row.name}</span>
                </div>
                <span className="text-sm font-semibold text-gold-300">
                  {row.count} vote{row.count === 1 ? '' : 's'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* All submissions */}
      <div className="overflow-hidden rounded-2xl border border-[rgba(255,255,255,0.08)] bg-nw-750">
        <div className="w-full overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <Th>Nominee</Th>
                <Th>Reasoning</Th>
                <Th>Submitted</Th>
              </tr>
            </thead>
            <tbody>
              {forYear.length === 0 ? (
                <tr>
                  <td colSpan={3}>
                    <p className="px-5 py-14 text-center text-nw-400">No votes yet.</p>
                  </td>
                </tr>
              ) : (
                forYear.map((v) => (
                  <tr key={v.id} className="transition-colors hover:bg-[rgba(255,255,255,0.04)]">
                    <Td className="whitespace-nowrap font-medium text-nw-100">
                      {v.nominee_name}
                    </Td>
                    <Td className="text-nw-300">{v.reasoning}</Td>
                    <Td className="whitespace-nowrap text-nw-400">{fmtDate(v.created_at)}</Td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
