package app.unplugd

/** One `UsageEvents.Event`, reduced to what screen time needs. */
data class UsageEvent(val time: Long, val type: Int, val packageName: String)

/** The `UsageEvents.Event` types we read (same numbers as the Android constants). */
object EventType {
  const val ACTIVITY_RESUMED = 1
  const val ACTIVITY_PAUSED = 2
  const val SCREEN_NON_INTERACTIVE = 16
  const val KEYGUARD_SHOWN = 17
  const val KEYGUARD_HIDDEN = 18
}

/**
 * Milliseconds that apps were in the foreground between `from` and `to`
 * (AGENTS.md §6.5): time behind the lock screen or with the screen off does
 * not count, and neither do `excluded` packages (launcher, System UI,
 * unplugd itself). Pass events from a bit before `from` so an app that was
 * already open when the window started is counted from `from`.
 */
fun screenTimeMillis(events: List<UsageEvent>, from: Long, to: Long, excluded: Set<String>): Long {
  var total = 0L
  var foreground: String? = null
  var since: Long? = null
  var locked = false

  fun close(at: Long) {
    val start = since ?: return
    val end = minOf(at, to)
    val begin = maxOf(start, from)
    if (end > begin) total += end - begin
    since = null
  }

  fun openIfCounted(at: Long) {
    val app = foreground
    if (app != null && !locked && app !in excluded) since = at
  }

  for (event in events.sortedBy { it.time }) {
    if (event.time >= to) break
    when (event.type) {
      EventType.ACTIVITY_RESUMED -> {
        close(event.time)
        foreground = event.packageName
        openIfCounted(event.time)
      }
      EventType.ACTIVITY_PAUSED -> if (event.packageName == foreground) {
        close(event.time)
        foreground = null
      }
      EventType.KEYGUARD_SHOWN, EventType.SCREEN_NON_INTERACTIVE -> {
        close(event.time)
        locked = true
      }
      EventType.KEYGUARD_HIDDEN -> {
        locked = false
        if (since == null) openIfCounted(event.time)
      }
    }
  }
  close(to)
  return total
}
