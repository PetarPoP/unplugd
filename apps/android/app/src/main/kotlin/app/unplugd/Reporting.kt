package app.unplugd

import java.util.Base64

const val DAY_MILLIS = 24L * 60 * 60 * 1000

/**
 * How far back we trust the usage events. Android keeps them only for a few
 * days; an older day that was never sent stays unreported, and the program
 * counts it as over the limit at `claim_refund`.
 */
const val EVENT_RETENTION_MILLIS = 6 * DAY_MILLIS

/** A challenge the player is in. `start` is Unix seconds, like `Challenge.start` on-chain. */
data class TrackedChallenge(val address: String, val start: Long, val days: Int, val reported: Set<Int> = emptySet())

/** Day `day` (0-based) runs from `start + day` days to `start + day + 1` days, as in the program. */
fun dayWindowMillis(challenge: TrackedChallenge, day: Int): LongRange {
  val from = challenge.start * 1000 + day * DAY_MILLIS
  return from until from + DAY_MILLIS
}

/** Finished days that still need a report and whose events Android still has. */
fun daysToReport(challenge: TrackedChallenge, now: Long): List<Int> =
  (0 until challenge.days).filter { day ->
    val window = dayWindowMillis(challenge, day)
    val end = window.last + 1
    day !in challenge.reported && end <= now && now - end < EVENT_RETENTION_MILLIS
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
  /** 200: on-chain, the day is done. */
  data object Sent : ReportOutcome
  /** 400 / 401: rejected for good, drop the day. */
  data object Rejected : ReportOutcome
  /** 503 or a network error: keep the day and try again after `seconds`. */
  data class RetryLater(val seconds: Long) : ReportOutcome
}

private const val DEFAULT_RETRY_SECONDS = 15L * 60

/** The response contract in apps/web/src/server/oracle/endpoint.ts. */
fun reportOutcome(status: Int?, retryAfter: String?): ReportOutcome = when (status) {
  200 -> ReportOutcome.Sent
  400, 401 -> ReportOutcome.Rejected
  else -> ReportOutcome.RetryLater(retryAfter?.trim()?.toLongOrNull()?.coerceAtLeast(1) ?: DEFAULT_RETRY_SECONDS)
}
