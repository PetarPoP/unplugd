import { createFileRoute } from '@tanstack/react-router'
import { BottomNav } from '../components/BottomNav'
import { Screen } from '../components/ui'
import { challenge, stats, week } from '../lib/mock'
import { formatUsdc } from '../lib/solana/amount'

export const Route = createFileRoute('/statistika')({ component: Stats })

const dayNames = ['Pon', 'Uto', 'Sri', 'Čet', 'Pet', 'Sub', 'Ned']
const CHART_H = 120
const LIMIT_Y = 90 // px od dna za liniju limita
const pxPerMin = LIMIT_Y / challenge.dailyLimitMin

function Stats() {
  const tiles = [
    { label: 'Uloženo', value: `${formatUsdc(challenge.stake)} USDC` },
    { label: 'Otišlo u pool', value: formatUsdc(challenge.lostByMe), danger: true },
    { label: 'Još tvoje', value: formatUsdc(challenge.myBalance) },
    { label: 'Po danu', value: formatUsdc(challenge.perDay) },
  ]
  const todayIdx = week.length - 1

  return (
    <Screen className="gap-3.5 px-5 pt-5 pb-[104px]">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 font-display text-[34px] font-extrabold">Statistika</h1>
        <p className="m-0 text-[15px] text-muted">
          {challenge.mode} izazov · dan {challenge.day} od {challenge.days}
        </p>
      </header>

      <section aria-label="Ulog" className="grid grid-cols-2 gap-2.5">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col gap-1 rounded-[22px] bg-card p-4">
            <span className="text-xs text-muted">{t.label}</span>
            <span className={`font-display text-[28px] font-bold ${t.danger ? 'text-danger' : ''}`}>{t.value}</span>
          </div>
        ))}
      </section>

      <section aria-label="Ovaj tjedan" className="flex flex-col gap-3 rounded-3xl bg-card p-[18px]">
        <div className="flex items-baseline justify-between">
          <h2 className="m-0 font-display text-[22px] font-bold">Ovaj tjedan</h2>
          <span className="text-xs text-muted">limit {challenge.dailyLimitMin / 60}h</span>
        </div>
        <div className="relative grid grid-cols-7 items-end gap-2.5" style={{ height: CHART_H }}>
          <div className="absolute inset-x-0 border-t-2 border-dashed border-dash" style={{ bottom: LIMIT_Y }} />
          {week.map((min, i) => (
            <div
              key={i}
              title={`${dayNames[i]}: ${min} min`}
              className={`rounded-[10px] ${
                i === todayIdx ? 'bg-lime' : min > challenge.dailyLimitMin ? 'bg-peach' : 'bg-bar'
              }`}
              style={{ height: Math.min(CHART_H, Math.round(min * pxPerMin)) }}
            />
          ))}
        </div>
        <div className="grid grid-cols-7 gap-2.5 text-center text-[11px] text-muted">
          {dayNames.map((d, i) => (
            <span key={d} className={i === todayIdx ? 'font-semibold text-green' : ''}>
              {d}
            </span>
          ))}
        </div>
      </section>

      <section aria-label="Sažetak" className="rounded-3xl bg-card px-[18px] py-1">
        {[
          ['Prosjek po danu', stats.avgPerDay],
          ['Dani unutar limita', stats.daysWithinLimit],
          ['Najduži niz', stats.longestStreak],
        ].map(([k, v], i, arr) => (
          <div
            key={k}
            className={`flex justify-between py-[13px] text-sm ${i < arr.length - 1 ? 'border-b border-violet-soft' : ''}`}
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
