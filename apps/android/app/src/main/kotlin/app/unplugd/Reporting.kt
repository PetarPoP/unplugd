package app.unplugd

import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.Base64

const val DAY_MILLIS = 24L * 60 * 60 * 1000

/**
 * How far back we trust the usage events. Android keeps them only for a few
 * days; an older day that was never sent stays unreported, and the program
 * counts it as over the limit at `claim_refund`.
 */
const val EVENT_RETENTION_MILLIS = 6 * DAY_MILLIS

/** A challenge the player is in, and the days already sent for it. */
data class TrackedChallenge(val address: String, val reported: Set<Int> = emptySet())

/**
 * `start` (Unix seconds), `days`, whether it is settled and the length of one
 * day in seconds (86 400, or shorter for demos), read from the challenge's on-chain account.
 */
data class ChallengeSchedule(
  val start: Long,
  val days: Int,
  val settled: Boolean = false,
  val daySeconds: Long = DAY_MILLIS / 1000,
  /** A free challenge from the site's database (T38), not an on-chain one. */
  val free: Boolean = false,
) {
  val dayMillis: Long get() = daySeconds * 1000
}

/** True once nothing of the challenge can be reported anymore: settled, or every day too old. */
fun isOver(schedule: ChallengeSchedule, now: Long): Boolean =
  schedule.settled || now - (dayWindowMillis(schedule, schedule.days - 1).last + 1) >= EVENT_RETENTION_MILLIS

/** Day `day` (0-based) runs from `start + day` days to `start + day + 1` days, as in the program. */
fun dayWindowMillis(schedule: ChallengeSchedule, day: Int): LongRange {
  val from = schedule.start * 1000 + day * schedule.dayMillis
  return from until from + schedule.dayMillis
}

/** When the next day of the challenge ends (Unix millis), or null after the last day. */
fun nextDayEnd(schedule: ChallengeSchedule, now: Long): Long? =
  (0 until schedule.days).map { dayWindowMillis(schedule, it).last + 1 }.firstOrNull { it > now }

/** Finished days that still need a report and whose events Android still has. */
fun daysToReport(schedule: ChallengeSchedule, reported: Set<Int>, now: Long): List<Int> =
  (0 until schedule.days).filter { day ->
    val end = dayWindowMillis(schedule, day).last + 1
    day !in reported && end <= now && now - end < EVENT_RETENTION_MILLIS
  }

private val CHALLENGE_DISCRIMINATOR = byteArrayOf(119, -6, -95, 121, 119, 81, 22, -48)
private const val DAYS_OFFSET = 59
private const val START_OFFSET = 61
private const val STATE_OFFSET = 101
private const val STATE_SETTLED: Byte = 1
private const val DAY_SECONDS_OFFSET = 114
private const val CHALLENGE_SIZE = DAY_SECONDS_OFFSET + 4

/**
 * The schedule from a `Challenge` account's data, or null if the data is not a
 * Challenge. Offsets follow the field order in programs/unplugd/idl/unplugd.json:
 * discriminator, pool, challenge_id, mode, daily_limit_min, stake, days, start,
 * oracle, state, participants, total_staked, bump, vault_bump, day_seconds.
 */
fun parseChallengeSchedule(data: ByteArray): ChallengeSchedule? {
  if (data.size < CHALLENGE_SIZE || !data.copyOfRange(0, 8).contentEquals(CHALLENGE_DISCRIMINATOR)) return null
  val buffer = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN)
  val daySeconds = buffer.getInt(DAY_SECONDS_OFFSET).toLong() and 0xffffffffL
  if (daySeconds == 0L) return null
  return ChallengeSchedule(
    start = buffer.getLong(START_OFFSET),
    days = buffer.getShort(DAYS_OFFSET).toInt() and 0xffff,
    settled = data[STATE_OFFSET] == STATE_SETTLED,
    daySeconds = daySeconds,
  )
}

/** The JSON body of `POST /api/sot/report` (apps/web/src/server/oracle/report.ts). */
fun reportBody(
  wallet: String,
  key: DeviceKey,
  linkSignature: String,
  challenge: String,
  day: Int,
  minutes: Int,
): String {
  val signature = Base64.getEncoder().encodeToString(key.sign(dayReportMessage(wallet, challenge, day, minutes)))
  // Every value is Base58, Base64 or a number, so none needs JSON escaping.
  return """{"wallet":"$wallet","device":"${key.address}","linkSignature":"$linkSignature",""" +
    """"challenge":"$challenge","day":$day,"minutes":$minutes,"signature":"$signature"}"""
}

