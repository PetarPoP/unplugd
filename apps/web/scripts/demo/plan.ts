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
  // The program's rule: whole minutes, at least 2.
  if (!Number.isInteger(value) || value % 60 !== 0 || value < 120 || value > REAL_DAY_S) {
    throw new Error(`DEMO_DAY_SECONDS must be whole minutes, from 120 to ${REAL_DAY_S}`)
  }
  return value
}

/**
 * Length of one challenge day (T33). 10 minutes by default, so the whole
 * challenge (reports, settle, refunds) fits in the demo; `DEMO_DAY_SECONDS=86400` for real days.
 */
export const DAY_SECONDS = daySeconds()
const DAY_MINUTES = DAY_SECONDS / 60

/**
 * 3 hours on real days. A short day must leave room to go over, so the limit
 * is half the day (5 minutes in a 10-minute day).
 */
export const DAILY_LIMIT_MIN = DAY_SECONDS === REAL_DAY_S ? 180 : Math.max(1, Math.floor(DAY_MINUTES / 2))

/** SOL each scripted player gets for rent and fees (the pool creator pays the most rent). */
export const BOT_SOL_LAMPORTS = 50_000_000n

/** Minutes against the limit, on real days; short days keep the same over / under story. */
function day(realMinutes: number): number {
  if (DAY_SECONDS === REAL_DAY_S) return realMinutes
  const over = realMinutes > 180
  return over ? Math.min(DAY_MINUTES, DAILY_LIMIT_MIN + 1 + (realMinutes % 3)) : Math.max(0, DAILY_LIMIT_MIN - 1 - (realMinutes % 3))
}

/**
 * The scripted players and their screen time per day, in minutes. The first
 * one creates the pool. Marko goes over on days 1 and 3, Ana on day 2, Luka on day 1.
 */
export const CREW = [
  { name: 'Marko', minutes: [254, 96, 301].map(day) },
  { name: 'Ana', minutes: [132, 188, 140].map(day) },
  { name: 'Luka', minutes: [211, 150, 175].map(day) },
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
