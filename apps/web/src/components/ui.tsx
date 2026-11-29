import { Link } from '@tanstack/react-router'
import type { CSSProperties, ReactNode } from 'react'
import { useI18n } from '../lib/i18n'
import { useCountUpUnits } from '../lib/motion'
import type { Player, Tone } from '../lib/data'
import { DesktopHeader } from './DesktopHeader'
import { BackIcon, BoltIcon, FlameIcon } from './icons'

const toneBg: Record<Tone, string> = {
  violet: 'bg-violet-mid',
  lime: 'bg-lime',
  teal: 'bg-teal',
  salmon: 'bg-salmon',
}

export function Avatar({ initial, tone, size = 38, className = '' }: { initial: string; tone: Tone; size?: number; className?: string }) {
  return (
    <span
      className={`${toneBg[tone]} flex shrink-0 items-center justify-center rounded-full font-semibold text-on-accent ${className}`}
      style={{ width: size, height: size }}
    >
      {initial}
    </span>
  )
}

const desktopWidth = { narrow: 'lg:max-w-[560px]', wide: 'lg:max-w-[1120px]' }

/**
 * Mobile screen: 390–430 px wide, centered on larger screens.
 * With `desktop`, wide screens (lg) get the top bar and a wider column:
 * `narrow` for forms, `wide` for screens that lay out in two columns.
 */
export function Screen({
  children,
  className = '',
  desktop,
}: {
  children: ReactNode
  className?: string
  desktop?: keyof typeof desktopWidth
}) {
  const screen = (
    <div
      className={`stagger relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-canvas ${
        desktop ? `${desktopWidth[desktop]} lg:min-h-0 lg:px-[clamp(16px,4vw,48px)] lg:pb-14` : ''
      } ${className}`}
    >
      {children}
    </div>
  )
  if (!desktop) return screen
  return (
    <div className="min-h-dvh bg-canvas">
      <DesktopHeader />
      {screen}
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
  const { t } = useI18n()
  return (
    <span
      aria-label={t.pills.streak(days)}
      className={`flex items-center gap-[5px] rounded-full bg-card px-3.5 font-display text-xl font-bold text-danger ${className}`}
    >
      <FlameIcon size={16} />
      {days}
    </span>
  )
}

export function BalancePill({ amount, className = 'h-9' }: { amount: bigint; className?: string }) {
  const { t, usdc } = useI18n()
  return (
    <span
      aria-label={t.pills.balance(usdc(amount))}
      className={`flex items-center rounded-full bg-card px-3.5 font-display text-xl font-bold text-green ${className}`}
    >
      {usdc(amount)}
      <span className="ml-1 text-[13px] text-muted">USDC</span>
    </span>
  )
}

export function IconLink({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-card text-ink"
    >
      {children}
    </Link>
  )
}

export function BackButton({ to = '/home' }: { to?: string }) {
  const { t } = useI18n()
  return (
    <IconLink to={to} label={t.common.back}>
      <BackIcon size={20} />
    </IconLink>
  )
}

export function DuelButton({ player }: { player: Player }) {
  const { t } = useI18n()
  return (
    <Link
      to="/duel/$friendId"
      params={{ friendId: player.id }}
      aria-label={t.duel.title(player)}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-violet-soft text-violet"
    >
      <BoltIcon size={20} />
    </Link>
  )
}

/** 10 segments, filled by the percentage left */
export function LimitBar({ percentLeft, className = 'w-[260px] gap-[5px]', segment = 'h-3' }: { percentLeft: number; className?: string; segment?: string }) {
  const { t } = useI18n()
  const full = Math.floor(percentLeft / 10)
  const half = percentLeft % 10 >= 5 ? 1 : 0
  return (
    <div role="img" aria-label={t.home.limitLeft(percentLeft)} className={`grid grid-cols-10 ${className}`}>
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={`${segment} rounded-full bg-track`}>
          {i < full + half && (
            <span
              className={`grow-x block size-full rounded-full ${i < full ? 'bg-lime' : 'bg-lime-mid'}`}
              style={{ '--i': i } as CSSProperties}
            />
          )}
        </span>
      ))}
    </div>
  )
}

/** A USDC amount that counts up when it first shows. */
export function CountUsdc({ amount }: { amount: bigint }) {
  const { usdc } = useI18n()
  return <span className="tabular-nums">{usdc(useCountUpUnits(amount))}</span>
}

/**
 * Sliding background of a segmented control. Put it first inside a
 * `relative` container whose options have equal widths, and give the
 * options `relative`. `pad` and `gap` are the container's padding and gap.
 */
export function SlideThumb({ count, index, pad, gap, className = '' }: { count: number; index: number; pad: string; gap: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`slide-thumb ${className}`}
      style={{ '--n': count, '--i': Math.max(0, index), '--pad': pad, '--gap': gap } as CSSProperties}
    />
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
  surface = 'bg-card',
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
  /** Field fill: bg-card on the canvas, bg-canvas inside a card. */
  surface?: 'bg-card' | 'bg-canvas'
}) {
  return (
    <label className={`flex h-[60px] items-center gap-2 rounded-[20px] px-5 ${surface}`}>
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

/** Bottom call to action: a link with `to`, or a button with `onClick`. */
export function PrimaryCta({
  to,
  onClick,
  disabled,
  note,
  children,
  tone = 'lime',
}: {
  to?: string
  onClick?: () => void
  disabled?: boolean
  /** Short status or error line above the button. */
  note?: ReactNode
  children: ReactNode
  tone?: 'lime' | 'lavender'
}) {
  const className = `flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-full font-display text-[22px] font-extrabold text-on-accent disabled:opacity-60 ${
    tone === 'lime' ? 'bg-lime' : 'bg-lavender'
  }`
  return (
    <div className="fixed bottom-0 left-1/2 flex w-full max-w-[430px] -translate-x-1/2 flex-col gap-2 bg-canvas px-5 pt-3 pb-[26px] lg:static lg:max-w-none lg:translate-x-0 lg:px-0 lg:pb-0">
      {note && <p className="m-0 text-center text-sm text-ink-soft" role="status">{note}</p>}
      {onClick ? (
        <button type="button" onClick={onClick} disabled={disabled} className={className}>
          {children}
        </button>
      ) : (
        <Link to={to} className={className}>
          {children}
        </Link>
      )}
    </div>
  )
}
