// Data hooks for the screens. This is the contract between the screens
// (lane D) and the Solana client (T10):
//
// - Read hooks return data, or null when there is nothing yet (no active
//   challenge, no pool). They may suspend while loading and throw on error:
//   the router shows the pending screen and the route's error screen.
// - Write hooks return an async function that resolves when the transaction
//   is confirmed and rejects with a readable Error.
//
// There is no wallet (T05) or program client (T10) yet, so every hook throws
// NotConnectedError. The app never shows made-up data. T10 replaces the
// bodies below and keeps the signatures, so the screens do not change.
import type { Challenge, NewChallenge, Player, Pool, WeekStats } from './types'

export type * from './types'

/** Thrown while the app cannot read from or write to Solana. */
export class NotConnectedError extends Error {
  override name = 'NotConnectedError'
  constructor() {
    super('Not connected to Solana yet')
  }
}

/** The error can cross the SSR boundary as a plain Error, so check the name too. */
export function isNotConnected(error: unknown): boolean {
  return error instanceof NotConnectedError || (error instanceof Error && error.name === 'NotConnectedError')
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
export function useCreateChallenge(): (input: NewChallenge) => Promise<void> {
  return async () => {
    throw new NotConnectedError()
  }
}
