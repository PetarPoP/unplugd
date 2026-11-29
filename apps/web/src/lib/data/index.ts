// Data hooks for the screens. This is the contract between the screens
// (lane D) and the Solana client (T10):
//
// - Read hooks return data, or null when there is nothing yet (no wallet, no
//   active challenge, no pool). They suspend while loading and throw on error:
//   the router shows the pending screen and the route's error screen.
// - Write hooks return an async function that resolves when the transaction
//   is confirmed and rejects with a readable Error (NotConnectedError when no
//   wallet is connected).
//
// The data comes from the unplugd program (src/lib/solana/game.ts); the
// minutes per day come from the oracle's DayReported events (useStats). What
// the chain does not know is null: today's minutes, which only the phone has
// (T32). Players are named by their address.
import { client } from '../solana/client'
import {
  approvePayout,
  claimRefund,
  createChallenge,
  executePayout,
  joinChallenge,
  loadGame,
  loadDayReports,
  loadInvite,
  loadPayouts,
  proposePayout,
  type Game,
} from '../solana/game'
import { answerDuel, createFree, joinFree, loadFreeGame, loadFreeInvite, loadMyChallenges, loadMe, saveMyName as saveName, sendDuel } from '../db/client'
import type { DuelGame } from '../games/types'
import { currentChallengeId } from '../currentChallenge'
import type { ChallengeSummary } from '../../server/db/api'
import { toStats, withPendingMinutes } from '../solana/map'
import { refreshResources, setResource, useResource, useWaitForWallet } from '../solana/resource'
import { useWallet } from '../solana/wallet'
import type { Challenge, ChallengeStats, CreatedChallenge, Duel, Invite, NewChallenge, Payout, Player, Pool } from './types'

export type * from './types'
export type { ChallengeSummary } from '../../server/db/api'
export { pickChallenge } from '../currentChallenge'
export { FreePlayUnavailableError, isNotConnected, NotConnectedError, NotEnoughUsdcError, ResultsPendingError } from './errors'
/** Makes every data hook load again (after a transaction, or when a challenge changes phase). */
export { invalidateResources as reloadData } from '../solana/resource'
export { shortAddress, useBalances, useSignText, useWallet } from '../solana/wallet'
export type { Balances, BalancesResult, WalletInfo, WalletOption } from '../solana/wallet'

/** The connected wallet, once its silent reconnect has settled (suspends until then). */
function useWalletAddress() {
  const { ready, address } = useWallet()
  useWaitForWallet(ready, () => client.wallet.whenReady())
  return address
}

/** The free challenge (T40) the player picked or that runs, else the wallet's on-chain one, else the last free one. */
function useGame(): (Game & { minutes?: Map<number, number>; duels?: Duel[] }) | null {
  const address = useWalletAddress()
  const picked = currentChallengeId()
  return useResource(`game:${address ?? ''}:${picked ?? ''}`, async () => {
    const [free, staked] = await Promise.all([freeOrNull(loadFreeGame()), address ? loadGame(address) : null])
    if (free && (free.challenge.inviteCode === picked || free.challenge.reportable)) return free
    if (staked && picked === staked.challenge.inviteCode) return staked
    return staked ?? free
  })
}

/** Every challenge the player is in, for the switcher: the free ones, and the wallet's on-chain one. */
export function useMyChallenges(): ChallengeSummary[] {
  const address = useWalletAddress()
  const staked = useGame()
  return useResource(`challenges:${address ?? ''}`, async () => {
    const free = (await freeOrNull(loadMyChallenges())) ?? []
    const onChain = staked && staked.pool.address !== '' ? staked.challenge : null
    if (!onChain || free.some((c) => c.id === onChain.inviteCode)) return free
    const own: ChallengeSummary = {
      id: onChain.inviteCode,
      goalLabel: staked?.pool.goalLabel ?? '',
      days: onChain.days,
      daySeconds: onChain.daySeconds,
      start: onChain.startsAt,
      members: staked?.crew.length ?? 1,
    }
    return [own, ...free]
  })
}

/** The game database being down must not take on-chain play with it. */
function freeOrNull<T>(load: Promise<T | null>): Promise<T | null> {
  return load.catch((error: unknown) => {
    console.warn('[unplugd] game database unavailable', error)
    return null
  })
}

/** The challenge the connected wallet is playing, or null. */
export function useMyChallenge(): Challenge | null {
  return useGame()?.challenge ?? null
}

/** The crew pool of the current challenge, or null. */
export function usePool(): Pool | null {
  return useGame()?.pool ?? null
}

