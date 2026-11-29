// Reads and writes of the unplugd program for the data hooks (T10).
import {
  TOKEN_PROGRAM_ADDRESS,
  fetchAllMaybeToken,
  fetchMaybeToken,
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstructionAsync,
} from '@solana-program/token'
import { address, fetchEncodedAccounts, type Address, type Signature, type Instruction, type TransactionSigner } from '@solana/kit'
import {
  ChallengeState,
  fetchAllMaybePayout,
  fetchMaybeChallenge,
  fetchPayout,
  fetchPool,
  findParticipantPda,
  findPoolPda,
  getCreateChallengeInstructionAsync,
  getApprovePayoutInstruction,
  getCreatePoolInstructionAsync,
  getExecutePayoutInstructionAsync,
  getJoinChallengeInstructionAsync,
  getClaimRefundInstructionAsync,
  getJoinPoolInstruction,
  getSettleInstruction,
  UNPLUGD_ERROR__STAKE_TOO_SMALL,
  getProposePayoutInstruction,
} from '../../generated'
import { FreePlayUnavailableError, NotConnectedError, NotEnoughUsdcError, ResultsPendingError } from '../data/errors'
import type { Challenge, CreatedChallenge, Invite, NewChallenge, Payout, Player, Pool } from '../data/types'
import { client } from './client'
import { PROGRAM_ADDRESS, USDC_MINT } from './config'
import {
  dayReportsFromTransaction,
  dayStart,
  mustAwaitResults,
  newestPayoutIds,
  payWithVote,
  pickCurrent,
  readChallenge,
  toChallenge,
  toInvite,
  toPayout,
  toPlayer,
  toPool,
  withPendingDays,
  type PendingDay,
  type ReportSource,
} from './map'
import { finalizeMyChallenge, getPendingReports, type StoredDay } from '../../server/oracle/api'
import {
  findChallengePda,
  findParticipantsOfChallenge,
  findParticipantsOfUser,
  findPayoutPda,
  oracleAddress,
  programConfig,
  randomId,
  ProgramError,
  readableError,
} from './program'
import { formProblem } from '../challengeForm'
import { SECONDS_PER_DAY } from './limits'
import { invalidateResources } from './resource'

const nowSec = () => Math.floor(Date.now() / 1000)

/** Everything the screens show about the wallet's current challenge. */
export interface Game {
  challenge: Challenge
  pool: Pool
  crew: Player[]
  /** The wallet's days the phone sent that are not on-chain yet (T45); Stats shows their minutes. */
  pending?: PendingDay[]
}

/**
 * The challenges at these addresses. One in an older account layout (made
 * before a program upgrade, e.g. T33's `day_seconds`) cannot be decoded and
 * counts as missing, so it does not break the wallet's newer challenges.
 */
async function fetchReadableChallenges(addresses: Address[]) {
  const accounts = await fetchEncodedAccounts(client.rpc, addresses)
  return accounts.map(readChallenge)
}

/**
 * The wallet's current challenge (see pickCurrent): a finished one it can still
 * claim from, else the latest one it joined.
 */
export async function loadGame(user: Address): Promise<Game | null> {
  const mine = (await findParticipantsOfUser(user)).filter((p) => !p.data.refunded)
  if (mine.length === 0) return null
  const challenges = await fetchReadableChallenges(mine.map((p) => p.data.challenge))
  const candidates = mine
    .map((participant, i) => ({ participant, challenge: challenges[i] }))
    .flatMap(({ participant, challenge }) => (challenge?.exists ? [{ participant, challenge }] : []))
  const pick = pickCurrent(candidates, nowSec())
  if (!pick) return null

  const { participant, challenge } = pick
  const [pool, crew, stored] = await Promise.all([
    fetchPool(client.rpc, challenge.data.pool),
    findParticipantsOfChallenge(challenge.address),
    storedDays(challenge.address, challenge.data.state),
  ])
  const now = nowSec()
  const pendingOf = (wallet: string) => stored.filter((d) => d.wallet === wallet)
  return {
    challenge: toChallenge(challenge.address, challenge.data, withPendingDays(challenge.data, participant.data, pendingOf(user)), now),
    pool: toPool(pool.address, pool.data),
    crew: crew.map((p) => toPlayer(withPendingDays(challenge.data, p.data, pendingOf(p.data.user)), user, challenge.data)),
    pending: pendingOf(user),
  }
}

/**
 * The days the phones sent that are not on-chain yet (T45), for an Active
 * challenge. Best effort: without the game database the screens show only
 * what the chain has.
 */
