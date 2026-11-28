// Novac je uvijek bigint u baznim jedinicama (USDC ima 6 decimala).
export const USDC_DECIMALS = 6
const UNIT = 10n ** BigInt(USDC_DECIMALS)

export function usdc(whole: number): bigint {
  return BigInt(Math.round(whole * 100)) * (UNIT / 100n)
}

/** 42_860_000n -> "42,86" (hr-HR, max 2 decimale, bez decimala ako su nule) */
export function formatUsdc(amount: bigint): string {
  const negative = amount < 0n
  const abs = negative ? -amount : amount
  const cents = (abs + UNIT / 200n) / (UNIT / 100n)
  const whole = cents / 100n
  const frac = cents % 100n
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const body = frac === 0n ? wholeStr : `${wholeStr},${frac.toString().padStart(2, '0')}`
  return negative ? `-${body}` : body
}
