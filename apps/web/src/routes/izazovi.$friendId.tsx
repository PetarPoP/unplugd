import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { useState } from 'react'
import { BoltIcon, CheckIcon } from '../components/icons'
import { Avatar, BackButton, MonoLabel, NumberField, Screen } from '../components/ui'
import { accusative, players } from '../lib/mock'
import { formatUsdc, usdc } from '../lib/solana/amount'

export const Route = createFileRoute('/izazovi/$friendId')({
  loader: ({ params }) => {
    const friend = players.find((p) => p.id === params.friendId && !p.isMe)
    if (!friend) throw notFound()
    return { friend }
  },
  component: ChallengeFriend,
})

function ChallengeFriend() {
  const { friend } = Route.useLoaderData()
  const me = players.find((p) => p.isMe)
  const [stake, setStake] = useState(20)
  const [days, setDays] = useState(3)

  return (
    <Screen>
      <div className="flex flex-col gap-[18px] px-5 pt-4 pb-[110px]">
        <BackButton />
        <header className="flex flex-col items-center gap-2.5 text-center">
          <div className="flex items-center">
            {me && (
              <span className="rounded-full border-4 border-canvas">
                <BigAvatar initial={me.initial} tone="lime" />
              </span>
            )}
            <span className="z-[1] -mx-2.5 flex size-11 items-center justify-center rounded-full border-4 border-canvas bg-lavender text-ink">
              <BoltIcon filled size={20} />
            </span>
            <span className="rounded-full border-4 border-canvas">
              <BigAvatar initial={friend.initial} tone={friend.tone} />
            </span>
          </div>
          <h1 className="m-0 font-display text-[34px] font-extrabold">Izazovi {accusative[friend.id] ?? friend.name}</h1>
          <p className="m-0 text-[15px] text-ink-soft">Tko izgubi, plaća u pool ekipe.</p>
        </header>

        <div role="radiogroup" aria-label="Gamemode" className="flex flex-col gap-2">
          <MonoLabel>GAMEMODE</MonoLabel>
          <button
            type="button"
            role="radio"
            aria-checked="true"
            className="flex min-h-[60px] items-center gap-3 rounded-[20px] border-2 border-green bg-lime-soft px-4 text-left text-ink"
          >
            <span className="flex flex-1 flex-col">
              <span className="font-display text-[22px] font-bold">SOT dvoboj</span>
              <span className="text-xs text-muted">Isti limit za oboje, 1 na 1</span>
            </span>
            <span className="flex size-6 items-center justify-center rounded-full bg-lime text-ink">
              <CheckIcon size={14} />
            </span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked="false"
            aria-disabled="true"
            className="flex min-h-[60px] items-center gap-3 rounded-[20px] border-2 border-dashed border-violet-soft px-4 text-left text-muted"
          >
            <span className="flex-1 font-display text-[22px] font-bold">[NAZIV MODA 2]</span>
            <span className="font-mono text-[11px] font-bold tracking-[1px]">USKORO</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-2">
            <label htmlFor="cstake"><MonoLabel>ULOG</MonoLabel></label>
            <NumberField id="cstake" value={stake} onChange={setStake} unit="USDC" min={1} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="cdays"><MonoLabel>TRAJANJE</MonoLabel></label>
            <NumberField id="cdays" value={days} onChange={setDays} unit="dana" min={1} />
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-1/2 w-full max-w-[430px] -translate-x-1/2 bg-canvas px-5 pt-3 pb-[26px]">
        {/* T18: ovdje ide transakcija za dvoboj */}
        <Link
          to="/home"
          className="flex min-h-[60px] items-center justify-center gap-2.5 rounded-full bg-lavender font-display text-[22px] font-extrabold text-ink"
        >
          <BoltIcon filled size={20} />
          Pošalji izazov · {formatUsdc(usdc(stake))} USDC
        </Link>
      </div>
    </Screen>
  )
}

function BigAvatar({ initial, tone }: Parameters<typeof Avatar>[0]) {
  return (
    <span className="block font-display text-[32px] font-extrabold">
      <Avatar initial={initial} tone={tone} size={72} />
    </span>
  )
}
