// What the demo shows: a crew pool for a weekend on Hvar, three scripted
// players and the demo phone as the fourth. Amounts are small on purpose:
// the Circle faucet gives little devnet USDC per request.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Address } from '@solana/kit'

const USDC = 1_000_000n

export const POOL_NAME = 'Weekend on Hvar'
export const POOL_GOAL = 20n * USDC
export const STAKE = 5n * USDC
/** Short, so one lost day moves a visible amount (stake / days) into the pool. */
export const DAYS = 3
export const DAILY_LIMIT_MIN = 180
/** Day 1 starts this soon after `create`. */
export const START_DELAY_S = 120
/**
 * Length of one challenge day (T33). Short by default, so the whole challenge
 * (reports, settle, refunds) fits in the demo; `DEMO_DAY_SECONDS=86400` for real days.
 */
export const DAY_SECONDS = Number(process.env.DEMO_DAY_SECONDS ?? 10 * 60)

/** SOL each scripted player gets for rent and fees (the pool creator pays the most rent). */
export const BOT_SOL_LAMPORTS = 50_000_000n

/**
 * The scripted players and their screen time per day, in minutes. The first
 * one creates the pool. Day 1: Marko and Luka go over the limit, Ana stays under.
 */
export const CREW = [
  { name: 'Marko', minutes: [254, 96, 301] },
  { name: 'Ana', minutes: [132, 188, 140] },
  { name: 'Luka', minutes: [211, 150, 175] },
] as const

export type CrewMember = (typeof CREW)[number]

export interface DemoState {
  programAddress: Address
  pool: Address
  challenge: Address
  /** Unix seconds when day 1 starts. */
  start: number
  /** Length of one day in seconds. */
  daySeconds: number
}

const stateFile = fileURLToPath(new URL('../../../../.demo/state.json', import.meta.url))

export function saveState(state: DemoState) {
  mkdirSync(dirname(stateFile), { recursive: true })
  writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`)
}

export function loadState(): DemoState {
  try {
    return JSON.parse(readFileSync(stateFile, 'utf8')) as DemoState
  } catch {
    throw new Error(`No demo yet (${stateFile} is missing). Run \`pnpm demo create\` first.`)
  }
}