/** Everyone in the current challenge, including the connected wallet (`isMe`). */
export function useCrew(): Player[] {
  return useGame()?.crew ?? []
}

/** The wallet's challenge day by day, with the minutes the oracle reported (`DayReported` events). */
export function useStats(challenge: Challenge): ChallengeStats {
  const address = useWalletAddress()
  const game = useGame()
  const free = game?.minutes
  const pending = game?.pending ?? []
  const onChain = useResource(`days:${challenge.inviteCode}:${address ?? ''}`, () =>
    free ? Promise.resolve(free) : address ? loadDayReports(challenge, address) : Promise.resolve(new Map<number, number>()),
  )
  // Days the phone sent that the oracle puts on-chain after the last day (T45).
  const minutes = withPendingMinutes(onChain, pending)
  return toStats(challenge.history, minutes)
}

/**
 * Free play (stake 0, T38) goes to the game database, with no wallet. A
 * stake creates the pool and the challenge and pays it (`create_pool` +
 * `create_challenge` + `join_challenge`, one transaction). Resolves with the invite code.
 */
export function useCreateChallenge(): (input: NewChallenge) => Promise<CreatedChallenge> {
  return (input) => (input.stake === 0n ? createFree(input) : createChallenge(input))
}

/** The challenge behind an invite code (free first, then on-chain), or null when it is unknown or joining has closed. */
export function useInvite(code: string): Invite | null {
  const address = useWalletAddress()
  return useResource(`invite:${code}:${address ?? ''}`, async () => (await freeOrNull(loadFreeInvite(code))) ?? loadInvite(code, address))
}

/** After the challenge: settles it if needed and pays back what is left of the stake (`settle` + `claim_refund`). */
export function useClaimRefund(): (inviteCode: string) => Promise<void> {
  return claimRefund
}

/** Joins the challenge of an invite code and pays the stake (`join_pool` if needed + `join_challenge`). */
export function useJoinChallenge(): (code: string) => Promise<void> {
  return async (code) => ((await freeOrNull(loadFreeInvite(code))) ? joinFree(code) : joinChallenge(code))
}


/** The payout proposals of the current crew pool, newest first; empty without a pool. */
export function usePayouts(): Payout[] {
  const address = useWalletAddress()
  const pool = usePool()
  return useResource(`payouts:${pool?.address ?? ''}:${address ?? ''}`, () =>
    // A free challenge (T40) has no on-chain pool, so nothing to pay out.
    pool?.address ? loadPayouts(pool.address, address) : Promise.resolve([]),
  )
}

/** Proposes paying an amount from the pool to a member's USDC account (`propose_payout`). */
export function useProposePayout(): (pool: string, recipient: string, amount: bigint) => Promise<void> {
  return proposePayout
}

/** Votes for a payout, and pays it out when the vote makes a majority (`approve_payout` + `execute_payout`). */
export function useApprovePayout(): (pool: string, payout: string) => Promise<void> {
  return approvePayout
}

/** Pays out a payout that already has a majority (`execute_payout`). */
export function useExecutePayout(): (pool: string, payout: string) => Promise<void> {
  return executePayout
}


/** The player's nickname (null until chosen), or null itself when the game database is unreachable (T43). */
export function useMyName(): { id: string; name: string | null } | null {
  return useResource('me:name', async () => {
    try {
      return await loadMe()
    } catch {
      return null
    }
  })
}


/** Saves the nickname and shows it at once: no reload, so Home does not flash its loading state. */
export async function saveMyName(name: string): Promise<void> {
  // The server's trimmed name, so the screen shows exactly what the crew sees.
  setResource('me:name', await saveName(name))
  void refreshResources('game:', 'challenges:')
}

/** The crew's duels of the current challenge (T44); empty for a staked one. */
export function useDuels(): Duel[] {
  return useGame()?.duels ?? []
}

/** Sends a duel and loads the game again, so the screens show it. */
export function useSendDuel(): (challengeId: string, to: string, game: DuelGame, options?: unknown) => Promise<void> {
  return async (challengeId, to, game, options) => {
    try {
      await sendDuel(challengeId, to, game, options)
    } finally {
      await refreshResources('game:', 'challenges:')
    }
  }
}

/** Answers a duel sent to me and loads the game again. */
export function useAnswerDuel(): (challengeId: string, duelId: string, accept: boolean) => Promise<void> {
  return async (challengeId, duelId, accept) => {
    try {
      await answerDuel(challengeId, duelId, accept)
    } finally {
      await refreshResources('game:', 'challenges:')
    }
  }
}
