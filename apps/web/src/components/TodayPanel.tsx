import { useEffect, useRef, useState } from 'react'
import { retryDelayMs } from '../lib/backoff'
import { rememberClaim } from '../lib/claimed'
import { type Challenge, reloadData, useClaimRefund } from '../lib/data'
import { errorText } from '../lib/errorText'
import { formatCountdown } from '../lib/format'
import { useI18n } from '../lib/i18n'
import { useCountUp } from '../lib/motion'
import { phaseOf, type Phase } from '../lib/phase'
import { finalizeMyChallenge } from '../server/oracle/api'
import { useMyLeftToday } from '../lib/todayMinutes'
import { useNow } from '../lib/useNow'
import { CountUsdc, LimitBar } from './ui'

const sizes = {
  mobile: { big: 'text-[136px] tracking-[-3px]', unit: 'text-4xl', mid: 'text-[64px] tracking-[-1px]', bar: undefined },
  desktop: {
    big: 'text-[clamp(120px,14vw,200px)] tracking-[-4px]',
    unit: 'text-[0.26em]',
    mid: 'text-[clamp(64px,8vw,104px)] tracking-[-2px]',
    bar: { className: 'w-[min(380px,100%)] gap-1.5', segment: 'h-3.5' },
  },
}

type Size = keyof typeof sizes

/** The big number on Home: minutes left today, or what comes before and after the challenge. */
export function TodayPanel({ challenge, size }: { challenge: Challenge; size: Size }) {
  const now = useNow()
  const phase = phaseOf(challenge, now)
  // The data was loaded for the phase it was in; read it again when the phase changes
  // (e.g. the oracle's last report arrives while waiting, so the refund goes up).
  const loadedIn = useRef(phase)
  useEffect(() => {
    if (loadedIn.current !== phase) {
      loadedIn.current = phase
      reloadData()
    }
  }, [phase])
  useFinalReport(challenge, phase)
  if (phase === 'upcoming') return <Countdown seconds={challenge.startsAt - now} size={size} />
  if (phase === 'running') return <MinutesLeft challenge={challenge} size={size} now={now} />
  return <Finished challenge={challenge} size={size} waitSeconds={phase === 'waiting' ? challenge.settleAfter - now : null} />
}

/**
 * A finished staked challenge: ask the oracle to put everyone's days on-chain
 * (T45) and reload when something landed, so the refund shows what was
 * recorded. While the answer is not `done` (RPC trouble, many players) it asks
 * again with a growing wait, for as long as the page is open.
 */
