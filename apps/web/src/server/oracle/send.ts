// Sends `report_day` for a verified day report (T29), signed by the oracle
// key. Server only: the key comes from ORACLE_SECRET_KEY, which holds
// `sec get unplugd-oracle` (a Solana keypair as a JSON byte array).
//
// A 400 makes the phone drop the day for good, and a dropped day counts as
// over the limit, so "rejected" is only for answers that can never change.
// Anything that is our fault or only true for now is "unavailable".
import {
  address,
  appendTransactionMessageInstruction,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createTransactionMessage,
  fetchEncodedAccount,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  getSolanaErrorFromTransactionError,
  isSolanaError,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM,
  type Address,
  type KeyPairSigner,
  type Signature,
} from '@solana/kit'
import idl from '../../../../../programs/unplugd/idl/unplugd.json'
import { decodeChallenge, decodePool, findParticipantPda, getReportDayInstructionAsync } from '../../generated'
import { PROGRAM_ADDRESS, RPC_URL } from '../../lib/solana/config'
import { findAlbumPda } from '../../lib/solana/pdas'
import type { DayReport } from './report'

export type SendResult =
  | { ok: true; signature: Signature }
  /** Final: unknown challenge, not a participant, day already reported, settled, another oracle... */
  | { ok: false; reason: 'rejected'; error: string }
  /** Our side, the network, or not yet: the phone keeps the day and retries after `retryAfter` seconds. */
  | { ok: false; reason: 'unavailable'; error: string; retryAfter?: number }

type Rpc = ReturnType<typeof createSolanaRpc>

/** Below the phone's 30 s read timeout, so it gets an answer instead of a timeout. */
const CONFIRM_TIMEOUT_MS = 20_000
const CONFIRM_POLL_MS = 1_000

const programErrors = new Map(idl.errors.map((e) => [e.code, e.name]))
/** Anchor's own error for a missing account, e.g. a user who never joined (no Participant). */
const ANCHOR_ACCOUNT_NOT_INITIALIZED = 3012
/**
 * The only program errors that are final for a day. Anything else (DayNotOver,
 * or an Anchor error after a program upgrade the web app has not caught up
 * with) is retried, so a server-side bug never makes players lose days.
 */
const FINAL = new Set(['DayOutOfRange', 'DayAlreadyReported', 'ChallengeSettled', 'NotOracle', 'not-a-participant'])

let oracle: Promise<KeyPairSigner> | undefined

/** The oracle signer from ORACLE_SECRET_KEY. Errors never include the value, so it cannot reach the logs. */
function oracleSigner(): Promise<KeyPairSigner> {
  oracle ??= (async () => {
    const secret = process.env.ORACLE_SECRET_KEY
    if (!secret) throw new Error('ORACLE_SECRET_KEY is not set (run with ORACLE_SECRET_KEY=$(sec get unplugd-oracle))')
    let bytes: unknown
    try {
      bytes = JSON.parse(secret)
    } catch {
      throw new Error('ORACLE_SECRET_KEY is not a JSON byte array')
    }
    if (!Array.isArray(bytes)) throw new Error('ORACLE_SECRET_KEY is not a JSON byte array')
    return createKeyPairSignerFromBytes(new Uint8Array(bytes as number[]))
  })()
  return oracle
}

/** The program's error name if the failure is a program (or Anchor) error, else null. */
export function programErrorName(error: unknown): string | null {
  for (let e: unknown = error; e; e = (e as { cause?: unknown }).cause) {
    if (isSolanaError(e, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM)) {
      const code = e.context.code
      if (code === ANCHOR_ACCOUNT_NOT_INITIALIZED) return 'not-a-participant'
      return programErrors.get(code) ?? `program-error-${code}`
    }
  }
  return null
}

function failure(error: unknown): SendResult {
  const name = programErrorName(error)
  if (name && FINAL.has(name)) return { ok: false, reason: 'rejected', error: name }
  return { ok: false, reason: 'unavailable', error: name ?? String(error) }
}

/** The account's data if it exists and belongs to our program. */
async function programAccount(rpc: Rpc, account: Address) {
  const encoded = await fetchEncodedAccount(rpc, account)
  return encoded.exists && encoded.programAddress === PROGRAM_ADDRESS ? encoded : null
}

