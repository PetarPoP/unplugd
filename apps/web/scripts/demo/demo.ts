// `pnpm demo <command>`: seed devnet for the demo (T22). Steps in README.md here.
//
//   keys     make the demo seed and store it in sec (unplugd-demo-seed)
//   fund     send the scripted players SOL and USDC from the funder wallet
//   create   the pool and a challenge starting in 2 minutes; the crew joins
//   report   send every finished day of the crew to the oracle (re-runnable)
//   status   day, reports, losses and the pool
//
// Secrets come from env, else from `sec get` (unplugd-demo-seed,
// unplugd-demo-funder, unplugd-oracle), and stay in memory. On Windows run
// it as `pnpm demo ...`, not through `sec run` (it cannot start .cmd shims).
import { findAssociatedTokenPda, getCreateAssociatedTokenIdempotentInstructionAsync, getTransferCheckedInstruction, TOKEN_PROGRAM_ADDRESS, fetchMaybeToken } from '@solana-program/token'
import { getTransferSolInstruction } from '@solana-program/system'
import { signBytes, type Address, type Instruction, type KeyPairSigner } from '@solana/kit'
import {
  ChallengeState,
  fetchChallenge,
  fetchMaybeParticipant,
  getClaimRefundInstructionAsync,
  getSettleInstruction,
  fetchPool,
  findParticipantPda,
  findPoolPda,
  getCreateChallengeInstructionAsync,
  getCreatePoolInstructionAsync,
  getJoinChallengeInstructionAsync,
  getJoinPoolInstruction,
  getReportDayInstructionAsync,
} from '../../src/generated'
import { dayReportMessage, deviceLinkMessage } from '../../src/lib/oracle/messages'
import {
  derivedSigner,
  findChallengePda,
  programConfig,
  PROGRAM_ADDRESS,
  randomId,
  requireEnv,
  rpc,
  secret,
  send,
  signerFromKeypairJson,
  storeSecret,
  USDC_MINT,
} from './chain'
import {
  BOT_SOL_LAMPORTS,
  CREW,
  DAILY_LIMIT_MIN,
  DAYS,
  loadState,
  POOL_GOAL,
  POOL_NAME,
  saveState,
  STAKE,
  START_DELAY_S,
  DAY_SECONDS,
  type CrewMember,
} from './plan'

const USDC_DECIMALS = 6
const SEED_SECRET = 'unplugd-demo-seed'
const FUNDER_SECRET = 'unplugd-demo-funder'
const ORACLE_SECRET = 'unplugd-oracle'

interface Player {
  member: CrewMember
  wallet: KeyPairSigner
  /** Stands in for the phone's device key (T24), so reports go the same way as the app's. */
  device: KeyPairSigner
}

async function crew(): Promise<Player[]> {
  const hex = secret('DEMO_SEED', SEED_SECRET, 'Run `pnpm demo keys` once.')
  const seed = Uint8Array.from(Buffer.from(hex, 'hex'))
  if (seed.length !== 32) throw new Error('DEMO_SEED is not 32 bytes of hex')
  return Promise.all(
    CREW.map(async (member) => ({
      member,
      wallet: await derivedSigner(seed, `wallet:${member.name}`),
      device: await derivedSigner(seed, `device:${member.name}`),
    })),
  )
}

const usdcAccount = async (owner: Address) =>
  (await findAssociatedTokenPda({ owner, mint: USDC_MINT, tokenProgram: TOKEN_PROGRAM_ADDRESS }))[0]

const formatUsdc = (amount: bigint) => `${(Number(amount) / 1e6).toFixed(2)} USDC`

