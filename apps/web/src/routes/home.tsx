import { Link, createFileRoute } from '@tanstack/react-router'
import { BottomNav } from '../components/BottomNav'
import { GiftIcon, PowerIcon } from '../components/icons'
import { Avatar, BalancePill, ChallengeButton, LimitBar, MonoLabel, Screen, StreakPill } from '../components/ui'
import { formatMinutes } from '../lib/format'
import { accusative, challenge, players, pool, type Player } from '../lib/mock'
import { formatUsdc } from '../lib/solana/amount'

export const Route = createFileRoute('/home')({ component: Home })

const percentLeft = Math.round((challenge.leftTodayMin / challenge.dailyLimitMin) * 100)
const daysLeft = challenge.days - challenge.day

function Home() {
  return (
    <>
      <div className="lg:hidden">
        <HomeMobile />
      </div>
      <div className="hidden lg:block">
        <HomeDesktop />
      </div>
    </>
  )
}

function HomeMobile() {
  return (
    <Screen className="gap-[18px] px-5 pt-[18px] pb-[104px]">
      <header className="flex items-center justify-between">
        <span className="font-mono text-[13px] font-bold tracking-[1px] text-muted">
          DAN {challenge.day} / {challenge.days}
        </span>
        <div className="flex gap-2">
          <StreakPill days={challenge.streak} />
          <BalancePill amount={challenge.myBalance} />
        </div>
      </header>

      <section aria-label="Preostalo danas" className="flex flex-col items-center gap-3 pt-1 pb-0.5 text-center">
        <span className="font-mono text-xs font-bold tracking-[2px] text-green">PREOSTALO DANAS</span>
        <BigMinutes className="text-[136px] tracking-[-3px]" unitClass="text-4xl" />
        <LimitBar percentLeft={percentLeft} />
        <HistoryDots />
      </section>

      <TeamToday />
      <PoolCard />
      <BottomNav />
    </Screen>
  )
}

