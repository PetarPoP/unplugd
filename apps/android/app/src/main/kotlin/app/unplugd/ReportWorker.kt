package app.unplugd

import android.content.Context
import android.util.Log
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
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

    val key = store.deviceKey
    val now = System.currentTimeMillis()
    for (challenge in store.challenges) {
      for (day in daysToReport(challenge, now)) {
        val window = dayWindowMillis(challenge, day)
        val minutes = usage.minutes(window.first, window.last + 1)
        val body = reportBody(wallet, key, linkSignature, challenge.address, day, minutes)
        when (val outcome = post(body)) {
          ReportOutcome.Sent, ReportOutcome.Rejected -> {
            Log.i(TAG, "day $day of ${challenge.address}: $minutes min, $outcome")
            store.markReported(challenge.address, day)
          }
          is ReportOutcome.RetryLater -> {
            Log.i(TAG, "day $day of ${challenge.address}: $minutes min, retry in ${outcome.seconds} s")
            store.retryAt = now + outcome.seconds * 1000
            return@withContext Result.success()
          }
        }
      }
    }
    Result.success()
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
      reportOutcome(connection.responseCode, connection.getHeaderField("retry-after"))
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
      val hourly = PeriodicWorkRequestBuilder<ReportWorker>(1, TimeUnit.HOURS).setConstraints(online).build()
      work.enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.KEEP, hourly)
      work.enqueue(OneTimeWorkRequestBuilder<ReportWorker>().setConstraints(online).build())
    }
  }
}
