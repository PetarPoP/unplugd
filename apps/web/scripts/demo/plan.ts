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
/** Day 1 starts this soon after `create`. */
export const START_DELAY_S = 120

const REAL_DAY_S = 86_400
function daySeconds(): number {
  const value = Number(process.env.DEMO_DAY_SECONDS || 10 * 60)
  if (!Number.isInteger(value) || value < 60 || value > REAL_DAY_S) {
    throw new Error(`DEMO_DAY_SECONDS must be a whole number from 60 to ${REAL_DAY_S}`)
  }
  return value
}

/**
 * Length of one challenge day (T33). 10 minutes by default, so the whole
 * challenge (reports, settle, refunds) fits in the demo; `DEMO_DAY_SECONDS=86400` for real days.
 */
export const DAY_SECONDS = daySeconds()
const realDays = DAY_SECONDS === REAL_DAY_S

/**
 * The limit and the minutes must fit in a day: in a 10-minute day the demo
 * phone can use at most 10 minutes, so short days use a 5-minute limit.
 */
export const DAILY_LIMIT_MIN = realDays ? 180 : 5

/** SOL each scripted player gets for rent and fees (the pool creator pays the most rent). */
export const BOT_SOL_LAMPORTS = 50_000_000n

/**
 * The scripted players and their screen time per day, in minutes. The first
 * one creates the pool. Day 1: Marko and Luka go over the limit, Ana stays under.
 */
export const CREW = [
  { name: 'Marko', minutes: realDays ? [254, 96, 301] : [8, 2, 9] },
  { name: 'Ana', minutes: realDays ? [132, 188, 140] : [3, 4, 2] },
  { name: 'Luka', minutes: realDays ? [211, 150, 175] : [7, 4, 5] },
]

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