export interface SendDeps {
  rpc?: Rpc
  signer?: KeyPairSigner
  /** The configured oracle (`VITE_ORACLE_ADDRESS`), to tell our misconfiguration from another oracle's challenge. */
  oracleAddress?: Address
  now?: () => number
}

export async function sendReportDay(report: DayReport, deps: SendDeps = {}): Promise<SendResult> {
  const rpc = deps.rpc ?? createSolanaRpc(RPC_URL)
  try {
    const signer = deps.signer ?? (await oracleSigner())
    const encodedChallenge = await programAccount(rpc, report.challenge)
    if (!encodedChallenge) return { ok: false, reason: 'rejected', error: 'unknown-challenge' }
    const challenge = decodeChallenge(encodedChallenge).data

    const check = checkBeforeSending(challenge, report, signer, deps)
    if (check) return check

    const encodedPool = await programAccount(rpc, challenge.pool)
    if (!encodedPool) return { ok: false, reason: 'rejected', error: 'unknown-pool' }
    const pool = decodePool(encodedPool)
    return await sendAndConfirm(rpc, signer, report, pool.address, pool.data.mint)
  } catch (error) {
    return failure(error)
  }
}

/** What the server can tell from the challenge alone, before paying for a transaction. */
function checkBeforeSending(
  challenge: { oracle: Address; start: bigint; daySeconds: number },
  report: DayReport,
  signer: KeyPairSigner,
  deps: SendDeps,
): SendResult | null {
  if (challenge.oracle !== signer.address) {
    const configured = deps.oracleAddress ?? configuredOracle()
    // Our key is not the oracle challenges are created with: our fault, never the phone's.
    if (signer.address !== configured) {
      console.error('[oracle] ORACLE_SECRET_KEY does not match VITE_ORACLE_ADDRESS')
      return { ok: false, reason: 'unavailable', error: 'oracle-misconfigured' }
    }
    return { ok: false, reason: 'rejected', error: 'NotOracle' }
  }
  // The phone's clock can run ahead of the chain's; a day that is not over yet is retried, not dropped.
  const dayEnd = challenge.start + (BigInt(report.day) + 1n) * BigInt(challenge.daySeconds)
  const now = BigInt(Math.floor((deps.now ?? Date.now)() / 1000))
  if (now < dayEnd) return { ok: false, reason: 'unavailable', error: 'DayNotOver', retryAfter: Number(dayEnd - now) + 1 }
  return null
}

function configuredOracle(): Address | undefined {
  const value = import.meta.env.VITE_ORACLE_ADDRESS
  return value ? address(value) : undefined
}

async function sendAndConfirm(rpc: Rpc, signer: KeyPairSigner, report: DayReport, pool: Address, mint: Address): Promise<SendResult> {
  const config = { programAddress: PROGRAM_ADDRESS }
  const [participant] = await findParticipantPda({ challenge: report.challenge, user: report.user }, config)
  const instruction = await getReportDayInstructionAsync(
    { oracle: signer, pool, challenge: report.challenge, participant, album: await findAlbumPda(PROGRAM_ADDRESS, report.user), mint, day: report.day, minutes: report.minutes },
    config,
  )
  const { value: blockhash } = await rpc.getLatestBlockhash().send()
  const transaction = await signTransactionMessageWithSigners(
    pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(signer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
      (m) => appendTransactionMessageInstruction(instruction, m),
    ),
  )
  // Preflight simulates first, so a program error comes back here and goes through failure().
  await rpc.sendTransaction(getBase64EncodedWireTransaction(transaction), { encoding: 'base64', preflightCommitment: 'confirmed' }).send()
  return confirm(rpc, getSignatureFromTransaction(transaction))
}

/**
 * Waits until the transaction is confirmed. A timeout is "unavailable": the
 * phone retries, and if the first one landed after all, the retry is
 * rejected with DayAlreadyReported, which also tells the phone the day is done.
 */
async function confirm(rpc: Rpc, signature: Signature): Promise<SendResult> {
  const deadline = Date.now() + CONFIRM_TIMEOUT_MS
  while (Date.now() < deadline) {
    const { value } = await rpc.getSignatureStatuses([signature]).send()
    const status = value[0]
    if (status?.err) return failure(getSolanaErrorFromTransactionError(status.err))
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') return { ok: true, signature }
    await new Promise((resolve) => setTimeout(resolve, CONFIRM_POLL_MS))
  }
  return { ok: false, reason: 'unavailable', error: 'not confirmed in time' }
}
