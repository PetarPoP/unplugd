package app.unplugd

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Process

/** Reads screen time from `UsageStatsManager` (needs "Usage access"). */
class UsageSource(private val context: Context) {
  private val usage = context.getSystemService(UsageStatsManager::class.java)

  fun hasAccess(): Boolean {
    val ops = context.getSystemService(AppOpsManager::class.java)
    val mode = ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    return mode == AppOpsManager.MODE_ALLOWED
  }

  /** Whole minutes of screen time between `from` and `to` (Unix millis). */
  fun minutes(from: Long, to: Long): Int {
    // Start a bit early so an app already open at `from` is counted from `from`.
    val events = events(from - LOOKBACK_MILLIS, to)
    return (screenTimeMillis(events, from, to, excluded()) / 60_000).toInt()
  }

  private fun events(from: Long, to: Long): List<UsageEvent> {
    val query = usage.queryEvents(from, to)
    val event = UsageEvents.Event()
    val result = mutableListOf<UsageEvent>()
    while (query.getNextEvent(event)) {
      result += UsageEvent(event.timeStamp, event.eventType, event.packageName ?: "")
    }
    return result
  }

  /** The launcher(s), System UI and unplugd itself (AGENTS.md §6.5). */
  private fun excluded(): Set<String> {
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    // Settings registers FallbackHome (shown only while booting) at a negative
    // priority; excluding it would drop all time spent in Settings.
    val launchers = context.packageManager
      .queryIntentActivities(home, PackageManager.MATCH_DEFAULT_ONLY)
      .filter { it.priority >= 0 }
      .map { it.activityInfo.packageName }
    return launchers.toSet() + "com.android.systemui" + context.packageName
  }

  private companion object {
    const val LOOKBACK_MILLIS = 6L * 60 * 60 * 1000
  }
}
