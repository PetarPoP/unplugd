import { Link, createFileRoute } from '@tanstack/react-router'
import { BottomNav } from '../components/BottomNav'
import { DesktopHeader } from '../components/DesktopHeader'
import { EmptyState } from '../components/EmptyState'
import { GiftIcon, SettingsIcon } from '../components/icons'
import { Avatar, BalancePill, CountUsdc, DuelButton, IconLink, LimitBar, MonoLabel, Screen, StreakPill } from '../components/ui'
import { useEffect, type CSSProperties } from 'react'
import { tellAppAboutChallenge } from '../lib/androidApp'
import { formatMinutes } from '../lib/format'
import { useI18n } from '../lib/i18n'
import { type Challenge, type Player, useCrew, useMyChallenge, usePool } from '../lib/data'
import { useCountUp } from '../lib/motion'

export const Route = createFileRoute('/home')({
  // Reads Solana data, which only exists in the browser (AGENTS.md §6.2).
  ssr: false,
  component: Home,
})

const percentLeft = (minutes: number, c: Challenge) => Math.round((minutes / c.dailyLimitMin) * 100)
const daysLeft = (c: Challenge) => c.days - c.day

function Home() {
  const challenge = useMyChallenge()
  // The creator never passes /j/<code>; tell the Android app here, while the challenge
  // can still be reported (the app drops finished ones, so sending those would bounce).
  const code = challenge?.reportable ? challenge.inviteCode : undefined
  useEffect(() => {
    if (code) tellAppAboutChallenge(code)
  }, [code])
  if (!challenge) return <EmptyState kind="challenge" />
  return (
    <>
      <div className="lg:hidden">
        <HomeMobile challenge={challenge} />
      </div>
      <div className="hidden lg:block">
        <HomeDesktop challenge={challenge} />
      </div>
    </>
  )
}

function HomeMobile({ challenge }: { challenge: Challenge }) {
  const { t } = useI18n()
  return (
    <Screen className="gap-[18px] px-5 pt-[18px] pb-[104px]">
      <header className="flex items-center justify-between gap-2">
        <span className="font-mono text-[13px] font-bold tracking-[1px] text-muted">
          {t.home.dayOf(challenge.day, challenge.days)}
        </span>
        <div className="flex gap-2">
          <StreakPill days={challenge.streak} />
          <BalancePill amount={challenge.myBalance} />
          <IconLink to="/settings" label={t.nav.settings}>
            <SettingsIcon size={20} />
          </IconLink>
        </div>
      </header>

      <section aria-label={t.home.leftToday} className="flex flex-col items-center gap-3 pt-1 pb-0.5 text-center">
        <span className="font-mono text-xs font-bold tracking-[2px] text-green">{t.home.leftToday}</span>
        <BigMinutes challenge={challenge} className="text-[136px] tracking-[-3px]" unitClass="text-4xl" />
        {challenge.leftTodayMin !== null && <LimitBar percentLeft={percentLeft(challenge.leftTodayMin, challenge)} />}
        <HistoryDots challenge={challenge} />
      </section>

      <TeamToday challenge={challenge} />
      <PoolCard />
      <BottomNav />
    </Screen>
  )
}

function HomeDesktop({ challenge }: { challenge: Challenge }) {
  const { t } = useI18n()
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <DesktopHeader />
      <main className="stagger mx-auto flex w-full max-w-[1120px] flex-1 flex-wrap items-center gap-10 px-[clamp(16px,4vw,48px)] pt-8 pb-14">
        <section aria-label={t.home.leftToday} className="flex min-w-0 flex-[1_1_420px] flex-col items-center gap-[18px] text-center">
          <span className="font-mono text-[13px] font-bold tracking-[2px] text-muted">
            {t.home.dayOf(challenge.day, challenge.days)} · {challenge.mode}
          </span>
          <span className="font-mono text-[13px] font-bold tracking-[2px] text-green">{t.home.leftToday}</span>
          <BigMinutes challenge={challenge} className="text-[clamp(120px,14vw,200px)] tracking-[-4px]" unitClass="text-[0.26em]" />
          {challenge.leftTodayMin !== null && (
            <LimitBar
              percentLeft={percentLeft(challenge.leftTodayMin, challenge)}
              className="w-[min(380px,100%)] gap-1.5"
              segment="h-3.5"
            />
          )}
          <Link
            to="/challenge/new"
            className="mt-2 flex min-h-[58px] items-center justify-center rounded-full bg-lime px-[30px] font-display text-[22px] font-extrabold text-on-accent"
          >
            {t.home.newChallenge}
          </Link>
        </section>
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-3.5">
          <TeamToday challenge={challenge} />
          <PoolCard showIcon={false} />
        </div>
      </main>
    </div>
  )
}