function keys() {
  let existing = ''
  try {
    existing = secret('DEMO_SEED', SEED_SECRET, '')
  } catch {
    // No seed yet: make one below.
  }
  if (existing) throw new Error(`${SEED_SECRET} already exists; the crew keys come from it. \`sec del ${SEED_SECRET}\` to start over.`)
  storeSecret(SEED_SECRET, Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex'))
  console.log(`Stored the demo seed as ${SEED_SECRET}.`)
}

async function fund() {
  const funder = await signerFromKeypairJson(
    'DEMO_FUNDER_KEY',
    secret('DEMO_FUNDER_KEY', FUNDER_SECRET, 'Store a devnet wallet with SOL and USDC: `sec set unplugd-demo-funder` < keypair.json.'),
  )
  const players = await crew()
  const funderToken = await usdcAccount(funder.address)
  const instructions: Instruction[] = []
  // Re-runnable: tops up only what is missing.
  for (const { wallet } of players) {
    const token = await usdcAccount(wallet.address)
    const account = await fetchMaybeToken(rpc, token)
    const missing = STAKE - (account.exists ? account.data.amount : 0n)
    const { value: lamports } = await rpc.getBalance(wallet.address).send()
    if (lamports < BOT_SOL_LAMPORTS) {
      instructions.push(
        getTransferSolInstruction({ source: funder, destination: wallet.address, amount: BOT_SOL_LAMPORTS - lamports }),
      )
    }
    instructions.push(
      await getCreateAssociatedTokenIdempotentInstructionAsync({ payer: funder, owner: wallet.address, mint: USDC_MINT }),
    )
    if (missing > 0n) {
      instructions.push(
        getTransferCheckedInstruction({
          source: funderToken,
          mint: USDC_MINT,
          destination: token,
          authority: funder,
          amount: missing,
          decimals: USDC_DECIMALS,
        }),
      )
    }
  }
  const signature = await send(funder, instructions)
  console.log(`Funded ${players.map((p) => `${p.member.name} (${p.wallet.address})`).join(', ')}: ${signature}`)
}

async function create() {
  const [creator, ...others] = await crew()
  if (!creator) throw new Error('The demo crew is empty')
  const oracle = requireEnv('VITE_ORACLE_ADDRESS', 'It is in .env.example (the public oracle address).') as Address
  const poolId = randomId()
  const challengeId = randomId()
  const [pool] = await findPoolPda({ creator: creator.wallet.address, poolId }, programConfig)
  const challenge = await findChallengePda(pool, challengeId)
  const start = Math.floor(Date.now() / 1000) + START_DELAY_S
  const accounts = { mint: USDC_MINT, tokenProgram: TOKEN_PROGRAM_ADDRESS, pool, challenge }

  await send(creator.wallet, [
    await getCreatePoolInstructionAsync(
      { mint: USDC_MINT, tokenProgram: TOKEN_PROGRAM_ADDRESS, creator: creator.wallet, poolId, name: POOL_NAME, goal: POOL_GOAL },
      programConfig,
    ),
    await getCreateChallengeInstructionAsync(
      { ...accounts, creator: creator.wallet, challengeId, dailyLimitMin: DAILY_LIMIT_MIN, stake: STAKE, days: DAYS, start: BigInt(start), oracle, daySeconds: DAY_SECONDS },
      programConfig,
    ),
    await getJoinChallengeInstructionAsync(
      { ...accounts, user: creator.wallet, userToken: await usdcAccount(creator.wallet.address) },
      programConfig,
    ),
  ])
  for (const { wallet } of others) {
    await send(wallet, [
      getJoinPoolInstruction({ member: wallet, pool }, programConfig),
      await getJoinChallengeInstructionAsync({ ...accounts, user: wallet, userToken: await usdcAccount(wallet.address) }, programConfig),
    ])
  }
  saveState({ programAddress: PROGRAM_ADDRESS, pool, challenge, start, daySeconds: DAY_SECONDS })

  const site = process.env.DEMO_SITE_URL || 'http://localhost:3000'
  console.log(`Pool "${POOL_NAME}" ${pool}, challenge ${challenge}`)
  console.log(`Day 1 starts ${new Date(start * 1000).toLocaleString()} and ends ${DAY_SECONDS / 60} min later.`)
  console.log(`Invite for the demo phone (joining closes when day 1 ends): ${site}/j/${challenge}`)
}

/** Days that are over now: day d ends at start + (d + 1) days. */
function finishedDays(start: number, daySeconds: number): number[] {
  const now = Math.floor(Date.now() / 1000)
  return Array.from({ length: DAYS }, (_, d) => d).filter((d) => now >= start + (d + 1) * daySeconds)
}

async function signMessage(signer: KeyPairSigner, message: string) {
  return Buffer.from(await signBytes(signer.keyPair.privateKey, new TextEncoder().encode(message))).toString('base64')
}

/**
 * Like the Android app: a signed day report to the oracle endpoint (T09). The
 * server stores the day; the oracle puts all of a player's days on-chain once
 * after the last day, with `report_days` (T45). A day sent twice answers
 * `{"stored":false}`, so sending again is harmless.
 */
async function reportViaEndpoint(url: string, player: Player, challenge: Address, day: number, minutes: number) {
  const wallet = player.wallet.address
  const body = {
    wallet,
    device: player.device.address,
    linkSignature: await signMessage(player.wallet, deviceLinkMessage(wallet, player.device.address)),
    challenge,
    day,
    minutes,
    signature: await signMessage(player.device, dayReportMessage(wallet, challenge, day, minutes)),
  }
  const res = await fetch(`${url}/api/sot/report`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return `${res.status} ${await res.text()}`
}

/** Legacy, one day per transaction: signs `report_day` itself, which the program still has. Not what the app does. */
async function reportDirect(oracle: KeyPairSigner, player: Player, day: number, minutes: number) {
  const { pool, challenge } = loadState()
  const [participant] = await findParticipantPda({ challenge, user: player.wallet.address }, programConfig)
  const ix = await getReportDayInstructionAsync(
    { oracle, pool, challenge, participant, mint: USDC_MINT, tokenProgram: TOKEN_PROGRAM_ADDRESS, day, minutes },
    programConfig,
  )
  return `sent ${await send(oracle, [ix])}`
}

/** Only `--direct` writes the days on-chain right away; the endpoint keeps them until the last day, so it gets every day again (harmless). */
function daysToSend(days: number[], direct: boolean, reportedDays: bigint): number[] {
  return direct ? days.filter((day) => !((reportedDays >> BigInt(day)) & 1n)) : days
}

async function report(direct: boolean) {
  const { challenge, start, daySeconds } = loadState()
  const days = finishedDays(start, daySeconds)
  if (days.length === 0) {
    console.log(`No day is over yet; day 1 ends ${new Date((start + daySeconds) * 1000).toLocaleString()}.`)
    return
  }
  // --direct (legacy) signs `report_day` per day here with the oracle keypair
  // (unplugd-oracle; only punff has it). Without it, the days go to the oracle
  // endpoint (DEMO_ORACLE_URL), which puts them on-chain after the last day.
  const oracle = direct
    ? await signerFromKeypairJson(
        'ORACLE_SECRET_KEY',
        secret('ORACLE_SECRET_KEY', ORACLE_SECRET, 'Only punff has it: ask him to run `pnpm demo report --direct`, or report through the endpoint.'),
      )
    : null
  const url = direct ? '' : requireEnv('DEMO_ORACLE_URL', 'The web app that runs the oracle with T29, e.g. https://<demo domain>.')

  for (const player of await crew()) {
    const [address] = await findParticipantPda({ challenge, user: player.wallet.address }, programConfig)
    const participant = await fetchMaybeParticipant(rpc, address)
    if (!participant.exists) {
      console.log(`${player.member.name}: not in the challenge`)
      continue
    }
    for (const day of daysToSend(days, oracle !== null, participant.data.reportedDays)) {
      const minutes = player.member.minutes[day] ?? 0
      const result = oracle
        ? await reportDirect(oracle, player, day, minutes)
        : await reportViaEndpoint(url, player, challenge, day, minutes)
      console.log(`${player.member.name} day ${day + 1}: ${minutes} min -> ${result}`)
    }
  }
}

async function status() {
  const { pool, challenge, start, daySeconds } = loadState()
  const [c, p] = await Promise.all([fetchChallenge(rpc, challenge), fetchPool(rpc, pool)])
  const day = Math.floor((Date.now() / 1000 - start) / daySeconds) + 1
  console.log(`${p.data.name}: ${formatUsdc(p.data.collected)} of ${formatUsdc(p.data.goal)} in the pool`)
  console.log(`Challenge ${challenge}: ${day < 1 ? 'not started' : `day ${Math.min(day, c.data.days)} of ${c.data.days}`}, ${c.data.participants} players, limit ${c.data.dailyLimitMin} min`)
  for (const player of await crew()) {
    const [address] = await findParticipantPda({ challenge, user: player.wallet.address }, programConfig)
    const participant = await fetchMaybeParticipant(rpc, address)
    if (!participant.exists) {
      console.log(`  ${player.member.name}: not joined`)
      continue
    }
    const reported = Array.from({ length: c.data.days }, (_, d) => ((participant.data.reportedDays >> BigInt(d)) & 1n ? (((participant.data.lostDays >> BigInt(d)) & 1n) ? 'over' : 'ok') : '-'))
    console.log(`  ${player.member.name}: days [${reported.join(' ')}], lost ${formatUsdc(participant.data.lost)} of ${formatUsdc(participant.data.staked)}`)
  }
}

/**
 * Players with no day on-chain. Settling ends `report_days`, and every day not
 * on-chain then counts as over the limit, so say so before it is too late (T45).
 */
async function unreportedPlayers(challenge: Address, players: Player[]): Promise<string[]> {
  const missing: string[] = []
  for (const player of players) {
    const [address] = await findParticipantPda({ challenge, user: player.wallet.address }, programConfig)
    const participant = await fetchMaybeParticipant(rpc, address)
    if (participant.exists && participant.data.reportedDays === 0n) missing.push(player.member.name)
  }
  if (missing.length > 0) {
    console.log(`Not settling: no day of ${missing.join(', ')} is on-chain yet. The final reports go on-chain after the last day`)
    console.log('(run `pnpm demo report`, or open Home in the app), then `pnpm demo status` shows the days. `finish --force` settles anyway.')
  }
  return missing
}

/** After the last day and the oracle's extra day: settle, then each scripted player claims the refund. */
async function finish() {
  const { pool, challenge } = loadState()
  const c = await fetchChallenge(rpc, challenge)
  // Times from the account, as the program sees them, not from the state file.
  const settleAt = Number(c.data.start) + (c.data.days + 1) * c.data.daySeconds
  const players = await crew()
  if (c.data.state === ChallengeState.Active) {
    if (Date.now() / 1000 < settleAt) {
      console.log(`Too early: settle opens ${new Date(settleAt * 1000).toLocaleString()} (one day after the last day).`)
      return
    }
    const caller = players[0]
    if (!caller) throw new Error('The demo crew is empty')
    if (!process.argv.includes('--force') && (await unreportedPlayers(challenge, players)).length > 0) return
    console.log(`settle -> ${await send(caller.wallet, [getSettleInstruction({ caller: caller.wallet, challenge }, programConfig)])}`)
  }
  for (const player of players) {
    const [address] = await findParticipantPda({ challenge, user: player.wallet.address }, programConfig)
    const participant = await fetchMaybeParticipant(rpc, address)
    if (!participant.exists || participant.data.refunded) continue
    const ix = await getClaimRefundInstructionAsync(
      { user: player.wallet, pool, challenge, mint: USDC_MINT, userToken: await usdcAccount(player.wallet.address), tokenProgram: TOKEN_PROGRAM_ADDRESS },
      programConfig,
    )
    console.log(`${player.member.name} refund -> ${await send(player.wallet, [ix])}`)
  }
}

const commands: Record<string, () => unknown> = {
  keys,
  fund,
  create,
  report: () => report(process.argv.includes('--direct')),
  status,
  finish,
}

const command = commands[process.argv[2] ?? '']
if (!command) {
  console.log(`Usage: pnpm demo <${Object.keys(commands).join('|')}> (see scripts/demo/README.md)`)
  process.exit(1)
}
try {
  await command()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