sealed interface ReportOutcome {
  /** 200: the server has the day (a staked one goes on-chain after the last day), the app is done with it. */
  data object Sent : ReportOutcome
  /** 400 / 401 about this report: rejected for good, drop the day. */
  data object Rejected : ReportOutcome
  /** 401 `bad-link-signature`: the stored link is wrong, not the day. Drop the link, keep the days. */
  data object LinkInvalid : ReportOutcome
  /** 503 or a network error: keep the day and try again after `seconds`. */
  data class RetryLater(val seconds: Long) : ReportOutcome
}

private const val DEFAULT_RETRY_SECONDS = 15L * 60

/** The response contract in apps/web/src/server/oracle/endpoint.ts. */
fun reportOutcome(status: Int?, retryAfter: String?, body: String? = null): ReportOutcome = when {
  status == 200 -> ReportOutcome.Sent
  status == 401 && body?.contains("\"bad-link-signature\"") == true -> ReportOutcome.LinkInvalid
  status == 400 || status == 401 -> ReportOutcome.Rejected
  else -> ReportOutcome.RetryLater(retrySeconds(retryAfter))
}

private fun retrySeconds(header: String?): Long = header?.trim()?.toLongOrNull()?.coerceAtLeast(1) ?: DEFAULT_RETRY_SECONDS

/** A free challenge's schedule from the site's `GET /api/challenge/<id>` (T38). */
fun parseFreeSchedule(json: String): ChallengeSchedule {
  val body = org.json.JSONObject(json)
  return ChallengeSchedule(
    start = body.getLong("start"),
    days = body.getInt("days"),
    settled = body.optBoolean("settled", false),
    daySeconds = body.getLong("daySeconds"),
    free = true,
  )
}

/**
 * The challenges whose finished days to send, in order. Free ones go first, so an on-chain day
 * the oracle keeps asking to retry cannot hold back the database ones. An on-chain challenge
 * needs the wallet link (its participant is the wallet), so its days wait until linked.
 */
fun reportQueue(
  active: List<Pair<TrackedChallenge, ChallengeSchedule>>,
  linked: Boolean,
): List<Pair<TrackedChallenge, ChallengeSchedule>> =
  active.filter { (_, schedule) -> schedule.free || linked }.sortedByDescending { (_, schedule) -> schedule.free }

/** The day running at `now` (0-based), or null before the first and after the last (T43). */
fun runningDay(schedule: ChallengeSchedule, now: Long): Int? {
  val since = now - schedule.start * 1000
  val day = if (since < 0) -1 else (since / schedule.dayMillis).toInt()
  return day.takeIf { it in 0 until schedule.days }
}

/** The last live minutes the server took for a challenge: its day, the minutes and when (Unix millis). */
data class LiveSent(val day: Int, val minutes: Int, val at: Long)

/**
 * How often live minutes go out while a free challenge runs (T52). Screen time only grows while
 * the screen is on, and then Doze does not hold back short work, so a few minutes is on time.
 */
const val LIVE_INTERVAL_MILLIS = 3 * 60_000L
const val LIVE_MIN_INTERVAL_MILLIS = 60_000L

/** Unchanged minutes are sent again after this, so the crew sees they are still current. */
const val LIVE_RESEND_MILLIS = 10 * 60_000L

/** Send unless the server already has these minutes for this day, from less than LIVE_RESEND_MILLIS ago. */
fun shouldSendLive(last: LiveSent?, day: Int, minutes: Int, now: Long): Boolean =
  last == null || last.day != day || last.minutes != minutes || now - last.at >= LIVE_RESEND_MILLIS

/** A short demo day gets about three sends per day; never more often than once a minute. */
fun liveInterval(schedule: ChallengeSchedule): Long =
  minOf(LIVE_INTERVAL_MILLIS, schedule.dayMillis / 3).coerceAtLeast(LIVE_MIN_INTERVAL_MILLIS)

/**
 * When the live minutes go out next: the shortest interval of the running free challenges, or the
 * first start of one still to come. Null when no free challenge runs or will, which ends the chain.
 */
fun nextLiveDelay(schedules: List<ChallengeSchedule>, now: Long): Long? =
  schedules.filter { it.free && !it.settled }.mapNotNull { s ->
    when {
      runningDay(s, now) != null -> liveInterval(s)
      now < s.start * 1000 -> s.start * 1000 - now
      else -> null
    }
  }.minOrNull()?.coerceAtLeast(LIVE_MIN_INTERVAL_MILLIS)

/** Body of `POST /api/sot/live`: screen time so far in the running day, signed by the device key (T43). */
fun liveBody(key: DeviceKey, challenge: String, day: Int, minutes: Int, atSeconds: Long): String {
  val signature = Base64.getEncoder().encodeToString(key.sign(liveMessage(key.address, challenge, day, minutes, atSeconds)))
  return """{"device":"${key.address}","challenge":"$challenge","day":$day,"minutes":$minutes,"at":$atSeconds,"signature":"$signature"}"""
}
