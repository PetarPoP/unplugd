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
import kotlinx.coroutines.withContext
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/**
 * Sends every finished, unreported challenge day to the oracle
 * (`POST /api/sot/report`). Runs every hour, so missed days catch up as soon
 * as the phone is online again.
 */
class ReportWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
  override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
    val store = Store(applicationContext)
    val usage = UsageSource(applicationContext)
    val (wallet, linkSignature) = store.link ?: return@withContext Result.success()
    if (!usage.hasAccess() || System.currentTimeMillis() < store.retryAt) return@withContext Result.success()

    val reporter = Reporter(store, usage, wallet, linkSignature)
    for (challenge in store.challenges) {
      val schedule = ChainReader.challengeSchedule(challenge.address) ?: continue
      if (isOver(schedule, System.currentTimeMillis())) {
        store.untrack(challenge.address)
        continue
      }
      if (!reporter.report(challenge, schedule)) break
    }
    Result.success()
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
            store.retryAt = now + outcome.seconds * 1000
            return false
          }
        }
      }
      return true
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
    private const val TAG = "unplugd"
    private const val NAME = "report-days"
    private val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    /** Hourly reports, plus one run now (after a link or a new challenge). */
    fun schedule(context: Context) {
      val work = WorkManager.getInstance(context)
      // The first hourly run waits an hour; the one-off job below covers right now.
      val hourly = PeriodicWorkRequestBuilder<ReportWorker>(1, TimeUnit.HOURS)
        .setInitialDelay(1, TimeUnit.HOURS)
        .setConstraints(online)
        .build()
      work.enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.KEEP, hourly)
      // Unique, so app opens while offline do not queue up parallel runs.
      val now = OneTimeWorkRequestBuilder<ReportWorker>().setConstraints(online).build()
      work.enqueueUniqueWork("$NAME-now", ExistingWorkPolicy.KEEP, now)
    }
  }
}