function useFinalReport(challenge: Challenge, phase: Phase) {
  const address = challenge.inviteCode
  const staked = challenge.stake > 0n
  const over = phase === 'waiting' || phase === 'claim'
  useEffect(() => {
    if (!staked || !over) return
    let stopped = false
    let attempt = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const retry = () => {
      if (!stopped) timer = setTimeout(ask, retryDelayMs(attempt++))
    }
    const ask = () => {
      finalizeMyChallenge({ data: { challengeAddress: address } })
        .then(({ reported, done }) => {
          if (stopped) return
          if (reported > 0) reloadData()
          if (!done) retry()
        })
        .catch(retry)
    }
    ask()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [address, staked, over])
}

function Label({ children }: { children: string }) {
  return <span className="font-mono text-xs font-bold tracking-[2px] text-green lg:text-[13px]">{children}</span>
}

function Countdown({ seconds, size }: { seconds: number; size: Size }) {
  const { t } = useI18n()
  return (
    <>
      <Label>{t.home.startsIn}</Label>
      <span className={`font-display leading-[0.9] font-extrabold tabular-nums ${sizes[size].mid}`}>{formatCountdown(seconds, t.common.units)}</span>
      <p className="m-0 max-w-[300px] text-sm text-ink-soft">{t.home.startsBody}</p>
    </>
  )
}

function MinutesLeft({ challenge, size, now }: { challenge: Challenge; size: Size; now: number }) {
  const { t } = useI18n()
  const s = sizes[size]
  // From the Android app (T32); null in a plain browser or until the app answers.
  const left = useMyLeftToday(challenge, now)
  const over = left !== null && left < 0
  // Over the limit, the big number is how far over.
  const minutes = useCountUp(Math.abs(left ?? challenge.dailyLimitMin))
  return (
    <>
      <Label>{over ? t.home.overToday : t.home.leftToday}</Label>
      {/* Before the phone's first minutes, the whole limit is left; a dash at this size read as a bar. */}
      <span className={`font-display leading-[0.85] font-extrabold tabular-nums ${over ? 'text-danger' : ''} ${left === null ? 'text-muted' : ''} ${s.big}`}>
        {over ? `+${minutes}` : minutes}
        <span className={`font-bold tracking-normal text-muted ${s.unit}`}> {t.common.min}</span>
      </span>
      {left === null ? (
        <span className="text-sm text-muted">{t.home.noMinutesYet}</span>
      ) : (
        <LimitBar percentLeft={Math.max(0, Math.round((left / challenge.dailyLimitMin) * 100))} {...(s.bar ?? {})} />
      )}
    </>
  )
}

/** Free play has no money to claim (T46): the score is the days kept within the limit. */
function FinishedFree({ challenge, size }: { challenge: Challenge; size: Size }) {
  const { t } = useI18n()
  const within = challenge.history.filter((d) => d === 'won').length
  return (
    <>
      <Label>{t.home.finished}</Label>
      <span className={`font-display leading-[0.9] font-extrabold ${sizes[size].mid}`}>
        {within} / {challenge.days}
      </span>
      <span className="text-sm font-semibold text-muted">{t.home.daysWithin}</span>
    </>
  )
}

function Finished({ challenge, size, waitSeconds }: { challenge: Challenge; size: Size; waitSeconds: number | null }) {
  const { t } = useI18n()
  if (challenge.stake === 0n) return <FinishedFree challenge={challenge} size={size} />
  return (
    <>
      <Label>{t.home.finished}</Label>
      <span className={`font-display leading-[0.9] font-extrabold ${sizes[size].mid}`}>
        <CountUsdc amount={challenge.refund} />
      </span>
      {/* Until the last day is reported it counts as lost, so the sum can still go up. */}
      <span className="text-sm font-semibold text-muted">{waitSeconds === null ? t.home.youGetBack : t.home.youGetBackAtLeast}</span>
      {waitSeconds === null ? (
        <ClaimButton challenge={challenge} />
      ) : (
        <p className="m-0 max-w-[300px] text-sm text-ink-soft">{t.home.resultsIn(formatCountdown(waitSeconds, t.common.units))}</p>
      )}
    </>
  )
}

function ClaimButton({ challenge }: { challenge: Challenge }) {
  const { t, usdc } = useI18n()
  const claim = useClaimRefund()
  const [status, setStatus] = useState<{ pending: true } | { error: string } | null>(null)
  const pending = status !== null && 'pending' in status

  async function run() {
    setStatus({ pending: true })
    try {
      await claim(challenge.inviteCode)
      rememberClaim(challenge.refund)
    } catch (e) {
      setStatus({ error: errorText(e, t) })
    }
  }

  return (
    <div className="flex w-full max-w-[340px] flex-col items-center gap-2">
      {challenge.refund === 0n && (
        <p className="m-0 text-sm text-ink-soft">{t.home.nothingBack}</p>
      )}
      <button
        type="button"
        onClick={() => void run()}
        disabled={pending}
        className="flex min-h-[58px] w-full items-center justify-center rounded-full bg-lime px-6 font-display text-[22px] font-extrabold text-on-accent disabled:opacity-60"
      >
        {challenge.refund > 0n ? t.home.claim(usdc(challenge.refund)) : t.home.close}
      </button>
      {status && (
        <p role="status" className="m-0 text-sm text-ink-soft">
          {pending ? t.home.claiming : t.home.claimFailed(status.error)}
        </p>
      )}
    </div>
  )
}
