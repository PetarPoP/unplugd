// Day reports of staked challenges (T45): the record of what each phone sent,
// and the source of the oracle's final `report_days` (src/server/oracle/final.ts).
import type { Db } from './store'

export interface ChainReportRow {
  day: number
  minutes: number
}

/** Stores a day; false when that wallet already has a report for it (the first one wins). */
export async function insertChainReport(
  db: Db,
  report: { challenge: string; wallet: string; day: number; minutes: number; device: string; now: number },
): Promise<boolean> {
  const result = await db
    .prepare(
      'INSERT INTO chain_reports (challenge, wallet, day, minutes, device, reported_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
    )
    .bind(report.challenge, report.wallet, report.day, report.minutes, report.device, report.now)
    .run()
  return (result.meta?.changes ?? 0) > 0
}

export async function chainReportsOf(db: Db, challenge: string, wallet: string): Promise<ChainReportRow[]> {
  const { results } = await db
    .prepare('SELECT day, minutes FROM chain_reports WHERE challenge = ? AND wallet = ? ORDER BY day')
    .bind(challenge, wallet)
    .all<ChainReportRow>()
  return results
}

export interface ChainReportOfWallet extends ChainReportRow {
  wallet: string
}

/** Every stored day of a challenge, for all its players (one query). */
export async function chainReportsOfChallenge(db: Db, challenge: string): Promise<ChainReportOfWallet[]> {
  const { results } = await db
    .prepare('SELECT wallet, day, minutes FROM chain_reports WHERE challenge = ? ORDER BY wallet, day')
    .bind(challenge)
    .all<ChainReportOfWallet>()
  return results
}
