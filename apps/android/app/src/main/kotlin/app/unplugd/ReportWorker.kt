package app.unplugd

import android.content.Context
import android.util.Log
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/**
 * Sends every finished, unreported challenge day to the oracle
 * (`POST /api/sot/report`), and today's minutes so far (`/api/sot/live`, T43).
 * Runs every 15 minutes (WorkManager's shortest period), so missed days catch up as soon
 * as the phone is online again.
 */
class ReportWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
  // One run at a time: the periodic, "now" and day-end jobs have different names, so WorkManager
  // can start them together, and parallel runs sent the same days twice.
  override suspend fun doWork(): Result = runLock.withLock { report() }

  private suspend fun report(): Result = withContext(Dispatchers.IO) {
    val store = Store(applicationContext)
    val usage = UsageSource(applicationContext)
    // Without a wallet link the phone reports for itself, which only free challenges (T38) accept; see the loop.
    val (wallet, linkSignature) = store.link ?: (store.deviceKey.address to "")
    if (!usage.hasAccess()) return@withContext Result.success()

    val active = activeChallenges(store, usage)
    // The oracle asked for a retry at retryAt; the run scheduled below comes back then.
    if (System.currentTimeMillis() >= store.retryAt) {
      val reporter = Reporter(store, usage, wallet, linkSignature)
      for ((challenge, schedule) in reportQueue(active, store.link != null)) {
        if (!reporter.report(challenge, schedule)) break
      }
    }
    // The next day end, or the oracle's retry time if that comes first (e.g. a 503 after the last day).
    val now = System.currentTimeMillis()
    val nextEnd = active.mapNotNull { (_, schedule) -> nextDayEnd(schedule, now) }.minOrNull()
    val retry = store.retryAt.takeIf { it > now }
    listOfNotNull(nextEnd, retry).minOrNull()?.let { runAt(applicationContext, it) }
    Result.success()
  }

  /**
   * The tracked challenges that still run, with their schedules; drops the finished ones.
   * Sends each free one's live minutes on the way: before any day report and even while the
   * oracle asks for a retry, so an on-chain day it keeps refusing cannot hide them from the crew.
   */
  private fun activeChallenges(store: Store, usage: UsageSource): List<Pair<TrackedChallenge, ChallengeSchedule>> =
    store.challenges.mapNotNull { challenge ->
      val schedule = ChainReader.challengeSchedule(challenge.address) ?: return@mapNotNull null
      val now = System.currentTimeMillis()
      if (isOver(schedule, now)) {
        store.untrack(challenge.address)
        return@mapNotNull null
      }
      if (schedule.free) sendLive(store.deviceKey, usage, challenge.address, schedule, now)
      challenge to schedule
    }

  private inner class Reporter(
    private val store: Store,
    private val usage: UsageSource,
    private val wallet: String,
    private val linkSignature: String,
  ) {
    private val key = store.deviceKey
    private val now = System.currentTimeMillis()

    /** Sends the challenge's pending days; false when this run must stop. */
    fun report(challenge: TrackedChallenge, schedule: ChallengeSchedule): Boolean {
      for (day in daysToReport(schedule, challenge.reported, now)) {
        val window = dayWindowMillis(schedule, day)
        val minutes = usage.minutes(window.first, window.last + 1) ?: continue
        val outcome = post(reportBody(wallet, key, linkSignature, challenge.address, day, minutes))
        Log.i(TAG, "day $day of ${challenge.address}: $minutes min, $outcome")
        when (outcome) {
          ReportOutcome.Sent, ReportOutcome.Rejected -> store.markReported(challenge.address, day)
          ReportOutcome.LinkInvalid -> {
            store.link = null
            return false
          }
          is ReportOutcome.RetryLater -> {
            store.retryAt = System.currentTimeMillis() + outcome.seconds * 1000
            return false
          }
        }
      }
      return true
    }
  }

  /** Screen time so far today, so the crew sees it live (T43). Display only, so a failure is just logged. */
  private fun sendLive(key: DeviceKey, usage: UsageSource, address: String, schedule: ChallengeSchedule, now: Long) {
    val day = runningDay(schedule, now) ?: return
    val minutes = usage.minutes(dayWindowMillis(schedule, day).first, now) ?: return
    val connection = URL("${BuildConfig.SITE_URL}/api/sot/live").openConnection() as HttpURLConnection
    try {
      connection.requestMethod = "POST"
      connection.doOutput = true
      connection.connectTimeout = 15_000
      connection.readTimeout = 30_000
      connection.setRequestProperty("content-type", "application/json")
      connection.outputStream.use { it.write(liveBody(key, address, day, minutes, now / 1000).toByteArray()) }
      Log.i(TAG, "live $address day $day: $minutes min, ${connection.responseCode}")
    } catch (e: IOException) {
      Log.w(TAG, "live failed", e)
    } finally {
      connection.disconnect()
    }
  }

  private fun post(body: String): ReportOutcome {
    val connection = URL("${BuildConfig.SITE_URL}/api/sot/report").openConnection() as HttpURLConnection
    return try {
      connection.requestMethod = "POST"
      connection.doOutput = true
      connection.connectTimeout = 15_000
      connection.readTimeout = 30_000
      connection.setRequestProperty("content-type", "application/json")
      connection.outputStream.use { it.write(body.toByteArray()) }
      val status = connection.responseCode
      val errorBody = if (status >= 400) connection.errorStream?.bufferedReader()?.use { it.readText() } else null
      reportOutcome(status, connection.getHeaderField("retry-after"), errorBody)
    } catch (e: IOException) {
      Log.w(TAG, "report failed", e)
      reportOutcome(null, null)
    } finally {
      connection.disconnect()
    }
  }

  companion object {
    private val runLock = Mutex()
    private const val TAG = "unplugd"
    private const val NAME = "report-days"
    private val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    /** Runs every 15 minutes, plus one run now (an app open, a link or a new challenge). */
    fun schedule(context: Context) {
      val work = WorkManager.getInstance(context)
      // The first periodic run waits a period; the one-off job below covers right now.
      val periodic = PeriodicWorkRequestBuilder<ReportWorker>(15, TimeUnit.MINUTES)
        .setInitialDelay(15, TimeUnit.MINUTES)
        .setConstraints(online)
        .build()
      // UPDATE moves phones that had the hourly job to the new period.
      work.enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.UPDATE, periodic)
      // Unique, so app opens while offline do not queue up parallel runs.
      val now = OneTimeWorkRequestBuilder<ReportWorker>().setConstraints(online).build()
      work.enqueueUniqueWork("$NAME-now", ExistingWorkPolicy.KEEP, now)
    }

    /** Slack after a day ends, so the chain's clock has passed it too. */
    private const val DAY_END_SLACK_MILLIS = 20_000L

    /**
     * One run just after `at` (a day end or the oracle's retry time), so a day
     * is sent soon after it ends, not up to an hour later. REPLACE also cancels
     * the run that calls this, which is fine: it is its last step.
     */
    private fun runAt(context: Context, at: Long) {
      val delay = (at - System.currentTimeMillis() + DAY_END_SLACK_MILLIS).coerceAtLeast(0)
      val next = OneTimeWorkRequestBuilder<ReportWorker>()
        .setInitialDelay(delay, TimeUnit.MILLISECONDS)
        .setConstraints(online)
        .build()
      WorkManager.getInstance(context).enqueueUniqueWork("$NAME-day-end", ExistingWorkPolicy.REPLACE, next)
    }
  }
}
