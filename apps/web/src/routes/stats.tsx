import { createFileRoute } from '@tanstack/react-router'
import { Component, type CSSProperties, type ReactNode, Suspense } from 'react'
import { EmptyState } from '../components/EmptyState'
import { BottomNav } from '../components/BottomNav'
import { CountUsdc, Screen } from '../components/ui'
import { formatMinutes } from '../lib/format'
import { useI18n } from '../lib/i18n'
import type { Messages } from '../lib/i18n/en'
import { chartWindow } from '../lib/solana/map'
import { type Challenge, type DayStat, useMyChallenge, useStats } from '../lib/data'

export const Route = createFileRoute('/stats')({
  // Reads Solana data, which only exists in the browser (AGENTS.md §6.2).
  ssr: false,
  component: Stats,
})

const CHART_H = 120
const LIMIT_Y = 90 // px from the bottom for the limit line
/** Days the chart shows; a longer challenge shows its latest days. */
const CHART_DAYS = 14

function Stats() {
  const challenge = useMyChallenge()
  if (!challenge) return <EmptyState kind="challenge" />
  return <StatsScreen challenge={challenge} />
}

function StatsScreen({ challenge }: { challenge: Challenge }) {
  const { t } = useI18n()
  // Free play has nothing at stake, so only the days count.
  const tiles =
    challenge.stake === 0n
      ? []
      : [
          { label: t.stats.staked, amount: challenge.stake, unit: true },
          { label: t.stats.toPool, amount: challenge.lostByMe, danger: true },
          { label: t.stats.stillYours, amount: challenge.myBalance },
          { label: t.stats.perDay, amount: challenge.perDay },
        ]

  return (
    <Screen desktop="wide" className="gap-3.5 px-5 pt-5 pb-[104px] lg:grid lg:grid-cols-2 lg:content-start lg:items-start lg:gap-5">
      <header className="flex flex-col gap-1 lg:col-span-2">
        <h1 className="m-0 font-display text-[34px] font-extrabold">{t.stats.title}</h1>
        <p className="m-0 text-[15px] text-muted">{t.stats.subtitle(challenge.mode, challenge.day, challenge.days)}</p>
      </header>

      {tiles.length === 0 ? (
        <p className="m-0 rounded-[22px] bg-lime-soft p-4 text-sm font-semibold text-green lg:col-span-2">
          {t.newChallenge.freeTitle} {t.newChallenge.freeBody}
        </p>
      ) : (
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
      )}

      {/* The day reports take a few RPC calls; the rest of the screen does not wait for them. */}
      <Quiet fallback={<p className="m-0 text-sm text-muted lg:col-span-2">{t.stats.daysFailed}</p>}>
        <Suspense fallback={<p className="m-0 text-sm text-muted lg:col-span-2">{t.stats.loadingDays}</p>}>
          <DayStats challenge={challenge} />
        </Suspense>
      </Quiet>
      <BottomNav />
    </Screen>
  )
}

/**
 * If the day reports cannot be read (e.g. the RPC rate-limits), Stats keeps the
 * stake tiles and says so, instead of turning into the error screen.
 */
class Quiet extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function barClass(d: DayStat, limit: number): string {
  if (d.result === 'today') return 'bg-lime'
  // A day never reported counts as lost at claim_refund, so it is over the limit too.
  const over = d.result === 'lost' || (d.minutes !== null && d.minutes > limit)
  return over ? 'bg-peach' : 'bg-bar'
}

function dayLabel(d: DayStat, t: Messages): string {
  if (d.minutes !== null) return t.stats.dayMinutes(d.day, formatMinutes(d.minutes))
  return t.stats.dayMinutes(d.day, d.result === 'lost' ? t.stats.lostUnreported : t.stats.noReport)
}

function DayStats({ challenge }: { challenge: Challenge }) {
  const { t } = useI18n()
  const stats = useStats(challenge)
  const window = chartWindow(stats.days.length, challenge.day, CHART_DAYS)
  const shown = stats.days.slice(window.from, window.to)
  const pxPerMin = LIMIT_Y / challenge.dailyLimitMin
  const summary = [
    [t.stats.avgPerDay, formatMinutes(stats.avgPerDayMin)],
    [t.stats.daysWithin, `${stats.daysWithinLimit} / ${stats.daysWithResult}`],
    [t.stats.longestStreak, `${stats.longestStreak} ${t.common.days(stats.longestStreak)}`],
  ]

  return (
    <>
      <section aria-label={t.stats.byDay} className="flex flex-col gap-3 rounded-3xl bg-card p-[18px]">
        <div className="flex items-baseline justify-between">
          <h2 className="m-0 font-display text-[22px] font-bold">
            {window.moved ? t.stats.lastDays : t.stats.byDay}
          </h2>
          <span className="text-xs text-muted">{t.stats.limit(formatMinutes(challenge.dailyLimitMin))}</span>
        </div>
        <div
          className="relative grid items-end gap-1.5"
          style={{ height: CHART_H, gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}
        >
          <div className="absolute inset-x-0 border-t-2 border-dashed border-dash" style={{ bottom: LIMIT_Y }} />
          {shown.map((d, i) => (
            <div
              key={d.day}
              role="img"
              aria-label={dayLabel(d, t)}
              title={dayLabel(d, t)}
              className={`grow-y rounded-[8px] ${barClass(d, challenge.dailyLimitMin)}`}
              style={{ height: Math.min(CHART_H, Math.max(4, Math.round((d.minutes ?? 0) * pxPerMin))), '--i': i } as CSSProperties}
            />
          ))}
        </div>
        <div
          className="grid gap-1.5 text-center text-[11px] text-muted"
          style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}
        >
          {shown.map((d) => (
            <span key={d.day} className={d.result === 'today' ? 'font-semibold text-green' : ''}>
              {t.stats.dayShort(d.day)}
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
    </>
  )
}
