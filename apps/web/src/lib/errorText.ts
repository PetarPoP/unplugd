import { FreePlayUnavailableError, isNotConnected, NotEnoughUsdcError, ResultsPendingError } from './data'
import type { Messages } from './i18n/en'

/** A failed write as text for the user: translated when the app knows the reason. */
export function errorText(error: unknown, t: Messages): string {
  if (isNotConnected(error)) return t.error.notConnected
  if (error instanceof NotEnoughUsdcError) return t.error.notEnoughUsdc
  if (error instanceof FreePlayUnavailableError) return t.error.freePlayUnavailable
  if (error instanceof ResultsPendingError) return t.error.resultsPending
  return error instanceof Error ? error.message : String(error)
}
