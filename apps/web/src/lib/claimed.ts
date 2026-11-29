// After a refund claim, Home loses the challenge (the participant is refunded)
// and shows "No challenge yet". This keeps the claimed amount for one look, so
// that screen can say the money arrived.
const KEY = 'unplugd-claimed'

export function rememberClaim(amount: bigint) {
  try {
    sessionStorage.setItem(KEY, amount.toString())
  } catch {
    // Without storage the confirmation is skipped; the money still arrived.
  }
}

/** The amount of a claim made in this tab, once; null otherwise. */
export function takeClaim(): bigint | null {
  try {
    const value = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return value === null ? null : BigInt(value)
  } catch {
    return null
  }
}
