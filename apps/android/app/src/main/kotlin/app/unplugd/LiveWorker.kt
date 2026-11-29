package app.unplugd

import android.content.Context
import android.util.Log
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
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
 * Sends today's minutes so far for every running free challenge (`POST /api/sot/live`, T43), then
 * runs again a few minutes later while one still runs (T52). Only live minutes: the day reports
 * stay with [ReportWorker]. A chain of one-time runs, not a periodic job, because periodic work
 * waits at least 15 minutes. While the screen is off Doze holds the next run back, but the minutes
 * do not grow then either.
 */
class LiveWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
  // Its own lock: it touches other Store keys than ReportWorker, so the two may run together.
  override suspend fun doWork(): Result = liveLock.withLock { sendAll() }

  private suspend fun sendAll(): Result = withContext(Dispatchers.IO) {
    val store = Store(applicationContext)
    val usage = UsageSource(applicationContext)
    if (!usage.hasAccess()) return@withContext Result.success()
    val schedules = schedules(store)
    // Only this worker writes liveSent; drop the challenges no longer tracked.
    store.liveSent = store.liveSent.filterKeys { it in schedules }
    for ((address, schedule) in schedules) {
      if (schedule.free) send(store, usage, address, schedule)
    }
    val delay = nextLiveDelay(schedules.values.toList(), System.currentTimeMillis())
    Log.i(TAG, "live run done, next in ${delay?.let { "${it / 1000} s" } ?: "never"}")
    // Replaced by an app open while the HTTP call blocked: the new run queues the next one, not this one.
    if (isStopped) return@withContext Result.success()
    delay?.let { next(applicationContext, it) }
    Result.success()
  }

  /** The tracked challenges' schedules; one the last report run has not seen yet is read now. */
  private fun schedules(store: Store): Map<String, ChallengeSchedule> {
    val known = store.schedules
    return store.challenges.mapNotNull { challenge ->
      val schedule = known[challenge.address] ?: ChainReader.challengeSchedule(challenge.address)
      schedule?.let { challenge.address to it }
    }.toMap()
  }

  /** Display only, so a failure is just logged; the next run tries again. */
  private fun send(store: Store, usage: UsageSource, address: String, schedule: ChallengeSchedule) {
    val now = System.currentTimeMillis()
    val day = runningDay(schedule, now) ?: return
    val minutes = usage.minutes(dayWindowMillis(schedule, day).first, now) ?: return
    if (!shouldSendLive(store.liveSent[address], day, minutes, now)) return
    val connection = URL("${BuildConfig.SITE_URL}/api/sot/live").openConnection() as HttpURLConnection
    try {
      connection.requestMethod = "POST"
      connection.doOutput = true
      connection.connectTimeout = 15_000
      connection.readTimeout = 30_000
      connection.setRequestProperty("content-type", "application/json")
      connection.outputStream.use { it.write(liveBody(store.deviceKey, address, day, minutes, now / 1000).toByteArray()) }
      val status = connection.responseCode
      Log.i(TAG, "live $address day $day: $minutes min, $status")
      // A 400/401 (left the crew, a wrong clock) will not get better by asking every 3 minutes.
      if (status == 200 || status == 400 || status == 401) store.liveSent = store.liveSent + (address to LiveSent(day, minutes, now))
    } catch (e: IOException) {
      Log.w(TAG, "live failed", e)
    } finally {
      connection.disconnect()
    }
  }

  companion object {
    private val liveLock = Mutex()
    private const val TAG = "unplugd"
    private const val NAME = "live-minutes"
    private val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    /** Sends now and starts the chain again (an app open, a link or a new challenge). */
    fun startNow(context: Context) = enqueue(context, 0, ExistingWorkPolicy.REPLACE)

    /** Starts the chain unless it is already waiting or running (from the report runs, e.g. after a reboot). */
    fun ensure(context: Context) = enqueue(context, 0, ExistingWorkPolicy.KEEP)

    /**
     * The run's last step. APPEND waits for this run to finish; REPLACE would cancel it while it
     * still runs.
     */
    private fun next(context: Context, delay: Long) = enqueue(context, delay, ExistingWorkPolicy.APPEND_OR_REPLACE)

    private fun enqueue(context: Context, delay: Long, policy: ExistingWorkPolicy) {
      val work = OneTimeWorkRequestBuilder<LiveWorker>()
        .setInitialDelay(delay, TimeUnit.MILLISECONDS)
        .setConstraints(online)
        .build()
      WorkManager.getInstance(context).enqueueUniqueWork(NAME, policy, work)
    }
  }
}
