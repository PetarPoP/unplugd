// Reads and writes of the unplugd program for the data hooks (T10).
import { TOKEN_PROGRAM_ADDRESS, fetchMaybeToken, findAssociatedTokenPda } from '@solana-program/token'
import { address, type Address, type Instruction, type TransactionSigner } from '@solana/kit'
import {
  ChallengeState,
  fetchAllMaybeChallenge,
  fetchMaybeChallenge,
  fetchPool,
  findPoolPda,
  getCreateChallengeInstructionAsync,
  getCreatePoolInstructionAsync,
  getJoinChallengeInstructionAsync,
  getJoinPoolInstruction,
} from '../../generated'
import { NotConnectedError } from '../data/errors'
import type { Challenge, CreatedChallenge, Invite, NewChallenge, Player, Pool, WeekStats } from '../data/types'
import { client } from './client'
import { PROGRAM_ADDRESS, USDC_MINT } from './config'
import { dayStart, toChallenge, toInvite, toPlayer, toPool, toWeek } from './map'
import {
  findChallengePda,
  findParticipantsOfChallenge,
  findParticipantsOfUser,
  oracleAddress,
  programConfig,
  randomId,
  readableError,
} from './program'
import { invalidateResources } from './resource'

const nowSec = () => Math.floor(Date.now() / 1000)

/** Everything the screens show about the wallet's current challenge. */
export interface Game {
  challenge: Challenge
  pool: Pool
  crew: Player[]
  week: WeekStats
}

/**
 * The wallet's current challenge: the active one it joined (latest start
 * first), else the latest one it has not claimed its refund from yet.
 */
export async function loadGame(user: Address): Promise<Game | null> {
  const mine = (await findParticipantsOfUser(user)).filter((p) => !p.data.refunded)
  if (mine.length === 0) return null
  const challenges = await fetchAllMaybeChallenge(
    client.rpc,
    mine.map((p) => p.data.challenge),
  )
  const candidates = mine
    .map((participant, i) => ({ participant, challenge: challenges[i] }))
    .flatMap(({ participant, challenge }) => (challenge?.exists ? [{ participant, challenge }] : []))
    .sort(
      (a, b) =>
        Number(b.challenge.data.state === ChallengeState.Active) - Number(a.challenge.data.state === ChallengeState.Active) ||
        Number(b.challenge.data.start - a.challenge.data.start),
    )
  const pick = candidates[0]
  if (!pick) return null

  const { participant, challenge } = pick
  const [pool, crew] = await Promise.all([
    fetchPool(client.rpc, challenge.data.pool),
    findParticipantsOfChallenge(challenge.address),
  ])
  const now = nowSec()
  return {
    challenge: toChallenge(challenge.address, challenge.data, participant.data, now),
    pool: toPool(pool.data),
    crew: crew.map((p) => toPlayer(p.data, user)),
    week: toWeek(challenge.data, participant.data, now),
  }
}

/** The invite code is the challenge's address. */
function parseInviteCode(code: string): Address | null {
  try {
    return address(code)
  } catch {
    return null
  }
}

async function fetchOpenChallenge(code: string) {
  const challengeAddress = parseInviteCode(code)
  if (!challengeAddress) return null
  const challenge = await fetchMaybeChallenge(client.rpc, challengeAddress).catch(() => null)
  if (!challenge?.exists || challenge.programAddress !== PROGRAM_ADDRESS) return null
  // The program takes new players until the end of day 1.
  const joinUntil = dayStart(challenge.data, 1)
  if (challenge.data.state !== ChallengeState.Active || nowSec() >= joinUntil) return null
  return challenge
}

/** The challenge behind an invite code, or null when the code is unknown or joining has closed. */
export async function loadInvite(code: string, me: Address | null): Promise<Invite | null> {
  const challenge = await fetchOpenChallenge(code)
  if (!challenge) return null
  const [pool, members] = await Promise.all([
    fetchPool(client.rpc, challenge.data.pool),
    findParticipantsOfChallenge(challenge.address),
  ])
  return toInvite(
    pool.data,
    challenge.data,
    members.map((m) => m.data),
    me,
  )
}

function walletSigner() {
  const signer = client.wallet.getState().connected?.signer
  if (!signer) throw new NotConnectedError()
  return signer
}

async function usdcAccount(owner: Address): Promise<Address> {
  const [ata] = await findAssociatedTokenPda({ owner, mint: USDC_MINT, tokenProgram: TOKEN_PROGRAM_ADDRESS })
  return ata
}

