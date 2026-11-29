// Queries of the game database (T38, schema in apps/web/migrations). Typed
// against the small part of Cloudflare D1 we use, so tests can pass a fake.

export interface D1Statement {
  bind(...values: unknown[]): D1Statement
  first<T>(): Promise<T | null>
  all<T>(): Promise<{ results: T[] }>
  run(): Promise<{ meta?: { changes?: number } }>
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
  /** Unix seconds; days that ended before it do not count against the player. */
  joined_at: number
}
/** A challenge in the player's list (the switcher). */
export interface ChallengeListRow extends ChallengeRow {
  member_count: number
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

/** The player's challenges with their crew sizes, the one that started last first. */
export async function challengesOf(db: Db, playerId: string): Promise<ChallengeListRow[]> {
  const { results } = await db
    .prepare(
      `SELECT c.*, (SELECT count(*) FROM members all_m WHERE all_m.challenge_id = c.id) AS member_count
       FROM challenges c JOIN members m ON m.challenge_id = c.id WHERE m.player_id = ? ORDER BY c.start DESC`,
    )
    .bind(playerId)
    .all<ChallengeListRow>()
  return results
}

/** Everyone in `fromId` joins `toId`: the crew plays again without new invites. */
export async function copyMembers(db: Db, fromId: string, toId: string, now: number): Promise<void> {
  await db
    .prepare('INSERT INTO members (challenge_id, player_id, joined_at) SELECT ?, player_id, ? FROM members WHERE challenge_id = ? ON CONFLICT DO NOTHING')
    .bind(toId, now, fromId)
    .run()
}

export async function membersOf(db: Db, challengeId: string): Promise<MemberRow[]> {
  const { results } = await db
    .prepare('SELECT m.player_id, p.name, m.joined_at FROM members m JOIN players p ON p.id = m.player_id WHERE m.challenge_id = ? ORDER BY m.joined_at')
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
  // One statement, so two copies of a report sent at once cannot both pass a check and then collide.
  const result = await db
    .prepare('INSERT INTO day_reports (challenge_id, player_id, day, minutes, reported_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
    .bind(report.challengeId, report.playerId, report.day, report.minutes, report.now)
    .run()
  return (result.meta?.changes ?? 0) > 0
}

export interface LiveRow {
  player_id: string
  day: number
  minutes: number
  updated_at: number
}

/** Keeps the newest measurement of the day; an older one arriving late changes nothing. */
export async function upsertLive(db: Db, row: LiveRow & { challenge_id: string }): Promise<void> {
  await db
    .prepare(
      `INSERT INTO live_minutes (challenge_id, player_id, day, minutes, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (challenge_id, player_id, day) DO UPDATE SET minutes = excluded.minutes, updated_at = excluded.updated_at
       WHERE excluded.updated_at > live_minutes.updated_at`,
    )
    .bind(row.challenge_id, row.player_id, row.day, row.minutes, row.updated_at)
    .run()
}

export async function liveOf(db: Db, challengeId: string): Promise<LiveRow[]> {
  const { results } = await db
    .prepare('SELECT player_id, day, minutes, updated_at FROM live_minutes WHERE challenge_id = ?')
    .bind(challengeId)
    .all<LiveRow>()
  return results
}
