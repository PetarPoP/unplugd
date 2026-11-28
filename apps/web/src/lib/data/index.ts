// Data hooks for the screens. This is the contract between the screens
// (lane D) and the Solana client (T10):
//
// - Read hooks return data, or null when there is nothing yet (no active
//   challenge, no pool). They may suspend while loading and throw on error:
//   the router shows the pending screen and the route's error screen.
// - Write hooks return an async function that resolves when the transaction
//   is confirmed and rejects with a readable Error.
//
// There is no program client (T10) yet, so the challenge hooks below throw
// NotConnectedError. The app never shows made-up data. T10 replaces their
// bodies and keeps the signatures, so the screens do not change.
import type { Challenge, CreatedChallenge, Invite, NewChallenge, Player, Pool, WeekStats } from './types'

export type * from './types'
export { shortAddress, useBalances, useWallet } from '../solana/wallet'
export type { Balances, BalancesResult, WalletInfo, WalletOption } from '../solana/wallet'

/** Thrown while the app cannot read from or write to the unplugd program. */
export class NotConnectedError extends Error {
  override name = 'NotConnectedError'
  constructor() {
    super('Not connected to the unplugd program yet')
  }
}

export function isNotConnected(error: unknown): boolean {
  return error instanceof NotConnectedError
}

/** The challenge the connected wallet is playing, or null. */
export function useMyChallenge(): Challenge | null {
  throw new NotConnectedError()
}

/** The crew pool of the current challenge, or null. */
export function usePool(): Pool | null {
  throw new NotConnectedError()
}

/** Everyone in the current challenge, including the connected wallet (`isMe`). */
export function useCrew(): Player[] {
  throw new NotConnectedError()
}

/** Screen time of the connected wallet this week. */
export function useWeek(): WeekStats {
  throw new NotConnectedError()
}

/** Creates a challenge and pays the stake (`create_challenge` + `join_challenge`). */
export function useCreateChallenge(): (input: NewChallenge) => Promise<CreatedChallenge> {
  return async () => {
    throw new NotConnectedError()
  }
}

/** The challenge behind an invite code, or null when the code is unknown or the challenge has started. */
export function useInvite(_code: string): Invite | null {
  throw new NotConnectedError()
}

/** Joins the challenge of an invite code and pays the stake (`join_challenge`). */
export function useJoinChallenge(): (code: string) => Promise<void> {
  return async () => {
    throw new NotConnectedError()
  }
}
