// Which challenge Home shows when the player is in several (the switcher).
// Kept per device; when none is picked (or it is gone), the server shows the newest running one.
import { invalidateResources } from './solana/resource'

const KEY = 'unplugd-current-challenge'

export function currentChallengeId(): string | undefined {
  try {
    return localStorage.getItem(KEY) ?? undefined
  } catch {
    return undefined
  }
}

/** Shows this challenge on Home, Pool and Stats from now on. */
export function pickChallenge(id: string) {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // Without storage the pick lasts until the next load.
  }
  invalidateResources()
}
