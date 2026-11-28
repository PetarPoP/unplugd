// Sends `report_day` for a verified day report (T29), signed by the oracle
// key. Server only: the key comes from ORACLE_SECRET_KEY, which holds
// `sec get unplugd-oracle` (a Solana keypair as a JSON byte array).
import {
  appendTransactionMessageInstruction,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  isSolanaError,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM,
  type KeyPairSigner,
  type Signature,
} from '@solana/kit'
import idl from '../../../../../programs/unplugd/idl/unplugd.json'
import { fetchMaybeChallenge, fetchMaybePool, findParticipantPda, getReportDayInstructionAsync } from '../../generated'
import { PROGRAM_ADDRESS, RPC_URL } from '../../lib/solana/config'
import type { DayReport } from './report'

export type SendResult =
  | { ok: true; signature: Signature }
  /** The program, or the chain, says no for good: unknown challenge, not a participant, day not over, already reported... */
  | { ok: false; reason: 'rejected'; error: string }
  /** Our side or the network failed; the phone should retry. */
  | { ok: false; reason: 'unavailable'; error: string }

const CONFIRM_TIMEOUT_MS = 30_000
const CONFIRM_POLL_MS = 1_000

const programErrors = new Map(idl.errors.map((e) => [e.code, e.name]))
/** Anchor's own error for a missing account, e.g. a user who never joined (no Participant). */
const ANCHOR_ACCOUNT_NOT_INITIALIZED = 3012

let oracle: Promise<KeyPairSigner> | undefined

function oracleSigner(): Promise<KeyPairSigner> {
  oracle ??= (async () => {
    const secret = process.env.ORACLE_SECRET_KEY
    if (!secret) throw new Error('ORACLE_SECRET_KEY is not set (run with ORACLE_SECRET_KEY=$(sec get unplugd-oracle))')
    return createKeyPairSignerFromBytes(new Uint8Array(JSON.parse(secret) as number[]))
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
  return name ? { ok: false, reason: 'rejected', error: name } : { ok: false, reason: 'unavailable', error: String(error) }
}

export async function sendReportDay(report: DayReport): Promise<SendResult> {
  const rpc = createSolanaRpc(RPC_URL)
  try {
    const signer = await oracleSigner()
    const challenge = await fetchMaybeChallenge(rpc, report.challenge)
    if (!challenge.exists) return { ok: false, reason: 'rejected', error: 'unknown-challenge' }
    const pool = await fetchMaybePool(rpc, challenge.data.pool)
    if (!pool.exists) return { ok: false, reason: 'rejected', error: 'unknown-pool' }

    const config = { programAddress: PROGRAM_ADDRESS }
    const [participant] = await findParticipantPda({ challenge: report.challenge, user: report.user }, config)
    const instruction = await getReportDayInstructionAsync(
      { oracle: signer, pool: pool.address, challenge: report.challenge, participant, mint: pool.data.mint, day: report.day, minutes: report.minutes },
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
    // Preflight simulates first, so a program error comes back here as a rejection.
    await rpc
      .sendTransaction(getBase64EncodedWireTransaction(transaction), { encoding: 'base64', preflightCommitment: 'confirmed' })
      .send()
    const signature = getSignatureFromTransaction(transaction)
    return await confirm(rpc, signature)
  } catch (error) {
    return failure(error)
  }
}

/**
 * Waits until the transaction is confirmed. A timeout is "unavailable": the
 * phone retries, and if the first one landed after all, the retry is
 * rejected with DayAlreadyReported, which also tells the phone the day is done.
 */
async function confirm(rpc: ReturnType<typeof createSolanaRpc>, signature: Signature): Promise<SendResult> {
  const deadline = Date.now() + CONFIRM_TIMEOUT_MS
  while (Date.now() < deadline) {
    const { value } = await rpc.getSignatureStatuses([signature]).send()
    const status = value[0]
    if (status?.err) {
      const error = JSON.stringify(status.err, (_, v: unknown) => (typeof v === 'bigint' ? Number(v) : v))
      return { ok: false, reason: 'rejected', error }
    }
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') return { ok: true, signature }
    await new Promise((resolve) => setTimeout(resolve, CONFIRM_POLL_MS))
  }
  return { ok: false, reason: 'unavailable', error: 'not confirmed in time' }
}
