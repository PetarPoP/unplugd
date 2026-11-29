// What the oracle needs from the chain: its signer, reading program accounts,
// naming program errors, sending and confirming a transaction. Server only:
// the key comes from ORACLE_SECRET_KEY, which holds `sec get unplugd-oracle`
// (a Solana keypair as a JSON byte array).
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
  type Instruction,
  type KeyPairSigner,
  type Signature,
} from '@solana/kit'
import idl from '../../../../../programs/unplugd/idl/unplugd.json'
import { decodeChallenge, type Challenge } from '../../generated'
import { PROGRAM_ADDRESS, RPC_URL } from '../../lib/solana/config'

export type Rpc = ReturnType<typeof createSolanaRpc>

/**
 * Confirmation polls: every `getSignatureStatuses` is a subrequest, and a
 * Worker invocation has 50 on the free plan (see `MAX_SENDS_PER_RUN` in final.ts).
 * 8 polls 2 s apart is about 16 s.
 */
const CONFIRM_POLL_MS = 2_000
const CONFIRM_MAX_POLLS = 8

/** Subrequests one `sendAndConfirm` uses at most: blockhash, send, and every poll. */
export const SEND_SUBREQUESTS = 2 + CONFIRM_MAX_POLLS

const programErrors = new Map(idl.errors.map((e) => [e.code, e.name]))
/** Anchor's own error for a missing account, e.g. a user who never joined (no Participant). */
const ANCHOR_ACCOUNT_NOT_INITIALIZED = 3012

export const newRpc = () => createSolanaRpc(RPC_URL)

let oracle: Promise<KeyPairSigner> | undefined

/** The oracle signer from ORACLE_SECRET_KEY. Errors never include the value, so it cannot reach the logs. */
export function oracleSigner(): Promise<KeyPairSigner> {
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

/** The account's data if it exists and belongs to our program. */
export async function programAccount(rpc: Rpc, account: Address) {
  const encoded = await fetchEncodedAccount(rpc, account)
  return encoded.exists && encoded.programAddress === PROGRAM_ADDRESS ? encoded : null
}

/** The challenge at `account`, or null if there is none (or it is not ours). */
export async function readChallenge(rpc: Rpc, account: Address): Promise<Challenge | null> {
  const encoded = await programAccount(rpc, account)
  return encoded ? decodeChallenge(encoded).data : null
}

/** The configured oracle (`VITE_ORACLE_ADDRESS`), to tell our misconfiguration from another oracle's challenge. */
export function configuredOracle(): Address | undefined {
  const value = import.meta.env.VITE_ORACLE_ADDRESS
  return value ? address(value) : undefined
}

/** Signs, sends and waits for `instruction`. Throws a program error (see `programErrorName`) when it fails. */
export async function sendAndConfirm(rpc: Rpc, signer: KeyPairSigner, instruction: Instruction): Promise<Signature> {
  const { value: blockhash } = await rpc.getLatestBlockhash().send()
  const transaction = await signTransactionMessageWithSigners(
    pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(signer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
      (m) => appendTransactionMessageInstruction(instruction, m),
    ),
  )
  // Preflight simulates first, so a program error comes back here as a thrown error.
  await rpc.sendTransaction(getBase64EncodedWireTransaction(transaction), { encoding: 'base64', preflightCommitment: 'confirmed' }).send()
  return confirm(rpc, getSignatureFromTransaction(transaction))
}

/** Waits until the transaction is confirmed. A timeout throws: the caller retries, and a landed duplicate fails with a program error. */
async function confirm(rpc: Rpc, signature: Signature): Promise<Signature> {
  for (let poll = 0; poll < CONFIRM_MAX_POLLS; poll++) {
    const { value } = await rpc.getSignatureStatuses([signature]).send()
    const status = value[0]
    if (status?.err) throw getSolanaErrorFromTransactionError(status.err)
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') return signature
    await new Promise((resolve) => setTimeout(resolve, CONFIRM_POLL_MS))
  }
  throw new Error('not confirmed in time')
}
