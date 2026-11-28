import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { BottomNav } from '../components/BottomNav'
import { PencilIcon, UserPlusIcon } from '../components/icons'
import { Avatar, ChallengeButton, MonoLabel, Screen } from '../components/ui'
import { accusative, players, pool } from '../lib/mock'
import { formatUsdc, usdc } from '../lib/solana/amount'

export const Route = createFileRoute('/pool')({ component: Pool })

function Pool() {
  const [goalLabel, setGoalLabel] = useState(pool.goalLabel)
  const [goal, setGoal] = useState(Number(pool.goal / 1_000_000n))
  const goalUnits = usdc(goal)
  const progress = goalUnits > 0n ? Number((pool.collected * 100n) / goalUnits) : 0
  const byPaid = [...players].sort((a, b) => Number(b.paidToPool - a.paidToPool))

  return (
    <Screen className="gap-3.5 px-5 pt-[18px] pb-[104px]">
      <header className="flex items-center justify-between">
        <div className="flex flex-col gap-0.5">
          <MonoLabel>POOL · {players.length} IGRAČA</MonoLabel>
          <h1 className="m-0 font-display text-[30px] font-bold">{pool.name}</h1>
        </div>
        <Link
          to="/izazov/novi"
          aria-label="Pozovi prijatelja"
          className="flex size-11 items-center justify-center rounded-full bg-card text-ink"
        >
          <UserPlusIcon size={20} />
        </Link>
      </header>

      <section aria-label="Cilj poola" className="flex flex-col gap-3 rounded-[28px] bg-lime p-[18px] text-ink">
        <label htmlFor="goal" className="font-mono text-[11px] font-bold tracking-[1.5px]">
          SKUPLJAMO ZA
        </label>
        <div className="flex h-[52px] items-center gap-2 rounded-2xl bg-ink/8 px-3.5">
          <input
            id="goal"
            type="text"
            placeholder="Upiši cilj, npr. karting"
            value={goalLabel}
            onChange={(e) => setGoalLabel(e.target.value)}
            className="min-w-0 flex-1 bg-transparent font-display text-2xl font-extrabold text-ink outline-none"
          />
          <PencilIcon size={18} />
        </div>
        <div className="flex items-end justify-between gap-2.5">
          <span className="font-display text-[52px] leading-[0.9] font-extrabold tracking-[-1.5px]">
            {formatUsdc(pool.collected)} <span className="text-lg tracking-normal">USDC</span>
          </span>
          <label className="flex h-10 items-center gap-1.5 rounded-full bg-ink/8 px-3 text-[13px] font-semibold">
            cilj
            <input
              type="number"
              min={1}
              aria-label="Ciljani iznos u USDC"
              value={goal}
              onChange={(e) => setGoal(Number(e.target.value))}
              className="w-[52px] bg-transparent font-display text-xl font-extrabold text-ink outline-none"
            />
          </label>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-ink/12">
          <div className="h-3 rounded-full bg-canvas" style={{ width: `${Math.min(progress, 100)}%` }} />
        </div>
      </section>

      <section aria-label="Igrači u poolu" className="rounded-3xl bg-card px-3.5 pt-3.5 pb-1.5">
        <h2 className="mx-1 mt-0 mb-1.5 font-display text-[22px] font-bold">Tko je ubacio</h2>
        <ul className="m-0 list-none p-0">
          {byPaid.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-1 py-2">
              <Avatar initial={p.initial} tone={p.tone} />
              <span className="flex flex-1 flex-col">
                <span className="text-[15px] font-semibold">{p.name}</span>
                <span className="text-xs text-muted">{p.daysOver} dana preko</span>
              </span>
              <span className={`font-display text-xl font-bold text-danger ${p.isMe ? 'mr-14' : ''}`}>
                +{formatUsdc(p.paidToPool)}
              </span>
              {!p.isMe && <ChallengeButton friendId={p.id} name={accusative[p.id] ?? p.name} />}
            </li>
          ))}
        </ul>
      </section>
      <BottomNav />
    </Screen>
  )
}
