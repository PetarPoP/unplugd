// Money is always a bigint in base units (USDC has 6 decimals).
export const USDC_DECIMALS = 6
const UNIT = 10n ** BigInt(USDC_DECIMALS)

/** Whole USDC from a form field -> base units. Only for user input; nonsense (NaN, Infinity) is 0. */
export function usdc(whole: number): bigint {
  if (!Number.isFinite(whole)) return 0n
  return BigInt(Math.round(whole * 100)) * (UNIT / 100n)
}

const separators: Record<string, { decimal: string; group: string }> = {
  en: { decimal: '.', group: ',' },
  hr: { decimal: ',', group: '.' },
}

const LAMPORTS_PER_SOL = 1_000_000_000n

/** 1_500_000_000n -> "1.5" (en) / "1,5" (hr). Max 3 decimals, trailing zeros dropped. */
export function formatSol(lamports: bigint, locale = 'en'): string {
  const { decimal } = separators[locale] ?? { decimal: '.', group: ',' }
  const milli = (lamports + LAMPORTS_PER_SOL / 2000n) / (LAMPORTS_PER_SOL / 1000n)
  const whole = (milli / 1000n).toString()
  const frac = (milli % 1000n).toString().padStart(3, '0').replace(/0+$/, '')
  return frac ? `${whole}${decimal}${frac}` : whole
}

/** 42_860_000n -> "42.86" (en) / "42,86" (hr). Max 2 decimals, none if they are zero. */
export function formatUsdc(amount: bigint, locale = 'en'): string {
  const { decimal, group } = separators[locale] ?? { decimal: '.', group: ',' }
  const negative = amount < 0n
  const abs = negative ? -amount : amount
  const cents = (abs + UNIT / 200n) / (UNIT / 100n)
  const whole = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, group)
  const frac = cents % 100n
  const body = frac === 0n ? whole : `${whole}${decimal}${frac.toString().padStart(2, '0')}`
  return negative ? `-${body}` : body
}
