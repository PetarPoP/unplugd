import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { ShareIcon, UserIcon, UsersIcon } from '../components/icons'
import { BackButton, MonoLabel, NumberField, Screen } from '../components/ui'
import { challenge } from '../lib/mock'
import { formatUsdc, usdc } from '../lib/solana/amount'

export const Route = createFileRoute('/izazov/novi')({ component: NewChallenge })

type Mode = 'solo' | 'ekipa'

function NewChallenge() {
  const [mode, setMode] = useState<Mode>('ekipa')
  const [hours, setHours] = useState(3)
  const [minutes, setMinutes] = useState(0)
  const [stake, setStake] = useState(50)
  const [days, setDays] = useState(14)
  const [goal, setGoal] = useState('Vikend na Hvaru')
  const [copied, setCopied] = useState(false)

  const stakeUnits = usdc(stake)
  const perDay = days > 0 ? stakeUnits / BigInt(days) : 0n
  const limitLabel = minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`

  async function copy() {
    await navigator.clipboard?.writeText(`https://${challenge.invite}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Screen>
      <div className="flex flex-col gap-4 px-5 pt-4 pb-[110px]">
        <header className="flex items-center gap-3">
          <BackButton />
          <h1 className="m-0 font-display text-[28px] font-bold">Novi SOT izazov</h1>
        </header>

        <div role="group" aria-label="Način igre" className="grid grid-cols-2 gap-1.5 rounded-[22px] bg-card p-1.5">
          {(
            [
              ['solo', 'Solo', UserIcon],
              ['ekipa', 'Ekipa', UsersIcon],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              className={`flex min-h-[52px] items-center justify-center gap-2 rounded-[17px] font-display text-xl font-bold ${
                mode === value ? 'bg-lime text-ink' : 'text-muted'
              }`}
            >
              <Icon size={20} />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <MonoLabel>DNEVNI LIMIT</MonoLabel>
          <div className="grid grid-cols-2 gap-2.5">
            <NumberField label="Sati" value={hours} onChange={setHours} unit="h" min={0} max={23} unitClass="text-[15px]" />
            <NumberField label="Minute" value={minutes} onChange={setMinutes} unit="min" min={0} max={59} step={5} unitClass="text-[15px]" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-2">
            <label htmlFor="stake"><MonoLabel>ULOG</MonoLabel></label>
            <NumberField id="stake" value={stake} onChange={setStake} unit="USDC" min={1} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="days"><MonoLabel>TRAJANJE</MonoLabel></label>
            <NumberField id="days" value={days} onChange={setDays} unit="dana" min={1} max={365} />
          </div>
        </div>

        <section aria-label="Pool" className="flex flex-col gap-3 rounded-3xl bg-card p-4">
          <label htmlFor="goal"><MonoLabel className="text-violet">ZA ŠTO SKUPLJATE?</MonoLabel></label>
          <input
            id="goal"
            type="text"
            placeholder="npr. vikend na Hvaru"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            className="h-[52px] w-full rounded-2xl bg-canvas px-4 font-display text-[22px] font-bold text-ink outline-none"
          />
          {mode === 'ekipa' && (
            <div className="flex items-center gap-2">
              <span className="flex h-12 min-w-0 flex-1 items-center truncate rounded-2xl bg-canvas px-4 text-sm font-semibold text-green">
                {challenge.invite}
              </span>
              <button type="button" onClick={copy} className="h-12 rounded-2xl bg-violet-soft px-4 text-sm font-semibold text-ink">
                {copied ? 'Kopirano' : 'Kopiraj'}
              </button>
              <button
                type="button"
                aria-label="Podijeli link"
                onClick={() => navigator.share?.({ title: 'unplugd', url: `https://${challenge.invite}` })}
                className="flex size-12 items-center justify-center rounded-2xl bg-lavender text-ink"
              >
                <ShareIcon size={20} />
              </button>
            </div>
          )}
        </section>

        <p className="m-0 text-center text-[15px] leading-normal text-ink-soft">
          Svaki dan preko <strong className="text-ink">{limitLabel}</strong> gubiš{' '}
          <strong className="text-danger">{formatUsdc(perDay)} USDC</strong>
          {goal ? ` i to ide u pool za: ${goal}` : ''}.
        </p>
      </div>

      <div className="fixed bottom-0 left-1/2 w-full max-w-[430px] -translate-x-1/2 bg-canvas px-5 pt-3 pb-[26px]">
        {/* T12: ovdje ide join_challenge transakcija */}
        <Link
          to="/home"
          className="flex min-h-[60px] items-center justify-center gap-2.5 rounded-full bg-lime font-display text-[22px] font-extrabold text-ink"
        >
          Zaključaj {formatUsdc(stakeUnits)} USDC i kreni
        </Link>
      </div>
    </Screen>
  )
}
