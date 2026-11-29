import type { Challenge } from './data/types'

export type Phase = 'upcoming' | 'running' | 'waiting' | 'claim'

/**
 * Claim shows a little after `settleAfter`: the browser clock can run ahead
 * of the cluster's, and `settle` fails with ChallengeNotOver before that.
 */
export const CLAIM_MARGIN_S = 15

/** Where the challenge is: before day 1, running, waiting for the last results, or ready to claim. */
export function phaseOf(challenge: Pick<Challenge, 'startsAt' | 'endsAt' | 'settleAfter'>, now: number): Phase {
  if (now < challenge.startsAt) return 'upcoming'
  if (now < challenge.endsAt) return 'running'
  return now < challenge.settleAfter + CLAIM_MARGIN_S ? 'waiting' : 'claim'
}
