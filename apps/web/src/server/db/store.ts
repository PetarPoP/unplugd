// Queries of the game database (T38, schema in apps/web/migrations). Typed
// against the small part of Cloudflare D1 we use, so tests can pass a fake.

export interface D1Statement {
  bind(...values: unknown[]): D1Statement
  first<T>(): Promise<T | null>
  all<T>(): Promise<{ results: T[] }>
  run(): Promise<unknown>
}
export interface Db {
  prepare(sql: string): D1Statement
}

export interface ChallengeRow {
  id: string
  creator: string
  goal_label: string
  team: number
  daily_limit_min: number
  days: number
  day_seconds: number
  start: number
  created_at: number
}
export interface MemberRow {
  player_id: string
  name: string | null
}
export interface ReportRow {
  player_id: string
  day: number
  minutes: number
}

/** Creates the player on first sight; returns its nickname (null until set). */
export async function upsertPlayer(db: Db, id: string, now: number): Promise<string | null> {
  await db.prepare('INSERT INTO players (id, created_at) VALUES (?, ?) ON CONFLICT (id) DO NOTHING').bind(id, now).run()
  const row = await db.prepare('SELECT name FROM players WHERE id = ?').bind(id).first<{ name: string | null }>()
  return row?.name ?? null
}

export async function setName(db: Db, id: string, name: string): Promise<void> {
  await db.prepare('UPDATE players SET name = ? WHERE id = ?').bind(name, id).run()
}

export async function insertChallenge(db: Db, row: ChallengeRow): Promise<void> {
  await db
    .prepare(
      'INSERT INTO challenges (id, creator, goal_label, team, daily_limit_min, days, day_seconds, start, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(row.id, row.creator, row.goal_label, row.team, row.daily_limit_min, row.days, row.day_seconds, row.start, row.created_at)
    .run()
}

export async function addMember(db: Db, challengeId: string, playerId: string, now: number): Promise<void> {
  await db
    .prepare('INSERT INTO members (challenge_id, player_id, joined_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
    .bind(challengeId, playerId, now)
    .run()
}

export function getChallenge(db: Db, id: string): Promise<ChallengeRow | null> {
  return db.prepare('SELECT * FROM challenges WHERE id = ?').bind(id).first<ChallengeRow>()
}

/** The player's challenges, the one that started last first. */
export async function challengesOf(db: Db, playerId: string): Promise<ChallengeRow[]> {
  const { results } = await db
    .prepare('SELECT c.* FROM challenges c JOIN members m ON m.challenge_id = c.id WHERE m.player_id = ? ORDER BY c.start DESC')
    .bind(playerId)
    .all<ChallengeRow>()
  return results
}

export async function membersOf(db: Db, challengeId: string): Promise<MemberRow[]> {
  const { results } = await db
    .prepare('SELECT m.player_id, p.name FROM members m JOIN players p ON p.id = m.player_id WHERE m.challenge_id = ? ORDER BY m.joined_at')
    .bind(challengeId)
    .all<MemberRow>()
  return results
}

export async function reportsOf(db: Db, challengeId: string): Promise<ReportRow[]> {
  const { results } = await db
    .prepare('SELECT player_id, day, minutes FROM day_reports WHERE challenge_id = ?')
    .bind(challengeId)
    .all<ReportRow>()
  return results
}

export async function isMember(db: Db, challengeId: string, playerId: string): Promise<boolean> {
  const row = await db.prepare('SELECT 1 AS one FROM members WHERE challenge_id = ? AND player_id = ?').bind(challengeId, playerId).first()
  return row !== null
}

/** Stores a finished day; a day already reported keeps its first value (false). */
export async function insertReport(db: Db, report: { challengeId: string; playerId: string; day: number; minutes: number; now: number }) {
  const existing = await db
    .prepare('SELECT 1 AS one FROM day_reports WHERE challenge_id = ? AND player_id = ? AND day = ?')
    .bind(report.challengeId, report.playerId, report.day)
    .first()
  if (existing) return false
  await db
    .prepare('INSERT INTO day_reports (challenge_id, player_id, day, minutes, reported_at) VALUES (?, ?, ?, ?, ?)')
    .bind(report.challengeId, report.playerId, report.day, report.minutes, report.now)
    .run()
  return true
}
