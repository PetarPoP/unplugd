import { createFileRoute, notFound } from '@tanstack/react-router'
import { useState } from 'react'
import { BoltIcon, CheckIcon } from '../components/icons'
import { Avatar, BackButton, MonoLabel, NumberField, PrimaryCta, Screen } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { players } from '../lib/mock'
import { usdc as toUnits } from '../lib/solana/amount'

export const Route = createFileRoute('/duel/$friendId')({
  loader: ({ params }) => {
    const friend = players.find((p) => p.id === params.friendId && !p.isMe)
    if (!friend) throw notFound()
    return { friend }
  },
  component: Duel,
})

function Duel() {
  const { t, usdc } = useI18n()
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
            {me && <Avatar initial={me.initial} tone={me.tone} size={80} className="border-4 border-canvas font-display text-[32px] font-extrabold" />}
            <span className="z-[1] -mx-2.5 flex size-11 items-center justify-center rounded-full border-4 border-canvas bg-lavender text-on-accent">
              <BoltIcon filled size={20} />
            </span>
            <Avatar initial={friend.initial} tone={friend.tone} size={80} className="border-4 border-canvas font-display text-[32px] font-extrabold" />
          </div>
          <h1 className="m-0 font-display text-[34px] font-extrabold">{t.duel.title(friend)}</h1>
          <p className="m-0 text-[15px] text-ink-soft">{t.duel.subtitle}</p>
        </header>

        <div role="radiogroup" aria-label={t.duel.gamemode} className="flex flex-col gap-2">
          <MonoLabel>{t.duel.gamemode}</MonoLabel>
          <button
            type="button"
            role="radio"
            aria-checked="true"
            className="flex min-h-[60px] items-center gap-3 rounded-[20px] border-2 border-green bg-lime-soft px-4 text-left text-ink"
          >
            <span className="flex flex-1 flex-col">
              <span className="font-display text-[22px] font-bold">{t.duel.sotDuel}</span>
              <span className="text-xs text-muted">{t.duel.sotDuelRules}</span>
            </span>
            <span className="flex size-6 items-center justify-center rounded-full bg-lime text-on-accent">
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
            <span className="flex-1 font-display text-[22px] font-bold">{t.modes.placeholderName(2)}</span>
            <span className="font-mono text-[11px] font-bold tracking-[1px]">{t.modes.soon}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-2">
            <label htmlFor="duel-stake">
              <MonoLabel>{t.newChallenge.stake}</MonoLabel>
            </label>
            <NumberField id="duel-stake" value={stake} onChange={setStake} unit="USDC" min={1} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="duel-days">
              <MonoLabel>{t.newChallenge.duration}</MonoLabel>
            </label>
            <NumberField id="duel-days" value={days} onChange={setDays} unit={t.common.days(days)} min={1} />
          </div>
        </div>
      </div>

      {/* T18: duel transaction goes here */}
      <PrimaryCta to="/home" tone="lavender">
        <BoltIcon filled size={20} />
        {t.duel.send(usdc(toUnits(stake)))}
      </PrimaryCta>
    </Screen>
  )
}
