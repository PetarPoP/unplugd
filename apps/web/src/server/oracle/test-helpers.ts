// Real Ed25519 keys and signed day reports for the oracle tests.
import { generateKeyPair, getAddressFromPublicKey, getBase64Decoder, signBytes, type Address, type ReadonlyUint8Array } from '@solana/kit'
import { ChallengeState, getChallengeEncoder, getPoolEncoder, Mode } from '../../generated'
import { dayReportMessage, deviceLinkMessage } from '../../lib/oracle/messages'
import { PROGRAM_ADDRESS } from '../../lib/solana/config'
import type { D1Statement, Db } from '../db/store'
import type { Rpc } from './chain'
import type { DayReportBody } from './report'

export interface TestSigner {
  address: Address
  /** Base64 signature of `message`, as the app sends it. */
  sign: (message: string) => Promise<string>
}

export async function newSigner(): Promise<TestSigner> {
  const { privateKey, publicKey } = await generateKeyPair()
  return {
    address: await getAddressFromPublicKey(publicKey),
    sign: async (message) =>
      Buffer.from(await signBytes(privateKey, new TextEncoder().encode(message))).toString('base64'),
  }
}

/** A day report from `device`, linked to `wallet` by the wallet's signature. */
export async function signedReport(
  wallet: TestSigner,
  device: TestSigner,
  challenge: Address,
  day = 3,
  minutes = 187,
): Promise<DayReportBody> {
  return {
    wallet: wallet.address,
    device: device.address,
    linkSignature: await wallet.sign(deviceLinkMessage(wallet.address, device.address)),
    challenge,
    day,
    minutes,
    signature: await device.sign(dayReportMessage(wallet.address, challenge, day, minutes)),
  }
}

// --- A fake chain and a fake chain_reports table, for the staked-report tests (T45) ---

export const NOW_S = 1_800_000_000
export const DAY_S = 86_400

export function challengeData(opts: { pool: Address; oracle: Address; start: number; days?: number; daySeconds?: number; state?: ChallengeState }) {
  return getChallengeEncoder().encode({
    pool: opts.pool, challengeId: 1, mode: Mode.Sot, dailyLimitMin: 60, stake: 1_000_000, days: opts.days ?? 3, start: opts.start,
    oracle: opts.oracle, state: opts.state ?? ChallengeState.Active, participants: 1, totalStaked: 1_000_000, bump: 255, vaultBump: 255,
    daySeconds: opts.daySeconds ?? DAY_S,
  })
}

export function poolData(creator: Address, mint: Address) {
  return getPoolEncoder().encode({
    creator, poolId: 1, mint, name: 'Hvar', goal: 1, collected: 0, paidOut: 0, payoutCount: 0, members: [creator], bump: 255, vaultBump: 255,
  })
}

/** An RPC that knows `accounts` (owned by the program) and answers the calls the oracle makes. */
export function fakeRpc(accounts: Map<string, ReadonlyUint8Array>, opts: { status?: unknown; sent?: unknown[] } = {}): Rpc {
  const reply = (value: unknown) => ({ send: async () => value })
  return {
    getAccountInfo: (account: Address) => {
      const data = accounts.get(account)
      return reply({
        context: { slot: 1n },
        value: data
          ? { data: [getBase64Decoder().decode(data), 'base64'], executable: false, lamports: 1n, owner: PROGRAM_ADDRESS, space: BigInt(data.length), rentEpoch: 0n }
          : null,
      })
    },
    getLatestBlockhash: () => reply({ value: { blockhash: '11111111111111111111111111111111', lastValidBlockHeight: 100n } }),
    sendTransaction: (wire: string) => {
      opts.sent?.push(wire)
      return reply('sig')
    },
    getSignatureStatuses: () => reply({ value: [opts.status ?? { confirmationStatus: 'confirmed', err: null }] }),
  } as unknown as Rpc
}

/** The `chain_reports` table in memory: just the two queries of src/server/db/chainReports.ts. */
export function fakeChainDb() {
  const rows = new Map<string, { challenge: string; wallet: string; day: number; minutes: number; device: string; at: number }>()
  const db: Db = {
    prepare(sql: string) {
      let args: unknown[] = []
      const statement: D1Statement = {
        bind: (...values) => ((args = values), statement),
        first: async () => {
          throw new Error(`unexpected query: ${sql}`)
        },
        all: async <T,>() => {
          const [challenge, wallet] = args
          // One bound value is the whole challenge's query, two is one wallet's.
          const results = [...rows.values()]
            .filter((r) => r.challenge === challenge && (wallet === undefined || r.wallet === wallet))
            .sort((a, b) => a.wallet.localeCompare(b.wallet) || a.day - b.day)
          return { results: results.map(({ wallet: w, day, minutes }) => ({ wallet: w, day, minutes })) as T[] }
        },
        run: async () => {
          const [challenge, wallet, day, minutes, device, at] = args as [string, string, number, number, string, number]
          const key = `${challenge}:${wallet}:${day}`
          if (rows.has(key)) return { meta: { changes: 0 } }
          rows.set(key, { challenge, wallet, day, minutes, device, at })
          return { meta: { changes: 1 } }
        },
      }
      return statement
    },
  }
  return { db, rows }
}
