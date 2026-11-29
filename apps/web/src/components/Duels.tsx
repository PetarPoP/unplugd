// Daily duels on Home (T44): the inbox of duels sent to me, and the lines for
// today's and yesterday's duels. A duel is for a sticker, never for money.
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useAnswerDuel, useDuels, type Challenge, type Duel } from '../lib/data'
import { duelLines } from '../lib/duelLines'
import { GAME_SCREENS } from '../lib/games/registry'
import { useI18n } from '../lib/i18n'
import type { Messages } from '../lib/i18n/en'

/** A sticker drawn with CSS: a tilted rounded square with a lighter corner fold. */
export function StickerGlyph({ size = 14, onAccent = false }: { size?: number; onAccent?: boolean }) {
  return (
    <span
      aria-hidden
      className={`relative inline-block shrink-0 rotate-[-8deg] overflow-hidden rounded-[3px] ${onAccent ? 'bg-on-accent' : 'bg-lavender'}`}
      style={{ width: size, height: size * 1.2 }}
    >
      <span className={`absolute right-0 bottom-0 size-1/2 rounded-tl-[3px] ${onAccent ? 'bg-lavender/60' : 'bg-on-accent/25'}`} />
    </span>
  )
}

/** The sticker count next to a name: duels won minus duels lost. */
export function StickerCount({ count }: { count: number }) {
  const { t } = useI18n()
  return (
    <span role="img" aria-label={t.duel.stickers(count)} className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-muted">
      <StickerGlyph size={9} />
      {count}
    </span>
  )
}

/** The page shows the server's error code in the player's language. */
export function duelErrorText(t: Messages, error: unknown): string {
  const code = error instanceof Error ? error.message : ''
  const known = t.duel.errors as Record<string, string>
  return Object.hasOwn(known, code) ? known[code]! : t.duel.errors.unknown
}

/** Today's duel of mine as one line: what happened, and the minutes once it is decided. */
function lineOf(t: Messages, d: Duel): string {
  const other = d.mine === 'sent' ? d.to : d.from
  if (d.status === 'declined') return d.mine === 'sent' ? t.duel.declinedByThem(other) : t.duel.declinedByMe(other)
  if (d.status === 'expired') return t.duel.expired(other)
  if (d.status === 'pending') return t.duel.waitingFor(other)
  if (!d.result) return GAME_SCREENS[d.game].awaiting(t, other)
  const mySide = d.mine === 'sent' ? 'from' : 'to'
  return d.result.winner === 'draw' ? t.duel.draw(other) : d.result.winner === mySide ? t.duel.won(other) : t.duel.lost(other)
}

function DuelLine({ duel }: { duel: Duel }) {
  const { t } = useI18n()
  const sent = duel.mine === 'sent'
  const other = sent ? duel.to : duel.from
  const game = GAME_SCREENS[duel.game]
  const score = duel.result && game.score(t, duel.result, sent ? 'from' : 'to', other)
  const play = duel.status === 'accepted' && !duel.result ? game.play : undefined
  return (
    <li className="flex flex-col gap-2.5 rounded-2xl bg-card px-3.5 py-3">
      <span className="flex items-center gap-3">
        <StickerGlyph size={16} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[14px] font-semibold">{lineOf(t, duel)}</span>
          {score && <span className="text-xs text-muted">{score}</span>}
        </span>
      </span>
      {play && (
        <Link
          to={play.to}
          params={{ duelId: duel.id }}
          className="flex min-h-11 items-center justify-center gap-2 rounded-full bg-lavender font-display text-lg font-extrabold text-on-accent"
        >
          <game.Icon size={18} />
          {play.label(t)}
        </Link>
      )}
    </li>
  )
}

function InboxCard({ duel, challengeId }: { duel: Duel; challengeId: string }) {
  const { t } = useI18n()
  const answer = useAnswerDuel()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function respond(accept: boolean) {
    setBusy(true)
    setError(null)
    try {
      await answer(challengeId, duel.id, accept)
    } catch (e) {
      setError(duelErrorText(t, e))
      setBusy(false)
    }
  }

  return (
    <li className="flex flex-col gap-3 rounded-3xl bg-lavender p-4 text-on-accent">
      <div className="flex items-center gap-2.5">
        <StickerGlyph size={20} onAccent />
        <span className="font-display text-[22px] leading-tight font-extrabold">{t.duel.inboxTitle(duel.from)}</span>
      </div>
      <p className="m-0 text-[14px]">{GAME_SCREENS[duel.game].inboxBody(t)}</p>
      {error && (
        <p role="alert" className="m-0 text-[13px] font-semibold">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void respond(false)}
          className="min-h-12 rounded-full bg-on-accent/10 font-display text-lg font-bold disabled:opacity-50"
        >
          {t.duel.decline}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void respond(true)}
          className="min-h-12 rounded-full bg-on-accent font-display text-lg font-extrabold text-lavender disabled:opacity-50"
        >
          {t.duel.accept}
        </button>
      </div>
    </li>
  )
}

/** Duels sent to me to answer, and my duels of today and yesterday. Nothing when there are none (a staked challenge has none). */
export function DuelInbox({ challenge }: { challenge: Challenge }) {
  const { inbox, lines } = duelLines(useDuels(), challenge.day - 1)
  if (inbox.length === 0 && lines.length === 0) return null
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {inbox.map((d) => (
        <InboxCard key={d.id} duel={d} challengeId={challenge.inviteCode} />
      ))}
      {lines.map((d) => (
        <DuelLine key={d.id} duel={d} />
      ))}
    </ul>
  )
}
