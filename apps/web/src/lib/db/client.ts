// The page's calls to the game database (T38), with the phone's session.
import { createFreeChallenge, getFreeInvite, getMe, getMyGame, joinFreeChallenge, saveName } from '../../server/db/api'
import type { CreatedChallenge, Invite, NewChallenge } from '../data/types'
import { nextLocalMidnight } from '../solana/game'
import { invalidateResources } from '../solana/resource'
import { sessionToken } from '../session'
import { toFreeGame, toFreeInvite, type FreeGame } from './map'

const nowSec = () => Math.floor(Date.now() / 1000)

export async function loadFreeGame(): Promise<FreeGame | null> {
  const game = await getMyGame({ data: { session: await sessionToken() } })
  return game ? toFreeGame(game, nowSec()) : null
}

/** Free play: no wallet, no transaction. Resolves with the invite code. */
export async function createFree(input: NewChallenge): Promise<CreatedChallenge> {
  try {
    return await createFreeChallenge({
      data: {
        session: await sessionToken(),
        goalLabel: input.goalLabel,
        team: input.team,
        dailyLimitMin: input.dailyLimitMin,
        days: input.days,
        daySeconds: input.daySeconds,
        nextMidnight: nextLocalMidnight(),
      },
    })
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
  } finally {
    invalidateResources()
  }
}

export async function loadMe(): Promise<{ id: string; name: string | null }> {
  return getMe({ data: { session: await sessionToken() } })
}

export async function setMyName(name: string): Promise<void> {
  try {
    await saveName({ data: { session: await sessionToken(), name } })
  } finally {
    invalidateResources()
  }
}
