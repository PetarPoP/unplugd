// Getting people into a challenge and moving between challenges (T42): the
// invite link (always reachable, not only right after creating), and the
// switcher on Home. Both open in a native <dialog> sheet.
import { Link } from '@tanstack/react-router'
import { Suspense, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { type ChallengeSummary, pickChallenge, useMyChallenges } from '../lib/data'
import { useI18n } from '../lib/i18n'
import { inviteLabel, inviteUrl } from '../lib/invite'
import { PlusIcon, ShareIcon, UserPlusIcon } from './icons'

/** The link with Copy and (where the phone has it) Share. */
export function InviteLink({ code }: { code: string }) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const url = inviteUrl(code)

  async function copy() {
    await navigator.clipboard?.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="flex w-full items-center gap-2">
      <span className="flex h-12 min-w-0 flex-1 items-center truncate rounded-2xl bg-card px-4 text-sm font-semibold text-green">
        {inviteLabel(code)}
      </span>
      <button type="button" onClick={() => void copy()} className="h-12 rounded-2xl bg-violet-soft px-4 text-sm font-semibold text-ink">
        {copied ? t.newChallenge.copied : t.newChallenge.copy}
      </button>
      {'share' in navigator && (
        <button
          type="button"
          aria-label={t.newChallenge.share}
          onClick={() => void navigator.share({ title: 'unplugd', url }).catch(() => {})}
          className="flex size-12 items-center justify-center rounded-2xl bg-lavender text-on-accent"
        >
          <ShareIcon size={20} />
        </button>
      )}
    </div>
  )
}

/**
 * A bottom sheet: a native modal <dialog> (focus, Esc, back gesture and the
 * inert page come with it); `closedby="any"` also closes it on a tap outside.
 */
interface SheetProps {
  trigger?: (open: () => void) => ReactNode
  title: string
  /** Open as soon as it mounts (the nickname prompt for a new player). */
  startOpen?: boolean
  children: (close: () => void) => ReactNode
}

export function Sheet({ trigger, title, startOpen = false, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const close = () => ref.current?.close()
  const { t } = useI18n()
  const closeLabel = t.crew.close
  useEffect(() => {
    if (startOpen && !ref.current?.open) ref.current?.showModal()
  }, [startOpen])
  return (
    <>
      {trigger?.(() => ref.current?.showModal())}
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        {...({ closedby: 'any' } as object)}
        className="sheet mx-auto mt-auto mb-0 w-full max-w-[430px] rounded-t-[28px] bg-canvas p-0 text-ink backdrop:bg-ink/40 lg:my-auto lg:rounded-[28px]"
      >
        <div className="flex flex-col gap-4 px-5 pt-5 pb-8">
          <div className="flex items-center justify-between gap-3">
            <h1 id={titleId} className="m-0 font-display text-[26px] font-bold">
              {title}
            </h1>
            <form method="dialog">
              <button aria-label={closeLabel} className="flex size-10 items-center justify-center rounded-full bg-card text-lg font-semibold">
                <span aria-hidden>✕</span>
              </button>
            </form>
          </div>
          {children(close)}
        </div>
      </dialog>
    </>
  )
}

/** Adds people to the current challenge: the person-plus button and its sheet with the link. */
export function InviteButton({ code, name, open = true }: { code: string; name: string; open?: boolean }) {
  const { t } = useI18n()
  return (
    <Sheet
      title={t.crew.inviteTitle(name)}
      trigger={(show) => (
        <button
          type="button"
          aria-label={t.crew.invite}
          onClick={show}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-card text-ink"
        >
          <UserPlusIcon size={20} />
        </button>
      )}
    >
      {() => (open ? (
        <>
          <p className="m-0 text-[15px] text-ink-soft">{t.crew.inviteBody}</p>
          <InviteLink code={code} />
        </>
      ) : (
        <p className="m-0 text-[15px] text-ink-soft">{t.crew.inviteClosed}</p>
      ))}
    </Sheet>
  )
}

type Phase = 'running' | 'upcoming' | 'finished'

function phaseOf(c: ChallengeSummary, now: number): Phase {
  if (now < c.start) return 'upcoming'
  return now < c.start + c.days * c.daySeconds ? 'running' : 'finished'
}

function Row({ challenge, current, onPick }: { challenge: ChallengeSummary; current: boolean; onPick: () => void }) {
  const { t } = useI18n()
  const now = Date.now() / 1000
  const phase = phaseOf(challenge, now)
  const day = Math.min(Math.floor((now - challenge.start) / challenge.daySeconds) + 1, challenge.days)
  const status = phase === 'running' ? t.home.dayOf(day, challenge.days) : phase === 'upcoming' ? t.crew.upcoming : t.crew.finished
  return (
    <li>
      <button
        type="button"
        aria-current={current || undefined}
        onClick={onPick}
        className={`flex w-full items-center justify-between gap-3 rounded-3xl px-4 py-3.5 text-left ${current ? 'bg-lime text-on-accent' : 'bg-card'}`}
      >
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-display text-xl font-bold">{challenge.goalLabel}</span>
          <span className={`text-[13px] ${current ? '' : 'text-ink-soft'}`}>{t.crew.players(challenge.members)}</span>
        </span>
        <span className={`shrink-0 font-mono text-[11px] font-bold tracking-[1px] uppercase ${phase === 'running' && !current ? 'text-green' : ''}`}>
          {status}
        </span>
      </button>
    </li>
  )
}

function ChallengeList({ current, close }: { current: string; close: () => void }) {
  const { t } = useI18n()
  const challenges = useMyChallenges()
  const now = Date.now() / 1000
  // Running first, then the ones about to start, then the finished ones.
  const order: Record<Phase, number> = { running: 0, upcoming: 1, finished: 2 }
  const sorted = [...challenges].sort((a, b) => order[phaseOf(a, now)] - order[phaseOf(b, now)] || b.start - a.start)
  return (
    <>
      <ul className="m-0 flex max-h-[55dvh] list-none flex-col gap-2 overflow-y-auto p-0">
        {sorted.map((c) => (
          <Row
            key={c.id}
            challenge={c}
            current={c.id === current}
            onPick={() => {
              pickChallenge(c.id)
              close()
            }}
          />
        ))}
      </ul>
      <Link
        to="/challenge/new"
        onClick={close}
        className="flex min-h-14 items-center justify-center gap-2 rounded-full bg-lime font-display text-xl font-extrabold text-on-accent"
      >
        <PlusIcon size={22} />
        {t.nav.newChallenge}
      </Link>
    </>
  )
}

/** The current challenge's name on Home; tapping it lists every challenge the player is in. */
export function ChallengeSwitcher({ code, name, subtitle }: { code: string; name: string; subtitle: ReactNode }) {
  const { t } = useI18n()
  return (
    <Sheet
      title={t.crew.yourChallenges}
      trigger={(show) => (
        <button type="button" onClick={show} aria-haspopup="dialog" className="flex min-w-0 flex-col items-start text-left">
          <span className="flex max-w-full items-center gap-1 font-display text-[22px] leading-tight font-bold">
            <span className="truncate">{name}</span>
            <span aria-hidden className="text-base text-muted">▾</span>
          </span>
          <span className="font-mono text-[12px] font-bold tracking-[1px] text-muted">{subtitle}</span>
        </button>
      )}
    >
      {(close) => (
        <Suspense fallback={<p className="m-0 text-sm text-muted">{t.loading}</p>}>
          <ChallengeList current={code} close={close} />
        </Suspense>
      )}
    </Sheet>
  )
}