function HomeDesktop() {
  const tabs = [
    { to: '/home', label: 'Početna' },
    { to: '/modovi', label: 'Modovi' },
    { to: '/pool', label: 'Pool' },
    { to: '/statistika', label: 'Statistika' },
  ] as const
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex flex-wrap items-center justify-between gap-4 px-[clamp(16px,4vw,48px)] py-[18px]">
        <span className="flex items-center gap-2.5 font-display text-[28px] font-extrabold">
          <span className="flex size-9 items-center justify-center rounded-full bg-lime text-ink">
            <PowerIcon size={18} />
          </span>
          unplugd
        </span>
        <nav aria-label="Glavna navigacija" className="flex gap-1 rounded-3xl bg-card p-1.5">
          {tabs.map((t) => (
            <Link
              key={t.to}
              to={t.to}
              className="flex min-h-11 items-center rounded-[18px] px-[18px] text-sm font-medium text-ink-soft"
              activeProps={{ className: 'bg-lime !text-ink font-semibold', 'aria-current': 'page' }}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="flex gap-2">
          <StreakPill days={challenge.streak} className="h-10" />
          <BalancePill amount={challenge.myBalance} className="h-10" />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[1120px] flex-1 flex-wrap items-center gap-10 px-[clamp(16px,4vw,48px)] pt-8 pb-14">
        <section aria-label="Preostalo danas" className="flex min-w-0 flex-[1_1_420px] flex-col items-center gap-[18px] text-center">
          <span className="font-mono text-[13px] font-bold tracking-[2px] text-muted">
            DAN {challenge.day} / {challenge.days} · {challenge.mode}
          </span>
          <span className="font-mono text-[13px] font-bold tracking-[2px] text-green">PREOSTALO DANAS</span>
          <BigMinutes className="text-[clamp(120px,14vw,200px)] tracking-[-4px]" unitClass="text-[0.26em]" />
          <LimitBar percentLeft={percentLeft} className="w-[min(380px,100%)] gap-1.5" segment="h-3.5" />
          <Link
            to="/izazov/novi"
            className="mt-2 flex min-h-[58px] items-center justify-center rounded-full bg-lime px-[30px] font-display text-[22px] font-extrabold text-ink"
          >
            + Novi izazov
          </Link>
        </section>
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-3.5">
          <TeamToday />
          <PoolCard showIcon={false} />
        </div>
      </main>
    </div>
  )
}

function BigMinutes({ className, unitClass }: { className: string; unitClass: string }) {
  return (
    <span className={`font-display leading-[0.85] font-extrabold ${className}`}>
      {challenge.leftTodayMin}
      <span className={`font-bold tracking-normal text-muted ${unitClass}`}> MIN</span>
    </span>
  )
}

function HistoryDots() {
  const lost = challenge.history.filter((d) => d === 'lost').length
  const won = challenge.history.filter((d) => d === 'won').length
  return (
    <div
      role="img"
      aria-label={`Izazov: ${lost} izgubljena dana, ${won} pobjede, danas dan ${challenge.day}, još ${daysLeft} dana`}
      className="mt-1 flex gap-[5px]"
    >
      {challenge.history.map((d, i) => (
        <span
          key={i}
          className={`size-3 rounded-full ${
            d === 'lost' ? 'bg-peach' : d === 'won' ? 'bg-lime' : d === 'today' ? 'border-2 border-green' : 'bg-track'
          }`}
        />
      ))}
    </div>
  )
}

function minutesColor(p: Player) {
  if (p.leftTodayMin < 0) return 'text-danger'
  if (p.leftTodayMin < 30) return 'text-amber'
  return 'text-green'
}

function TeamToday() {
  const ranked = [...players].sort((a, b) => b.leftTodayMin - a.leftTodayMin)
  return (
    <section aria-label="Ekipa danas" className="flex flex-col rounded-3xl bg-card px-3.5 pt-3.5 pb-2 lg:rounded-[28px] lg:px-[18px] lg:pt-[18px]">
      <div className="flex items-center justify-between px-1 pb-2">
        <h2 className="m-0 font-display text-[22px] font-bold lg:text-2xl">Ekipa danas</h2>
        <MonoLabel className="tracking-[1px]">JOŠ {daysLeft} DANA</MonoLabel>
      </div>
      <ol className="m-0 flex list-none flex-col p-0">
        {ranked.map((p, i) => (
          <li
            key={p.id}
            className={`flex items-center gap-3 px-1 py-2 ${p.isMe ? 'rounded-2xl bg-track' : ''}`}
          >
            <span className={`w-[18px] font-display text-lg font-bold ${i === 0 ? 'text-amber' : 'text-muted'}`}>
              {i + 1}
            </span>
            <Avatar initial={p.initial} tone={p.tone} />
            <span className="flex flex-1 flex-col">
              <span className="text-[15px] font-semibold">{p.name}</span>
              <span className={`text-xs ${p.leftTodayMin < 0 ? 'text-danger' : 'text-muted'}`}>
                {p.leftTodayMin < 0 ? 'preko limita' : 'ostalo danas'}
              </span>
            </span>
            <span className={`font-display text-[22px] font-bold ${minutesColor(p)} ${p.isMe ? 'mr-14' : ''}`}>
              {formatMinutes(p.leftTodayMin)}
            </span>
            {!p.isMe && <ChallengeButton friendId={p.id} name={accusative[p.id] ?? p.name} />}
          </li>
        ))}
      </ol>
    </section>
  )
}

function PoolCard({ showIcon = true }: { showIcon?: boolean }) {
  return (
    <Link
      to="/pool"
      className="flex min-h-16 items-center gap-3.5 rounded-[22px] bg-lime-soft px-[18px] text-ink"
    >
      {showIcon && (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime text-ink">
          <GiftIcon size={20} />
        </span>
      )}
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="text-xs font-semibold text-green">Pool skuplja za</span>
        <span className="font-display text-xl font-bold">{pool.goalLabel}</span>
      </span>
      <span className="font-display text-xl font-bold">
        {formatUsdc(pool.collected)}
        <span className="text-[15px] text-muted"> / {formatUsdc(pool.goal)}{showIcon ? '' : ' USDC'}</span>
      </span>
    </Link>
  )
}
