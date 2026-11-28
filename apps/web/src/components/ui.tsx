import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import type { Tone } from '../lib/mock'
import { formatUsdc } from '../lib/solana/amount'
import { BackIcon, BoltIcon, FlameIcon } from './icons'

const toneBg: Record<Tone, string> = {
  violet: 'bg-violet-mid',
  lime: 'bg-lime',
  teal: 'bg-teal',
  salmon: 'bg-salmon',
}

export function Avatar({ initial, tone, size = 38 }: { initial: string; tone: Tone; size?: number }) {
  return (
    <span
      className={`${toneBg[tone]} flex shrink-0 items-center justify-center rounded-full font-semibold text-ink`}
      style={{ width: size, height: size }}
    >
      {initial}
    </span>
  )
}

/** Mobilni ekran: 390–430 px, centriran na većim ekranima */
export function Screen({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-canvas ${className}`}>
      {children}
    </div>
  )
}

export function MonoLabel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`font-mono text-[11px] font-bold tracking-[1.5px] text-muted uppercase ${className}`}>
      {children}
    </span>
  )
}

export function StreakPill({ days, className = 'h-9' }: { days: number; className?: string }) {
  return (
    <span
      aria-label={`Niz: ${days} dana`}
      className={`flex items-center gap-[5px] rounded-full bg-card px-3.5 font-display text-xl font-bold text-danger ${className}`}
    >
      <FlameIcon size={16} />
      {days}
    </span>
  )
}

export function BalancePill({ amount, className = 'h-9' }: { amount: bigint; className?: string }) {
  return (
    <span
      aria-label={`Ulog: ${formatUsdc(amount)} USDC`}
      className={`flex items-center rounded-full bg-card px-3.5 font-display text-xl font-bold text-green ${className}`}
    >
      {formatUsdc(amount)}
      <span className="ml-1 text-[13px] text-muted">USDC</span>
    </span>
  )
}

export function BackButton({ to = '/home' }: { to?: string }) {
  return (
    <Link
      to={to}
      aria-label="Natrag"
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-card text-ink"
    >
      <BackIcon size={20} />
    </Link>
  )
}

export function ChallengeButton({ friendId, name }: { friendId: string; name: string }) {
  return (
    <Link
      to="/izazovi/$friendId"
      params={{ friendId }}
      aria-label={`Izazovi ${name}`}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-violet-soft text-violet"
    >
      <BoltIcon size={20} />
    </Link>
  )
}

/** Ukupno 10 segmenata, popunjeno prema postotku */
export function LimitBar({ percentLeft, className = 'w-[260px] gap-[5px]', segment = 'h-3' }: { percentLeft: number; className?: string; segment?: string }) {
  const full = Math.floor(percentLeft / 10)
  const half = percentLeft % 10 >= 5 ? 1 : 0
  return (
    <div
      role="img"
      aria-label={`Preostalo ${percentLeft} posto dnevnog limita`}
      className={`grid grid-cols-10 ${className}`}
    >
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={i}
          className={`${segment} rounded-full ${i < full ? 'bg-lime' : i < full + half ? 'bg-lime-mid' : 'bg-track'}`}
        />
      ))}
    </div>
  )
}

export function NumberField({
  id,
  label,
  value,
  onChange,
  unit,
  min,
  max,
  step,
  unitClass = 'text-[13px]',
}: {
  id?: string
  label?: string
  value: number
  onChange: (v: number) => void
  unit: string
  min?: number
  max?: number
  step?: number
  unitClass?: string
}) {
  return (
    <label className="flex h-[60px] items-center gap-2 rounded-[20px] bg-card px-5">
      <input
        id={id}
        type="number"
        inputMode="numeric"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full min-w-0 bg-transparent font-display text-[30px] font-bold text-ink outline-none"
      />
      <span className={`font-semibold text-muted ${unitClass}`}>{unit}</span>
    </label>
  )
}
