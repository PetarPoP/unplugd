import { createFileRoute } from '@tanstack/react-router'
import type { CSSProperties } from 'react'
import { EmptyState } from '../components/EmptyState'
import { BottomNav } from '../components/BottomNav'
import { CountUsdc, Screen } from '../components/ui'
import { formatMinutes } from '../lib/format'
import { useI18n } from '../lib/i18n'
import { type Challenge, useMyChallenge, useWeek } from '../lib/data'

export const Route = createFileRoute('/stats')({
  // Reads Solana data, which only exists in the browser (AGENTS.md §6.2).
  ssr: false,
  component: Stats,
})

const CHART_H = 120
const LIMIT_Y = 90 // px from the bottom for the limit line

function Stats() {
  const challenge = useMyChallenge()
  if (!challenge) return <EmptyState kind="challenge" />
  return <StatsScreen challenge={challenge} />
}

function StatsScreen({ challenge }: { challenge: Challenge }) {
  const { t } = useI18n()
  const stats = useWeek()
  const week = stats.minutes
  const pxPerMin = LIMIT_Y / challenge.dailyLimitMin
  const tiles = [
    { label: t.stats.staked, amount: challenge.stake, unit: true },
    { label: t.stats.toPool, amount: challenge.lostByMe, danger: true },
    { label: t.stats.stillYours, amount: challenge.myBalance },
    { label: t.stats.perDay, amount: challenge.perDay },
  ]
  const summary = [
    [t.stats.avgPerDay, formatMinutes(stats.avgPerDayMin)],
    [t.stats.daysWithin, `${stats.daysWithinLimit} / ${stats.daysTotal}`],
    [t.stats.longestStreak, `${stats.longestStreak} ${t.common.days(stats.longestStreak)}`],
  ]
  const todayIdx = week.length - 1

  return (
    <Screen desktop="wide" className="gap-3.5 px-5 pt-5 pb-[104px] lg:grid lg:grid-cols-2 lg:content-start lg:items-start lg:gap-5">
      <header className="flex flex-col gap-1 lg:col-span-2">
        <h1 className="m-0 font-display text-[34px] font-extrabold">{t.stats.title}</h1>
        <p className="m-0 text-[15px] text-muted">{t.stats.subtitle(challenge.mode, challenge.day, challenge.days)}</p>
      </header>

      <section aria-label={t.stats.stakeAria} className="stagger grid grid-cols-2 gap-2.5 lg:col-span-2 lg:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="flex flex-col gap-1 rounded-[22px] bg-card p-4">
            <span className="text-xs text-muted">{tile.label}</span>
            <span className={`font-display text-[28px] font-bold ${tile.danger ? 'text-danger' : ''}`}>
              <CountUsdc amount={tile.amount} />
              {tile.unit && ' USDC'}
            </span>
          </div>
        ))}
      </section>

      <section aria-label={t.stats.thisWeek} className="flex flex-col gap-3 rounded-3xl bg-card p-[18px]">
        <div className="flex items-baseline justify-between">
          <h2 className="m-0 font-display text-[22px] font-bold">{t.stats.thisWeek}</h2>
          <span className="text-xs text-muted">{t.stats.limit(challenge.dailyLimitMin / 60)}</span>
        </div>
        <div className="relative grid grid-cols-7 items-end gap-2.5" style={{ height: CHART_H }}>
          <div className="absolute inset-x-0 border-t-2 border-dashed border-dash" style={{ bottom: LIMIT_Y }} />
          {week.map((min, i) => (
            <div
              key={i}
              title={`${t.stats.weekdays[i]}: ${formatMinutes(min)}`}
              className={`grow-y rounded-[10px] ${
                i === todayIdx ? 'bg-lime' : min !== null && min > challenge.dailyLimitMin ? 'bg-peach' : 'bg-bar'
              }`}
              style={{ height: Math.min(CHART_H, Math.round((min ?? 0) * pxPerMin)), '--i': i } as CSSProperties}
            />
          ))}
        </div>
        <div className="grid grid-cols-7 gap-2.5 text-center text-[11px] text-muted">
          {t.stats.weekdays.map((d, i) => (
            <span key={d} className={i === todayIdx ? 'font-semibold text-green' : ''}>
              {d}
            </span>
          ))}
        </div>
      </section>

      <section aria-label={t.stats.summaryAria} className="rounded-3xl bg-card px-[18px] py-1">
        {summary.map(([k, v], i) => (
          <div
            key={k}
            className={`flex justify-between py-[13px] text-sm ${i < summary.length - 1 ? 'border-b border-violet-soft' : ''}`}
          >
            <span className="text-ink-soft">{k}</span>
            <span className="font-semibold">{v}</span>
          </div>
        ))}
      </section>
      <BottomNav />
    </Screen>
  )
}
