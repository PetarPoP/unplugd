// Data hooks for the screens. This is the contract between the screens
// (lane D) and the Solana client (T10):
//
// - Read hooks return data, or null when there is nothing yet (no active
//   challenge, no pool). They may suspend while loading and throw on error:
//   the router shows the pending screen and the route's error screen.
// - Write hooks return an async function that resolves when the transaction
//   is confirmed and rejects with a readable Error.
//
// For now every hook returns the mock data in ./mock.ts. T10 replaces the
// bodies below and keeps the signatures, so the screens do not change.
import { challenge, players, pool, week } from './mock'
import type { Challenge, NewChallenge, Player, Pool, WeekStats } from './types'

export type * from './types'
export { shortAddress, useBalances, useWallet } from '../solana/wallet'
export type { Balances, BalancesResult, WalletInfo, WalletOption } from '../solana/wallet'

/** The challenge the connected wallet is playing, or null. */
export function useMyChallenge(): Challenge | null {
  return challenge
}

/** The crew pool of the current challenge, or null. */
export function usePool(): Pool | null {
  return pool
}

/** Everyone in the current challenge, including the connected wallet (`isMe`). */
export function useCrew(): Player[] {
  return players
}

/** Screen time of the connected wallet this week. */
export function useWeek(): WeekStats {
  return week
}

/** Creates a challenge and pays the stake (`create_challenge` + `join_challenge`). */
export function useCreateChallenge(): (input: NewChallenge) => Promise<void> {
  return async () => {}
}