function BigMinutes({ challenge, className, unitClass }: { challenge: Challenge; className: string; unitClass: string }) {
  const { t } = useI18n()
  // Null until the phone reports today's minutes (T24).
  const minutes = useCountUp(challenge.leftTodayMin ?? 0)
  return (
    <span className={`font-display leading-[0.85] font-extrabold tabular-nums ${className}`}>
      {challenge.leftTodayMin === null ? '—' : minutes}
      <span className={`font-bold tracking-normal text-muted ${unitClass}`}> {t.common.min}</span>
    </span>
  )
}

function HistoryDots({ challenge }: { challenge: Challenge }) {
  const { t } = useI18n()
  const lost = challenge.history.filter((d) => d === 'lost').length
  const won = challenge.history.filter((d) => d === 'won').length
  return (
    <div role="img" aria-label={t.home.history(lost, won, challenge.day, daysLeft(challenge))} className="mt-1 flex gap-[5px]">
      {challenge.history.map((d, i) => (
        <span
          key={i}
          style={{ '--i': i } as CSSProperties}
          className={`pop size-3 rounded-full ${
            d === 'lost' ? 'bg-peach' : d === 'won' ? 'bg-lime' : d === 'today' ? 'border-2 border-green' : 'bg-track'
          }`}
        />
      ))}
    </div>
  )
}

function minutesColor(p: Player) {
  if (p.leftTodayMin === null) return 'text-muted'
  if (p.leftTodayMin < 0) return 'text-danger'
  if (p.leftTodayMin < 30) return 'text-amber'
  return 'text-green'
}

function TeamToday({ challenge }: { challenge: Challenge }) {
  const { t } = useI18n()
  // Most minutes left first; players without minutes yet go last.
  const ranked = [...useCrew()].sort((a, b) => (b.leftTodayMin ?? -Infinity) - (a.leftTodayMin ?? -Infinity) || 0)
  return (
    <section aria-label={t.home.teamToday} className="flex flex-col rounded-3xl bg-card px-3.5 pt-3.5 pb-2 lg:rounded-[28px] lg:px-[18px] lg:pt-[18px]">
      <div className="flex items-center justify-between px-1 pb-2">
        <h2 className="m-0 font-display text-[22px] font-bold lg:text-2xl">{t.home.teamToday}</h2>
        <MonoLabel className="tracking-[1px]">{t.home.daysLeft(daysLeft(challenge))}</MonoLabel>
      </div>
      <ol className="stagger m-0 flex list-none flex-col p-0">
        {ranked.map((p, i) => (
          <li key={p.id} className={`flex items-center gap-3 px-1 py-2 ${p.isMe ? 'rounded-2xl bg-track' : ''}`}>
            <span className={`w-[18px] font-display text-lg font-bold ${i === 0 ? 'text-amber' : 'text-muted'}`}>
              {i + 1}
            </span>
            <Avatar initial={p.initial} tone={p.tone} />
            <span className="flex flex-1 flex-col">
              <span className="text-[15px] font-semibold">{p.isMe ? t.common.you : p.name}</span>
              <span className={`text-xs ${p.leftTodayMin !== null && p.leftTodayMin < 0 ? 'text-danger' : 'text-muted'}`}>
                {p.leftTodayMin === null ? t.home.noMinutesYet : p.leftTodayMin < 0 ? t.home.overLimit : t.home.leftTodayShort}
              </span>
            </span>
            <span className={`font-display text-[22px] font-bold ${minutesColor(p)} ${p.isMe ? 'mr-14' : ''}`}>
              {formatMinutes(p.leftTodayMin)}
            </span>
            {!p.isMe && <DuelButton player={p} />}
          </li>
        ))}
      </ol>
    </section>
  )
}

function PoolCard({ showIcon = true }: { showIcon?: boolean }) {
  const { t, usdc } = useI18n()
  const pool = usePool()
  if (!pool) return null
  return (
    <Link to="/pool" className="flex min-h-16 items-center gap-3.5 rounded-[22px] bg-lime-soft px-[18px] text-ink">
      {showIcon && (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime text-on-accent">
          <GiftIcon size={20} />
        </span>
      )}
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="text-xs font-semibold text-green">{t.home.poolSavingFor}</span>
        <span className="font-display text-xl font-bold">{pool.goalLabel}</span>
      </span>
      <span className="font-display text-xl font-bold">
        <CountUsdc amount={pool.collected} />
        <span className="text-[15px] text-muted">
          {' '}
          / {usdc(pool.goal)}
          {showIcon ? '' : ' USDC'}
        </span>
      </span>
    </Link>
  )
}
