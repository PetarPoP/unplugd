import { useState } from 'react'
import { type Challenge, useClaimRefund } from '../lib/data'
import { errorText } from '../lib/errorText'
import { formatCountdown } from '../lib/format'
import { useI18n } from '../lib/i18n'
import { useCountUp } from '../lib/motion'
import { useNow } from '../lib/useNow'
import { CountUsdc, LimitBar } from './ui'

type Phase = 'upcoming' | 'running' | 'waiting' | 'claim'

/** Where the challenge is: before day 1, running, waiting for the last results, or ready to claim. */
export function phaseOf(challenge: Pick<Challenge, 'startsAt' | 'endsAt' | 'settleAfter'>, now: number): Phase {
  if (now < challenge.startsAt) return 'upcoming'
  if (now < challenge.endsAt) return 'running'
  return now < challenge.settleAfter ? 'waiting' : 'claim'
}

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
  if (phase === 'upcoming') return <Countdown seconds={challenge.startsAt - now} size={size} />
  if (phase === 'running') return <MinutesLeft challenge={challenge} size={size} />
  return <Finished challenge={challenge} size={size} waitSeconds={phase === 'waiting' ? challenge.settleAfter - now : null} />
}

function Label({ children }: { children: string }) {
  return <span className="font-mono text-xs font-bold tracking-[2px] text-green lg:text-[13px]">{children}</span>
}

function Countdown({ seconds, size }: { seconds: number; size: Size }) {
  const { t } = useI18n()
  return (
    <>
      <Label>{t.home.startsIn}</Label>
      <span className={`font-display leading-[0.9] font-extrabold tabular-nums ${sizes[size].mid}`}>{formatCountdown(seconds)}</span>
      <p className="m-0 max-w-[300px] text-sm text-ink-soft">{t.home.startsBody}</p>
    </>
  )
}

function MinutesLeft({ challenge, size }: { challenge: Challenge; size: Size }) {
  const { t } = useI18n()
  const s = sizes[size]
  // Null until the phone reports today's minutes (T32).
  const minutes = useCountUp(challenge.leftTodayMin ?? 0)
  const left = challenge.leftTodayMin
  return (
    <>
      <Label>{t.home.leftToday}</Label>
      <span className={`font-display leading-[0.85] font-extrabold tabular-nums ${s.big}`}>
        {left === null ? '—' : minutes}
        <span className={`font-bold tracking-normal text-muted ${s.unit}`}> {t.common.min}</span>
      </span>
      {left !== null && <LimitBar percentLeft={Math.round((left / challenge.dailyLimitMin) * 100)} {...(s.bar ?? {})} />}
    </>
  )
}

function Finished({ challenge, size, waitSeconds }: { challenge: Challenge; size: Size; waitSeconds: number | null }) {
  const { t } = useI18n()
  return (
    <>
      <Label>{t.home.finished}</Label>
      <span className={`font-display leading-[0.9] font-extrabold ${sizes[size].mid}`}>
        <CountUsdc amount={challenge.refund} />
      </span>
      <span className="text-sm font-semibold text-muted">{t.home.youGetBack}</span>
      {waitSeconds === null ? (
        <ClaimButton challenge={challenge} />
      ) : (
        <p className="m-0 max-w-[300px] text-sm text-ink-soft">{t.home.resultsIn(formatCountdown(waitSeconds))}</p>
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
    } catch (e) {
      setStatus({ error: errorText(e, t) })
    }
  }

  return (
    <div className="flex w-full max-w-[340px] flex-col items-center gap-2">
      {challenge.refund === 0n && <p className="m-0 text-sm text-ink-soft">{t.home.nothingBack}</p>}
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
