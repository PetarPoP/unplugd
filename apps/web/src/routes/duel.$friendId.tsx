import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { BoltIcon, CheckIcon } from '../components/icons'
import { duelErrorText } from '../components/Duels'
import { Avatar, BackButton, MonoLabel, PrimaryCta, Screen } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { NotFoundScreen } from '../components/StatusScreens'
import { type Challenge, type Player, useCrew, useMyChallenge, useSendDuel } from '../lib/data'
import { isFreePlay } from '../lib/challengeForm'
import type { DuelGame } from '../lib/games/types'

export const Route = createFileRoute('/duel/$friendId')({
  // Reads the game database, which only exists in the browser (AGENTS.md §6.2).
  ssr: false,
  component: Duel,
})

type DuelBlock = 'staked' | 'not-running' | 'already-dueled-today'

/** Why no duel can be sent to this friend now, or null if one can. */
function blockedReason(challenge: Challenge, friend: Player): DuelBlock | null {
  // Duels are free play only until money moves once at the end (T45).
  if (!isFreePlay(challenge.stake)) return 'staked'
  const now = Date.now() / 1000
  if (now < challenge.startsAt || now >= challenge.endsAt) return 'not-running'
  return friend.canDuel ? null : 'already-dueled-today'
}

function Duel() {
  const { friendId } = Route.useParams()
  const crew = useCrew()
  const challenge = useMyChallenge()
  const friend = crew.find((p) => p.id === friendId && !p.isMe)
  if (!friend || !challenge) return <NotFoundScreen />
  return <DuelScreen friend={friend} me={crew.find((p) => p.isMe)} challengeId={challenge.inviteCode} blocked={blockedReason(challenge, friend)} />
}

function DuelScreen({ friend, me, challengeId, blocked }: { friend: Player; me?: Player; challengeId: string; blocked: DuelBlock | null }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const send = useSendDuel()
  // More games (Pop's wiki race) become more cards here.
  const games: { id: DuelGame; name: string; rules: string }[] = [{ id: 'sot', name: t.duel.sotName, rules: t.duel.sotRules }]
  const [game, setGame] = useState<DuelGame>('sot')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      await send(challengeId, friend.id, game)
      await navigate({ to: '/home' })
    } catch (e) {
      setError(duelErrorText(t, e))
      setBusy(false)
    }
  }

  return (
    <Screen desktop="narrow">
      <div className="flex flex-col gap-[18px] px-5 pt-4 pb-[110px] lg:px-0 lg:pb-6">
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
          {games.map((g) => {
            const selected = g.id === game
            return (
              <button
                key={g.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setGame(g.id)}
                className={`flex min-h-[60px] items-center gap-3 rounded-[20px] border-2 px-4 py-2 text-left text-ink ${
                  selected ? 'border-green bg-lime-soft' : 'border-transparent bg-card'
                }`}
              >
                <span className="flex flex-1 flex-col">
                  <span className="font-display text-[22px] font-bold">{g.name}</span>
                  <span className="text-xs text-muted">{g.rules}</span>
                </span>
                {selected && (
                  <span className="flex size-6 items-center justify-center rounded-full bg-lime text-on-accent">
                    <CheckIcon size={14} />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <PrimaryCta
        tone="lavender"
        onClick={() => void submit()}
        disabled={busy || blocked !== null}
        note={error ?? (blocked ? t.duel.errors[blocked] : undefined)}
      >
        <BoltIcon filled size={20} />
        {busy ? t.duel.sending : t.duel.send}
      </PrimaryCta>
    </Screen>
  )
}