async function storedDays(challenge: Address, state: ChallengeState): Promise<StoredDay[]> {
  if (state !== ChallengeState.Active) return []
  try {
    return await getPendingReports({ data: { challengeAddress: challenge } })
  } catch (error) {
    console.warn('[unplugd] stored days unavailable', error)
    return []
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
  if (!token.exists || token.data.amount < stake) throw new NotEnoughUsdcError()
  return ata
}

/**
 * The wallet's USDC account for paying `stake`, and what to send first. Free play
 * (stake 0) needs no USDC, but the program still takes a USDC account, so it
 * is created in the same transaction if the wallet has none (no balance needed).
 */
async function stakeAccount(signer: TransactionSigner, stake: bigint): Promise<{ userToken: Address; setup: Instruction[] }> {
  if (stake > 0n) return { userToken: await ensureUsdc(signer.address, stake), setup: [] }
  const create = await getCreateAssociatedTokenIdempotentInstructionAsync({ payer: signer, owner: signer.address, mint: USDC_MINT })
  return { userToken: await usdcAccount(signer.address), setup: [create] }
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

/**
 * A short-day challenge starts this soon. The program rejects a start in the
 * past, so this covers a slow wallet approval and a phone clock that is off,
 * and it gives the crew time to join.
 */
const SHORT_DAY_START_DELAY_S = 3 * 60

/** Real days start at the next local midnight, short demo days three minutes from now. */
export function challengeStart(daySeconds: number, now = new Date()): number {
  if (daySeconds === SECONDS_PER_DAY) return nextLocalMidnight(now)
  return Math.floor(now.getTime() / 1000) + SHORT_DAY_START_DELAY_S
}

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
  // The form checks the same rules and explains them; this only guards other callers.
  const problem = formProblem(input)
  if (problem) throw new Error(`Invalid challenge: ${problem}`)
  const name = input.goalLabel.trim()
  const { daySeconds } = input
  const poolId = randomId()
  const challengeId = randomId()
  const [pool] = await findPoolPda({ creator: signer.address, poolId }, programConfig)
  const challenge = await findChallengePda(pool, challengeId)
  const accounts = { mint: USDC_MINT, tokenProgram: TOKEN_PROGRAM_ADDRESS }
  const instructions = [
    await getCreatePoolInstructionAsync(
      { ...accounts, creator: signer, poolId, name, goal: input.goal },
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
  const { userToken, setup } = await stakeAccount(signer, input.stake)
  const { instructions, challenge } = await createChallengeInstructions(signer, input, oracle, userToken)
  try {
    await send([...setup, ...instructions])
  } catch (error) {
    // The deployed program may still require at least one base unit per day.
    if (input.stake === 0n && error instanceof ProgramError && error.code === UNPLUGD_ERROR__STAKE_TOO_SMALL) {
      throw new FreePlayUnavailableError()
    }
    throw error
  }
  return { inviteCode: challenge }
}

/**
 * Pays back what is left of the wallet's stake once the challenge is over:
 * `settle` first if nobody has yet, then `claim_refund`. Settling ends the
 * oracle's `report_days`, so while the final reports are still going on-chain
 * this throws `ResultsPendingError` instead (T45). Three days past
 * `settleAfter` it settles anyway.
 */
export async function claimRefund(code: string): Promise<void> {
  const signer = walletSigner()
  const challengeAddress = parseInviteCode(code)
  const challenge = challengeAddress ? await fetchMaybeChallenge(client.rpc, challengeAddress) : null
  if (!challenge?.exists) throw new Error('This challenge does not exist.')
  const instructions: Instruction[] = []
  if (challenge.data.state === ChallengeState.Active) {
    if (mustAwaitResults(challenge.data, nowSec())) {
      const { done } = await finalizeMyChallenge({ data: { challengeAddress: challenge.address, claim: true } })
      if (!done) throw new ResultsPendingError()
    }
    instructions.push(getSettleInstruction({ caller: signer, challenge: challenge.address }, programConfig))
  }
  instructions.push(
    await getClaimRefundInstructionAsync(
      {
        user: signer,
        pool: challenge.data.pool,
        challenge: challenge.address,
        mint: USDC_MINT,
        userToken: await usdcAccount(signer.address),
        tokenProgram: TOKEN_PROGRAM_ADDRESS,
      },
      programConfig,
    ),
  )
  await send(instructions)
}

/** Joins the pool if needed and pays the stake (`join_pool`, `join_challenge`). */
export async function joinChallenge(code: string): Promise<void> {
  const signer = walletSigner()
  const challenge = await fetchOpenChallenge(code)
  if (!challenge) throw new Error('This invite has expired or does not exist.')
  const pool = await fetchPool(client.rpc, challenge.data.pool)
  const { userToken, setup } = await stakeAccount(signer, challenge.data.stake)

  const instructions: Instruction[] = [...setup]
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

/** The newest payout proposals of a pool, newest first. */
export async function loadPayouts(poolAddress: string, me: Address | null): Promise<Payout[]> {
  const pool = await fetchPool(client.rpc, address(poolAddress))
  const ids = newestPayoutIds(pool.data.payoutCount)
  const addresses = await Promise.all(ids.map((id) => findPayoutPda(pool.address, id)))
  const payouts = (await fetchAllMaybePayout(client.rpc, addresses)).flatMap((p) => (p.exists ? [p] : []))
  // The payout names a token account; show the wallet that owns it.
  const recipients = await fetchAllMaybeToken(
    client.rpc,
    payouts.map((p) => p.data.recipient),
  )
  return payouts
    .map((p, i) => {
      const token = recipients[i]
      const owner = token?.exists ? token.data.owner : null
      return toPayout(p.address, p.data, pool.data.members.length, owner, me)
    })
    .reverse()
}

/** Proposes paying `amount` from the pool to `recipient`'s USDC account; the proposer's vote counts. */
export async function proposePayout(poolAddress: string, recipient: string, amount: bigint): Promise<void> {
  const signer = walletSigner()
  const pool = await fetchPool(client.rpc, address(poolAddress))
  const payout = await findPayoutPda(pool.address, pool.data.payoutCount)
  const recipientToken = await usdcAccount(address(recipient))
  await send([
    getProposePayoutInstruction(
      { proposer: signer, pool: pool.address, payout, recipient: recipientToken, amount },
      programConfig,
    ),
  ])
}

/** Adds the wallet's vote, and pays out right away when that makes a majority. */
export async function approvePayout(poolAddress: string, payoutAddress: string): Promise<void> {
  const signer = walletSigner()
  const [pool, payout] = await Promise.all([
    fetchPool(client.rpc, address(poolAddress)),
    fetchPayout(client.rpc, address(payoutAddress)),
  ])
  const instructions: Instruction[] = [
    getApprovePayoutInstruction({ member: signer, pool: pool.address, payout: payout.address }, programConfig),
  ]
  const recipient = await fetchMaybeToken(client.rpc, payout.data.recipient)
  const payNow = payWithVote({
    approvalsAfterVote: payout.data.approvals.length + 1,
    members: pool.data.members.length,
    inPool: pool.data.collected - pool.data.paidOut,
    amount: payout.data.amount,
    recipientExists: recipient.exists,
  })
  // If paying could fail, send the vote alone: a failed payment would undo the vote too.
  if (payNow) instructions.push(await executeInstruction(signer, pool.address, payout.address, payout.data.recipient))
  await send(instructions)
}

/** Pays out a payout that already has a majority (e.g. after a member left the vote at that). */
export async function executePayout(poolAddress: string, payoutAddress: string): Promise<void> {
  const signer = walletSigner()
  const payout = await fetchPayout(client.rpc, address(payoutAddress))
  await send([await executeInstruction(signer, address(poolAddress), payout.address, payout.data.recipient)])
}

function executeInstruction(signer: TransactionSigner, pool: Address, payout: Address, recipient: Address) {
  return getExecutePayoutInstructionAsync(
    { caller: signer, pool, payout, mint: USDC_MINT, recipient, tokenProgram: TOKEN_PROGRAM_ADDRESS },
    programConfig,
  )
}

/** How many transactions of a participant are read for its day reports: up to 64 days, plus join and claim. */
const REPORT_SIGNATURES = 80
/**
 * Transactions read at once. The public devnet RPC allows about 40 calls of
 * one method per 10 s, so a long challenge can still hit 429; a failed read
 * only loses that day's minutes.
 */
const READ_AT_ONCE = 4

/** The challenge as Stats needs it to find its reports. */
export interface ReportedChallenge {
  inviteCode: string
  oracle: string
  history: Challenge['history']
}

async function readReports(signature: Signature, source: ReportSource): Promise<Map<number, number>> {
  const tx = await client.rpc.getTransaction(signature, { maxSupportedTransactionVersion: 0, encoding: 'json' }).send()
  if (!tx?.meta) return new Map()
  const { accountKeys, header } = tx.transaction.message
  const signers = accountKeys.slice(0, header.numRequiredSignatures)
  return dayReportsFromTransaction({ logs: tx.meta.logMessages ?? [], signers }, source)
}

/**
 * Minutes per day (0-based) the oracle reported for `user` in a challenge.
 * Every `report_day` writes the player's Participant account, so its
 * transactions hold the `DayReported` events (T30). Reads newest first and
 * stops once every day with a result has its minutes.
 */
export async function loadDayReports(challenge: ReportedChallenge, user: Address): Promise<Map<number, number>> {
  const [participant] = await findParticipantPda({ challenge: address(challenge.inviteCode), user }, programConfig)
  const signatures = await client.rpc.getSignaturesForAddress(participant, { limit: REPORT_SIGNATURES }).send()
  const ok = signatures.filter((s) => s.err === null).map((s) => s.signature)
  const source = { challenge: challenge.inviteCode, user, oracle: challenge.oracle, program: PROGRAM_ADDRESS }
  const withResult = challenge.history.filter((d) => d === 'won' || d === 'lost').length
  const minutes = new Map<number, number>()
  for (let i = 0; i < ok.length && minutes.size < withResult; i += READ_AT_ONCE) {
    const reads = await Promise.allSettled(ok.slice(i, i + READ_AT_ONCE).map((signature) => readReports(signature, source)))
    for (const read of reads) {
      if (read.status === 'fulfilled') for (const [day, m] of read.value) minutes.set(day, m)
    }
  }
  return minutes
}
