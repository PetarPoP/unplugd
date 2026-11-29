import { createFileRoute } from '@tanstack/react-router'
import { Suspense } from 'react'
import { EmptyState } from '../components/EmptyState'
import { BottomNav } from '../components/BottomNav'
import { InviteButton } from '../components/Crew'
import { Payouts } from '../components/Payouts'
import { Avatar, CountUsdc, DuelButton, MonoLabel, Screen } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { type Challenge, type Pool as PoolData, useCrew, useMyChallenge, usePool } from '../lib/data'

export const Route = createFileRoute('/pool')({
  // Reads Solana data, which only exists in the browser (AGENTS.md §6.2).
  ssr: false,
  component: Pool,
})

function Pool() {
  const pool = usePool()
  if (!pool) return <EmptyState kind="pool" />
  return <PoolScreen pool={pool} />
}

/** Free play takes new players until the last day ends; a stake only on day 1 (the program's rule). */
function canJoin(challenge: Challenge, pool: PoolData) {
  const until = pool.address === '' ? challenge.endsAt : challenge.startsAt + challenge.daySeconds
  return Date.now() / 1000 < until
}

function PoolScreen({ pool }: { pool: PoolData }) {
  const { t, usdc } = useI18n()
  const players = useCrew()
  const challenge = useMyChallenge()
  const progress = pool.goal > 0n ? Number((pool.collected * 100n) / pool.goal) : 0
  const byPaid = [...players].sort((a, b) => Number(b.paidToPool - a.paidToPool))

  return (
    <Screen desktop="wide" className="gap-3.5 px-5 pt-[18px] pb-[104px] lg:grid lg:grid-cols-2 lg:content-start lg:items-start lg:gap-5">
      <header className="flex items-center justify-between lg:col-span-2">
        <div className="flex flex-col gap-0.5">
          <MonoLabel>{t.pool.players(players.length)}</MonoLabel>
          <h1 className="m-0 font-display text-[30px] font-bold">{pool.name}</h1>
        </div>
        {challenge && <InviteButton code={challenge.inviteCode} name={pool.goalLabel} open={canJoin(challenge, pool)} />}
      </header>

      <section aria-label={t.pool.goalAria} className="flex flex-col gap-3 rounded-[28px] bg-lime p-[18px] text-on-accent">
        <span className="font-mono text-[11px] font-bold tracking-[1.5px]">{t.pool.savingFor}</span>
        <span className="font-display text-2xl font-extrabold">{pool.goalLabel}</span>
        <div className="flex flex-wrap items-end justify-between gap-2.5">
          <span className="font-display text-[52px] leading-[0.9] font-extrabold tracking-[-1.5px]">
            <CountUsdc amount={pool.collected} /> <span className="text-lg tracking-normal">USDC</span>
          </span>
          <span className="pb-1 text-[13px] font-semibold">{t.pool.targetOf(usdc(pool.goal))}</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-on-accent/12">
          <div className="grow-x h-3 rounded-full bg-white/85 motion-safe:transition-[width] motion-safe:duration-300" style={{ width: `${Math.min(progress, 100)}%` }} />
        </div>
        {pool.paidOut > 0n && (
          <span className="text-[13px] font-semibold">{t.pool.paidOutLine(usdc(pool.paidOut), usdc(pool.collected - pool.paidOut))}</span>
        )}
      </section>

      <section aria-label={t.pool.playersAria} className="rounded-3xl bg-card px-3.5 pt-3.5 pb-1.5">
        <h2 className="mx-1 mt-0 mb-1.5 font-display text-[22px] font-bold">{t.pool.whoPaid}</h2>
        <ul className="stagger m-0 list-none p-0">
          {byPaid.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-1 py-2">
              <Avatar initial={p.initial} tone={p.tone} />
              <span className="flex flex-1 flex-col">
                <span className="text-[15px] font-semibold">{p.isMe ? t.common.you : p.name}</span>
                <span className="text-xs text-muted">{t.pool.daysOver(p.daysOver)}</span>
              </span>
              <span className={`font-display text-xl font-bold text-danger ${p.isMe ? 'mr-14' : ''}`}>
                +{usdc(p.paidToPool)}
              </span>
              {!p.isMe && <DuelButton player={p} />}
            </li>
          ))}
        </ul>
      </section>
      <Suspense fallback={null}>
        <Payouts pool={pool} />
      </Suspense>
      <BottomNav />
    </Screen>
  )
}
