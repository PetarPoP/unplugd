import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { BottomNav } from '../components/BottomNav'
import { PencilIcon, UserPlusIcon } from '../components/icons'
import { Avatar, CountUsdc, DuelButton, IconLink, MonoLabel, Screen } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { type Pool as PoolData, useCrew, usePool } from '../lib/data'
import { usdc as toUnits } from '../lib/solana/amount'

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

function PoolScreen({ pool }: { pool: PoolData }) {
  const { t, usdc } = useI18n()
  const players = useCrew()
  const [goalLabel, setGoalLabel] = useState(pool.goalLabel)
  const [goal, setGoal] = useState(Number(pool.goal / 1_000_000n))
  const goalUnits = toUnits(goal)
  const progress = goalUnits > 0n ? Number((pool.collected * 100n) / goalUnits) : 0
  const byPaid = [...players].sort((a, b) => Number(b.paidToPool - a.paidToPool))

  return (
    <Screen desktop="wide" className="gap-3.5 px-5 pt-[18px] pb-[104px] lg:grid lg:grid-cols-2 lg:content-start lg:items-start lg:gap-5">
      <header className="flex items-center justify-between lg:col-span-2">
        <div className="flex flex-col gap-0.5">
          <MonoLabel>{t.pool.players(players.length)}</MonoLabel>
          <h1 className="m-0 font-display text-[30px] font-bold">{pool.name}</h1>
        </div>
        <IconLink to="/challenge/new" label={t.pool.invite}>
          <UserPlusIcon size={20} />
        </IconLink>
      </header>

      <section aria-label={t.pool.goalAria} className="flex flex-col gap-3 rounded-[28px] bg-lime p-[18px] text-on-accent">
        <label htmlFor="goal" className="font-mono text-[11px] font-bold tracking-[1.5px]">
          {t.pool.savingFor}
        </label>
        <div className="flex h-[52px] items-center gap-2 rounded-2xl bg-on-accent/8 px-3.5">
          <input
            id="goal"
            type="text"
            placeholder={t.pool.goalPlaceholder}
            value={goalLabel}
            onChange={(e) => setGoalLabel(e.target.value)}
            className="min-w-0 flex-1 bg-transparent font-display text-2xl font-extrabold text-on-accent outline-none"
          />
          <PencilIcon size={18} />
        </div>
        <div className="flex items-end justify-between gap-2.5">
          <span className="font-display text-[52px] leading-[0.9] font-extrabold tracking-[-1.5px]">
            <CountUsdc amount={pool.collected} /> <span className="text-lg tracking-normal">USDC</span>
          </span>
          <label className="flex h-10 items-center gap-1.5 rounded-full bg-on-accent/8 px-3 text-[13px] font-semibold">
            {t.pool.target}
            <input
              type="number"
              min={1}
              aria-label={t.pool.targetAria}
              value={goal}
              onChange={(e) => setGoal(Number(e.target.value))}
              className="w-[52px] bg-transparent font-display text-xl font-extrabold text-on-accent outline-none"
            />
          </label>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-on-accent/12">
          <div className="grow-x h-3 rounded-full bg-white/85 motion-safe:transition-[width] motion-safe:duration-300" style={{ width: `${Math.min(progress, 100)}%` }} />
        </div>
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
      <BottomNav />
    </Screen>
  )
}
