// The unplugd program from the browser: PDAs the generated client does not
// derive, account lookups by owner, and readable errors.
import {
  address,
  getAddressEncoder,
  getBase58Decoder,
  getBase64Encoder,
  getProgramDerivedAddress,
  getU64Encoder,
  getUtf8Encoder,
  isSolanaError,
  SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM,
  type Address,
  type Base58EncodedBytes,
  type ReadonlyUint8Array,
} from '@solana/kit'
import idl from '../../../../../programs/unplugd/idl/unplugd.json'
import { getParticipantDecoder, PARTICIPANT_DISCRIMINATOR, type Participant } from '../../generated'
import { client } from './client'
import { PROGRAM_ADDRESS } from './config'

export const programConfig = { programAddress: PROGRAM_ADDRESS }

/**
 * The key the oracle signs `report_days` with (T09 / T29 / T45); public, so it can
 * live in env. Defaults to the one in .env.example, for builds without .env
 * (Cloudflare Workers Builds).
 */
export function oracleAddress(): Address {
  return address(import.meta.env.VITE_ORACLE_ADDRESS || 'B73t98zU5ZCe6pU5S22yBfbpFSpwtqk1N1GgKFjEWdPu')
}

/** `["challenge", pool, challenge_id]`. The generated client leaves it out because the id is an instruction argument. */
export async function findChallengePda(pool: Address, challengeId: bigint): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: PROGRAM_ADDRESS,
    seeds: [getUtf8Encoder().encode('challenge'), getAddressEncoder().encode(pool), getU64Encoder().encode(challengeId)],
  })
  return pda
}

/** Payout proposal `payoutId` of a pool: `["payout", pool, payout_id]`. */
export async function findPayoutPda(pool: Address, payoutId: bigint): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: PROGRAM_ADDRESS,
    seeds: [getUtf8Encoder().encode('payout'), getAddressEncoder().encode(pool), getU64Encoder().encode(payoutId)],
  })
  return pda
}

/** A random id for a new pool or challenge, so two players never pick the same PDA. */
export function randomId(): bigint {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return bytes.reduce((id, byte) => (id << 8n) | BigInt(byte), 0n)
}

// Participant layout: 8 discriminator bytes, then `challenge`, then `user`.
const PARTICIPANT_CHALLENGE_OFFSET = 8n
const PARTICIPANT_USER_OFFSET = 40n

export interface ParticipantAccount {
  address: Address
  data: Participant
}

async function findParticipants(offset: bigint, key: Address): Promise<ParticipantAccount[]> {
  const base58 = (bytes: ReadonlyUint8Array) => getBase58Decoder().decode(bytes) as Base58EncodedBytes
  const accounts = await client.rpc
    .getProgramAccounts(PROGRAM_ADDRESS, {
      // As fresh as the oracle's confirmations: a player just reported must not look unreported.
      commitment: 'confirmed',
      encoding: 'base64',
      filters: [
        { memcmp: { offset: 0n, bytes: base58(PARTICIPANT_DISCRIMINATOR), encoding: 'base58' } },
        { memcmp: { offset, bytes: key as string as Base58EncodedBytes, encoding: 'base58' } },
      ],
    })
    .send()
  const decoder = getParticipantDecoder()
  return accounts.map(({ pubkey, account }) => ({
    address: pubkey,
    data: decoder.decode(getBase64Encoder().encode(account.data[0])),
  }))
}

/** Every challenge the wallet joined. */
export const findParticipantsOfUser = (user: Address) => findParticipants(PARTICIPANT_USER_OFFSET, user)

/** Everyone who joined a challenge. */
export const findParticipantsOfChallenge = (challenge: Address) => findParticipants(PARTICIPANT_CHALLENGE_OFFSET, challenge)

const programErrors = new Map(idl.errors.map((e) => [e.code, e.msg]))

/** A failed transaction with the unplugd program's error code (see src/generated/errors). */
export class ProgramError extends Error {
  constructor(
    message: string,
    readonly code: number,
  ) {
    super(message)
  }
}

/**
 * A readable message for a failed transaction: the program's own message for
 * its errors (from the IDL), else the first message in the error's causes.
 */
export function readableError(error: unknown): Error {
  for (let e: unknown = error; e; e = (e as { cause?: unknown }).cause) {
    if (isSolanaError(e, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM)) {
      const message = programErrors.get(e.context.code)
      if (message) return new ProgramError(message, e.context.code)
    }
  }
  return error instanceof Error ? error : new Error(String(error))
}
