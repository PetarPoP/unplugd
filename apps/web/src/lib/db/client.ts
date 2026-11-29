// The page's calls to the game database (T38), with the phone's session.
import {
  answerDuelRequest,
  createFreeChallenge,
  getFreeInvite,
  getMe,
  getMyChallenges,
  getMyGame,
  joinFreeChallenge,
  saveName,
  sendDuelRequest,
  type ChallengeSummary,
} from '../../server/db/api'
import { currentChallengeId, pickChallenge } from '../currentChallenge'
import type { CreatedChallenge, Invite, NewChallenge } from '../data/types'
import { nextLocalMidnight } from '../solana/game'
import { invalidateResources } from '../solana/resource'
import { sessionToken } from '../session'
import { toFreeGame, toFreeInvite, type FreeGame } from './map'

const nowSec = () => Math.floor(Date.now() / 1000)

export async function loadFreeGame(): Promise<FreeGame | null> {
  const game = await getMyGame({ data: { session: await sessionToken(), challengeId: currentChallengeId() } })
  return game ? toFreeGame(game, nowSec()) : null
}

/** Every free challenge the player is in, newest first. */
export async function loadMyChallenges(): Promise<ChallengeSummary[]> {
  return getMyChallenges({ data: { session: await sessionToken() } })
}

/** Free play: no wallet, no transaction. Resolves with the invite code. */
export async function createFree(input: NewChallenge): Promise<CreatedChallenge> {
  try {
    const created = await createFreeChallenge({
      data: {
        session: await sessionToken(),
        goalLabel: input.goalLabel,
        team: input.team,
        dailyLimitMin: input.dailyLimitMin,
        days: input.days,
        daySeconds: input.daySeconds,
        nextMidnight: nextLocalMidnight(),
        crewFrom: input.crewFrom,
      },
    })
    // The new challenge is the one Home shows next.
    pickChallenge(created.inviteCode)
    return created
  } finally {
    invalidateResources()
  }
}

/** A free challenge's invite, or null when the code is not a free challenge (or joining closed). */
export async function loadFreeInvite(code: string): Promise<Invite | null> {
  const game = await getFreeInvite({ data: { code, session: await sessionToken() } })
  return game ? toFreeInvite(game, nowSec()) : null
}

export async function joinFree(code: string): Promise<void> {
  try {
    await joinFreeChallenge({ data: { session: await sessionToken(), code } })
    pickChallenge(code)
  } finally {
    invalidateResources()
  }
}

/** The player and their nickname, null until they chose one (T43). */
export async function loadMe(): Promise<{ id: string; name: string | null }> {
  return getMe({ data: { session: await sessionToken() } })
}

export async function saveMyName(name: string): Promise<{ id: string; name: string }> {
  return saveName({ data: { session: await sessionToken(), name } })
}

/** Challenges a friend to a duel today. Rejects with an Error whose message is a duel error code. */
export async function sendDuel(challengeId: string, to: string, game: string, options?: unknown): Promise<void> {
  await sendDuelRequest({ data: { session: await sessionToken(), challengeId, to, game, options } })
}

export async function answerDuel(challengeId: string, duelId: string, accept: boolean): Promise<void> {
  await answerDuelRequest({ data: { session: await sessionToken(), challengeId, duelId, accept } })
}
