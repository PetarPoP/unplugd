const FIRST_MS = 15_000
const MAX_MS = 5 * 60_000

/** Wait before retry number `attempt` (0-based): 15 s, 30 s, 60 s, ... never more than 5 minutes. */
export function retryDelayMs(attempt: number): number {
  return Math.min(FIRST_MS * 2 ** attempt, MAX_MS)
}