async function ensureUsdc(owner: Address, stake: bigint): Promise<Address> {
  const ata = await usdcAccount(owner)
  const token = await fetchMaybeToken(client.rpc, ata)
  if (!token.exists || token.data.amount < stake) {
    throw new Error('Not enough test USDC for the stake. Settings shows where to get some.')
  }
  return ata
}

async function send(instructions: Instruction[]) {
  try {
    await client.sendTransaction(instructions)
  } catch (error) {
    throw readableError(error)
  } finally {
    invalidateResources()
  }
}

/** Day 1 starts at the next local midnight: the Android app counts screen time per local day (AGENTS.md §6.5). */
export function nextLocalMidnight(now = new Date()): number {
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  return Math.floor(midnight.getTime() / 1000)
}

export const SECONDS_PER_DAY = 86_400
/** A short-day challenge starts this soon, so everyone has time to join before day 1 is over. */
const SHORT_DAY_START_DELAY_S = 60

/** Real days start at the next local midnight, short demo days a minute from now. */
export function challengeStart(daySeconds: number, now = new Date()): number {
  if (daySeconds === SECONDS_PER_DAY) return nextLocalMidnight(now)
  return Math.floor(now.getTime() / 1000) + SHORT_DAY_START_DELAY_S
}

const MAX_NAME_BYTES = 40

export interface ChallengeTransaction {
  instructions: Instruction[]
  challenge: Address
}

/**
 * The instructions that create the crew pool and the challenge and pay the
 * creator's stake: `create_pool`, `create_challenge`, `join_challenge`.
 */
export async function createChallengeInstructions(
  signer: TransactionSigner,
  input: NewChallenge,
  oracle: Address,
  userToken: Address,
  now = new Date(),
): Promise<ChallengeTransaction> {
  const name = input.goalLabel.trim()
  const nameBytes = new TextEncoder().encode(name).length
  if (nameBytes === 0 || nameBytes > MAX_NAME_BYTES) {
    throw new Error(`Name what you are saving for, in up to ${MAX_NAME_BYTES} characters.`)
  }
  const daySeconds = input.daySeconds ?? SECONDS_PER_DAY
  const poolId = randomId()
  const challengeId = randomId()
  const [pool] = await findPoolPda({ creator: signer.address, poolId }, programConfig)
  const challenge = await findChallengePda(pool, challengeId)
  const accounts = { mint: USDC_MINT, tokenProgram: TOKEN_PROGRAM_ADDRESS }
  const instructions = [
    await getCreatePoolInstructionAsync(
      // Until the form asks for a pool target (T12), the pool aims at one stake.
      { ...accounts, creator: signer, poolId, name, goal: input.goal ?? input.stake },
      programConfig,
    ),
    await getCreateChallengeInstructionAsync(
      {
        ...accounts,
        creator: signer,
        pool,
        challenge,
        challengeId,
        dailyLimitMin: input.dailyLimitMin,
        stake: input.stake,
        days: input.days,
        start: BigInt(challengeStart(daySeconds, now)),
        oracle,
        daySeconds,
      },
      programConfig,
    ),
    await getJoinChallengeInstructionAsync({ ...accounts, user: signer, pool, challenge, userToken }, programConfig),
  ]
  return { instructions, challenge }
}

/** Creates the pool and the challenge and pays the creator's stake, in one transaction. */
export async function createChallenge(input: NewChallenge): Promise<CreatedChallenge> {
  const signer = walletSigner()
  const oracle = oracleAddress()
  const userToken = await ensureUsdc(signer.address, input.stake)
  const { instructions, challenge } = await createChallengeInstructions(signer, input, oracle, userToken)
  await send(instructions)
  return { inviteCode: challenge }
}

/** Joins the pool if needed and pays the stake (`join_pool`, `join_challenge`). */
export async function joinChallenge(code: string): Promise<void> {
  const signer = walletSigner()
  const challenge = await fetchOpenChallenge(code)
  if (!challenge) throw new Error('This invite has expired or does not exist.')
  const pool = await fetchPool(client.rpc, challenge.data.pool)
  const userToken = await ensureUsdc(signer.address, challenge.data.stake)

  const instructions: Instruction[] = []
  if (!pool.data.members.includes(signer.address)) {
    instructions.push(getJoinPoolInstruction({ member: signer, pool: pool.address }, programConfig))
  }
  instructions.push(
    await getJoinChallengeInstructionAsync(
      {
        user: signer,
        pool: pool.address,
        challenge: challenge.address,
        mint: USDC_MINT,
        userToken,
        tokenProgram: TOKEN_PROGRAM_ADDRESS,
      },
      programConfig,
    ),
  )
  await send(instructions)
}
