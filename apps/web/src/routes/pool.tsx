import { createFileRoute } from '@tanstack/react-router'
import { Suspense } from 'react'
import { EmptyState } from '../components/EmptyState'
import { BottomNav } from '../components/BottomNav'
import { InviteButton } from '../components/Crew'
import { Payouts } from '../components/Payouts'
import { Avatar, CountUsdc, DuelButton, MonoLabel, Screen } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { type Challenge, type Player, type Pool as PoolData, useCrew, useMyChallenge, usePool } from '../lib/data'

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

/** The crew wallet: everything lost so far, and what was paid out of it. No target (T43). */
function Pot({ pool }: { pool: PoolData }) {
  const { t, usdc } = useI18n()
  return (
    <section aria-label={t.pool.goalAria} className="flex flex-col gap-3 rounded-[28px] bg-lime p-[18px] text-on-accent">
      <span className="font-mono text-[11px] font-bold tracking-[1.5px]">{t.pool.savingFor}</span>
      <span className="font-display text-2xl font-extrabold">{pool.goalLabel}</span>
      <span className="font-display text-[52px] leading-[0.9] font-extrabold tracking-[-1.5px]">
        <CountUsdc amount={pool.collected} /> <span className="text-lg tracking-normal">USDC</span>
      </span>
      {pool.paidOut > 0n && (
        <span className="text-[13px] font-semibold">{t.pool.paidOutLine(usdc(pool.paidOut), usdc(pool.collected - pool.paidOut))}</span>
      )}
    </section>
  )
}

/** Where the pot came from (T46): each player's lost days and what they paid in. */
function Ledger({ players, perDay, free }: { players: Player[]; perDay: bigint | null; free: boolean }) {
  const { t } = useI18n()
  return (
    <section aria-label={t.pool.playersAria} className="rounded-3xl bg-card px-3.5 pt-3.5 pb-1.5">
      <h2 className="mx-1 mt-0 mb-1.5 font-display text-[22px] font-bold">{free ? t.pool.whoWentOver : t.pool.whoPaid}</h2>
      <ul className="stagger m-0 list-none p-0">
        {/* Keep the numbers in one column: rows without a duel button leave its space, if any row has one. */}
        {players.map((p) => (
          <LedgerRow key={p.id} player={p} perDay={perDay} reserve={players.some((q) => q.canDuel) && !p.canDuel} />
        ))}
      </ul>
    </section>
  )
}

/** `perDay` null: free play, where the days over are the score. */
function LedgerRow({ player: p, perDay, reserve }: { player: Player; perDay: bigint | null; reserve: boolean }) {
  const { t, usdc } = useI18n()
  return (
    <li className="flex items-center gap-3 px-1 py-2">
      <Avatar initial={p.initial} tone={p.tone} />
      <span className="flex flex-1 flex-col">
        <span className="text-[15px] font-semibold">{p.isMe ? t.common.you : p.name}</span>
        <span className="text-xs text-muted">{t.pool.lostOn(p.lostDays)}</span>
      </span>
      <span className={`flex flex-col items-end ${reserve ? 'mr-14' : ''}`}>
        <span className="font-display text-xl font-bold text-danger">{perDay === null ? p.daysOver : `+${usdc(p.paidToPool)}`}</span>
        {perDay !== null && p.daysOver > 0 && <span className="text-[11px] text-muted">{t.pool.each(usdc(perDay))}</span>}
      </span>
      {p.canDuel && <DuelButton player={p} />}
    </li>
  )
}

function PoolScreen({ pool }: { pool: PoolData }) {
  const { t } = useI18n()
  const players = useCrew()
  const challenge = useMyChallenge()
  const free = pool.address === ''
  const byPaid = [...players].sort((a, b) => Number(b.paidToPool - a.paidToPool) || b.daysOver - a.daysOver)

  return (
    <Screen desktop="wide" className="gap-3.5 px-5 pt-[18px] pb-[104px] lg:grid lg:grid-cols-2 lg:content-start lg:items-start lg:gap-5">
      <header className="flex items-center justify-between lg:col-span-2">
        <div className="flex flex-col gap-0.5">
          <MonoLabel>{t.pool.players(players.length)}</MonoLabel>
          <h1 className="m-0 font-display text-[30px] font-bold">{pool.name}</h1>
        </div>
        {challenge && <InviteButton code={challenge.inviteCode} name={pool.goalLabel} open={canJoin(challenge, pool)} />}
      </header>

      {/* Free play has no money (T46): no pot and no payouts, only who went over. */}
      {!free && <Pot pool={pool} />}
      <Ledger players={byPaid} perDay={free ? null : (challenge?.perDay ?? null)} free={free} />
      {!free && (
        <Suspense fallback={null}>
          <Payouts pool={pool} />
        </Suspense>
      )}
      <BottomNav />
    </Screen>
  )
}
