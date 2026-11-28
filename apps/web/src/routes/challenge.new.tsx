import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { ShareIcon, UserIcon, UsersIcon } from '../components/icons'
import { BackButton, MonoLabel, NumberField, PrimaryCta, Screen, SlideThumb } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { isNotConnected, useCreateChallenge } from '../lib/data'
import { inviteLabel, inviteUrl } from '../lib/invite'
import { usdc as toUnits } from '../lib/solana/amount'

export const Route = createFileRoute('/challenge/new')({ component: NewChallenge })

type Mode = 'solo' | 'team'

function NewChallenge() {
  const { t, usdc } = useI18n()
  const [mode, setMode] = useState<Mode>('team')
  const [hours, setHours] = useState(3)
  const [minutes, setMinutes] = useState(0)
  const [stake, setStake] = useState(50)
  const [days, setDays] = useState(14)
  const createChallenge = useCreateChallenge()
  const [goal, setGoal] = useState('')
  const [status, setStatus] = useState<{ pending: true } | { error: string } | null>(null)
  const [inviteCode, setInviteCode] = useState<string | null>(null)
  const navigate = useNavigate()

  const stakeUnits = toUnits(stake)
  const perDay = days > 0 ? stakeUnits / BigInt(days) : 0n
  const limitLabel = minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`
  const summary = t.newChallenge.summary(limitLabel, usdc(perDay), goal)

  async function start() {
    setStatus({ pending: true })
    try {
      const created = await createChallenge({ team: mode === 'team', dailyLimitMin: hours * 60 + minutes, stake: stakeUnits, days, goalLabel: goal })
      if (mode === 'team') setInviteCode(created.inviteCode)
      else await navigate({ to: '/home' })
    } catch (e) {
      setStatus({ error: isNotConnected(e) ? t.error.notConnected : e instanceof Error ? e.message : String(e) })
    }
  }

  if (inviteCode) return <InviteCrew code={inviteCode} />

  return (
    <Screen desktop="narrow">
      <div className="flex flex-col gap-4 px-5 pt-4 pb-[110px] lg:px-0 lg:pb-6">
        <header className="flex items-center gap-3">
          <BackButton />
          <h1 className="m-0 font-display text-[28px] font-bold">{t.newChallenge.title}</h1>
        </header>

        <div role="group" aria-label={t.newChallenge.playMode} className="relative grid grid-cols-2 gap-1.5 rounded-[22px] bg-card p-1.5">
          <SlideThumb count={2} index={mode === 'solo' ? 0 : 1} pad="0.375rem" gap="0.375rem" className="rounded-[17px]" />
          {(
            [
              ['solo', t.newChallenge.solo, UserIcon],
              ['team', t.newChallenge.team, UsersIcon],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              className={`relative flex min-h-[52px] items-center justify-center gap-2 rounded-[17px] font-display text-xl font-bold ${
                mode === value ? 'text-on-accent' : 'text-muted'
              }`}
            >
              <Icon size={20} />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <MonoLabel>{t.newChallenge.dailyLimit}</MonoLabel>
          <div className="grid grid-cols-2 gap-2.5">
            <NumberField label={t.newChallenge.hours} value={hours} onChange={setHours} unit="h" min={0} max={23} unitClass="text-[15px]" />
            <NumberField label={t.newChallenge.minutes} value={minutes} onChange={setMinutes} unit="min" min={0} max={59} step={5} unitClass="text-[15px]" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-2">
            <label htmlFor="stake">
              <MonoLabel>{t.newChallenge.stake}</MonoLabel>
            </label>
            <NumberField id="stake" value={stake} onChange={setStake} unit="USDC" min={1} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="days">
              <MonoLabel>{t.newChallenge.duration}</MonoLabel>
            </label>
            <NumberField id="days" value={days} onChange={setDays} unit={t.common.days(days)} min={1} max={365} />
          </div>
        </div>

        <section aria-label={t.nav.pool} className="flex flex-col gap-3 rounded-3xl bg-card p-4">
          <label htmlFor="goal">
            <MonoLabel className="text-violet">{t.newChallenge.goal}</MonoLabel>
          </label>
          <input
            id="goal"
            type="text"
            placeholder={t.newChallenge.goalPlaceholder}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            className="h-[52px] w-full rounded-2xl bg-canvas px-4 font-display text-[22px] font-bold text-ink outline-none"
          />
        </section>

        <p className="m-0 text-center text-[15px] leading-normal text-ink-soft">
          {summary.before}
          <strong className="text-ink">{summary.limit}</strong>
          {summary.middle}
          <strong className="text-danger">{summary.perDay}</strong>
          {summary.after}
        </p>
      </div>

      <PrimaryCta
        onClick={start}
        disabled={status !== null && 'pending' in status}
        note={status && ('pending' in status ? t.newChallenge.confirming : t.newChallenge.failed(status.error))}
      >
        {t.newChallenge.lock(usdc(stakeUnits))}
      </PrimaryCta>
    </Screen>
  )
}

/** After a crew challenge is created: the invite link to send around. */
function InviteCrew({ code }: { code: string }) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const url = inviteUrl(code)

  async function copy() {
    await navigator.clipboard?.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Screen desktop="narrow" className="items-center justify-center gap-5 px-6 pb-[110px] text-center lg:pb-6">
      <span className="status-icon flex size-16 items-center justify-center rounded-full bg-lime text-on-accent">
        <UsersIcon size={30} />
      </span>
      <h1 className="m-0 font-display text-[34px] font-extrabold">{t.newChallenge.inviteTitle}</h1>
      <p className="m-0 max-w-[300px] text-[15px] text-ink-soft">{t.newChallenge.inviteBody}</p>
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
      <PrimaryCta to="/home">{t.newChallenge.done}</PrimaryCta>
    </Screen>
  )
}
