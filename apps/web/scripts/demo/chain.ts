// Devnet access for the demo script: RPC, keys from env, sending transactions.
// Node only (the web app's client in src/lib/solana needs the browser).
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  address,
  appendTransactionMessageInstructions,
  createKeyPairSignerFromBytes,
  createKeyPairSignerFromPrivateKeyBytes,
  createSolanaRpc,
  createTransactionMessage,
  devnet,
  getAddressEncoder,
  getBase64EncodedWireTransaction,
  getProgramDerivedAddress,
  getSignatureFromTransaction,
  getU64Encoder,
  getUtf8Encoder,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Address,
  type Instruction,
  type KeyPairSigner,
  type Signature,
} from '@solana/kit'
import { UNPLUGD_PROGRAM_ADDRESS } from '../../src/generated'

// The web app reads the repo-root .env too (vite `envDir`).
const rootEnv = fileURLToPath(new URL('../../../../.env', import.meta.url))
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv)

export const RPC_URL = process.env.VITE_SOLANA_RPC_URL || 'https://api.devnet.solana.com'
export const rpc = createSolanaRpc(devnet(RPC_URL))
export const PROGRAM_ADDRESS: Address = process.env.VITE_UNPLUGD_PROGRAM_ID
  ? address(process.env.VITE_UNPLUGD_PROGRAM_ID)
  : UNPLUGD_PROGRAM_ADDRESS
export const programConfig = { programAddress: PROGRAM_ADDRESS }
export const USDC_MINT = address(process.env.VITE_USDC_MINT || '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU')

/** A required env value; the message says where it comes from, never what it holds. */
export function requireEnv(name: string, hint: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set. ${hint}`)
  return value
}

/**
 * A secret: the env var if set, else `sec get <name>` straight into memory.
 * `sec run` cannot start pnpm's .cmd shims on Windows, so the script asks sec itself.
 */
export function secret(envVar: string, name: string, hint: string): string {
  const fromEnv = process.env[envVar]
  if (fromEnv) return fromEnv
  // A shell, so the `sec` shim resolves on Windows too; `name` is a constant.
  const result = spawnSync(`sec get ${name}`, { shell: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  if (result.status !== 0 || !result.stdout) throw new Error(`${envVar} is not set and \`sec get ${name}\` found nothing. ${hint}`)
  return result.stdout
}

/** Stores a secret through stdin; it is never printed or written to disk. */
export function storeSecret(name: string, value: string) {
  const result = spawnSync(`sec set ${name}`, { shell: true, input: value, stdio: ['pipe', 'inherit', 'inherit'] })
  if (result.status !== 0) throw new Error(`sec set ${name} failed`)
}

/** A Solana keypair file's content (a JSON array of 64 bytes), e.g. from `sec get`. */
export function signerFromKeypairJson(name: string, json: string): Promise<KeyPairSigner> {
  let bytes: unknown
  try {
    bytes = JSON.parse(json)
  } catch {
    throw new Error(`${name} is not a JSON byte array`)
  }
  if (!Array.isArray(bytes) || bytes.length !== 64) throw new Error(`${name} is not a 64-byte keypair`)
  return createKeyPairSignerFromBytes(new Uint8Array(bytes as number[]))
}

/** A signer derived from the demo seed and a label, so one secret covers every demo key. */
export async function derivedSigner(seed: Uint8Array, label: string): Promise<KeyPairSigner> {
  const data = new Uint8Array([...seed, ...new TextEncoder().encode(label)])
  const privateKey = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return createKeyPairSignerFromPrivateKeyBytes(privateKey, true)
}

/** `["challenge", pool, challenge_id]`; the generated client leaves it out (the id is an argument). */
export async function findChallengePda(pool: Address, challengeId: bigint): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: PROGRAM_ADDRESS,
    seeds: [getUtf8Encoder().encode('challenge'), getAddressEncoder().encode(pool), getU64Encoder().encode(challengeId)],
  })
  return pda
}

export function randomId(): bigint {
  return crypto.getRandomValues(new Uint8Array(8)).reduce((id, byte) => (id << 8n) | BigInt(byte), 0n)
}

const CONFIRM_TIMEOUT_MS = 60_000
const CONFIRM_POLL_MS = 1_500

async function waitForConfirmation(signature: Signature) {
  const deadline = Date.now() + CONFIRM_TIMEOUT_MS
  while (Date.now() < deadline) {
    const { value } = await rpc.getSignatureStatuses([signature]).send()
    const status = value[0]
    if (status?.err) throw new Error(`Transaction ${signature} failed: ${JSON.stringify(status.err)}`)
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') return
    await new Promise((resolve) => setTimeout(resolve, CONFIRM_POLL_MS))
  }
  throw new Error(`Transaction ${signature} was not confirmed within ${CONFIRM_TIMEOUT_MS / 1000} s`)
}

/** Signs with every signer the instructions name, sends and waits until confirmed. */
export async function send(feePayer: KeyPairSigner, instructions: Instruction[]): Promise<Signature> {
  const { value: blockhash } = await rpc.getLatestBlockhash().send()
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(feePayer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  )
  const transaction = await signTransactionMessageWithSigners(message)
  const signature = getSignatureFromTransaction(transaction)
  await rpc.sendTransaction(getBase64EncodedWireTransaction(transaction), { encoding: 'base64' }).send()
  await waitForConfirmation(signature)
  return signature
}
